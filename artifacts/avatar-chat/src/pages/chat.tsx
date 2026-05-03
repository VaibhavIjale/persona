import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, useSearch, Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Loader2, MicOff, Mic } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetAvatar,
  useGetOpenaiConversation,
  useCreateOpenaiConversation,
  useListOpenaiConversations,
  getGetOpenaiConversationQueryKey,
} from "@workspace/api-client-react";
import { useVoiceRecorder } from "@workspace/integrations-openai-ai-react";
import { useVoiceStream } from "@workspace/integrations-openai-ai-react";
import { CartoonAvatar, type EmotionState } from "@/components/CartoonAvatar";
import { WebcamCapture } from "@/components/WebcamCapture";
import { useVAD } from "@/hooks/useVAD";

type ConversationState = "idle" | "listening" | "thinking" | "speaking";

const EMOTION_TO_AVATAR: Record<string, EmotionState> = {
  happy: "happy", excited: "excited", surprised: "surprised",
  sad: "empathetic", concerned: "empathetic", thinking: "thinking",
  neutral: "neutral",
};

/* ── play PCM-16/24kHz chunks from a greet SSE stream ── */
async function playGreetStream(
  convId: number,
  onTranscript: (text: string) => void,
): Promise<void> {
  const audioCtx = new AudioContext();
  let nextStart = audioCtx.currentTime;

  try {
    const res = await fetch(`/api/openai/conversations/${convId}/greet`, { method: "POST" });
    if (!res.body) return;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split("\n\n");
      buf = parts.pop() ?? "";

      for (const part of parts) {
        const line = part.split("\n").find((l) => l.startsWith("data: "));
        if (!line) continue;
        try {
          const json = JSON.parse(line.slice(6));
          if (json.type === "transcript") onTranscript(json.data);
          if (json.type === "audio") {
            const raw = atob(json.data);
            const pcm = new Int16Array(raw.length / 2);
            for (let i = 0; i < pcm.length; i++)
              pcm[i] = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8);
            const floats = new Float32Array(pcm.length);
            for (let i = 0; i < pcm.length; i++) floats[i] = pcm[i] / 32768;
            const ab = audioCtx.createBuffer(1, floats.length, 24000);
            ab.copyToChannel(floats, 0);
            const src = audioCtx.createBufferSource();
            src.buffer = ab;
            src.connect(audioCtx.destination);
            const t = Math.max(nextStart, audioCtx.currentTime + 0.01);
            src.start(t);
            nextStart = t + ab.duration;
          }
          if (json.done) break;
        } catch { /* skip malformed */ }
      }
    }

    const wait = nextStart - audioCtx.currentTime;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait * 1000 + 300));
  } finally {
    audioCtx.close().catch(() => {});
  }
}

/* ── volume visualizer bars ── */
function VoiceVisualizer({ volume, state }: { volume: number; state: ConversationState }) {
  const bars = 20;
  const isListening = state === "listening" || (state === "idle");

  return (
    <div className="flex items-center justify-center gap-[3px]" style={{ height: 44, width: 160 }}>
      {Array.from({ length: bars }).map((_, i) => {
        const mid = (bars - 1) / 2;
        const bell = 1 - Math.abs(i - mid) / mid;
        const driven = volume * 260 * bell;
        const base = state === "speaking" ? 8 + bell * 20 : 3;
        const height = Math.min(44, base + driven);
        const delay = (i / bars) * 0.25;

        return (
          <motion.div
            key={i}
            className="rounded-full flex-shrink-0"
            style={{ width: 3 }}
            animate={{
              height: state === "speaking" ? [height, height + bell * 16, height] : height,
              backgroundColor: state === "listening"
                ? `hsl(${160 + i * 4}, 90%, ${45 + bell * 20}%)`
                : state === "speaking"
                ? `hsl(${190 + i * 3}, 100%, ${50 + bell * 15}%)`
                : "rgba(255,255,255,0.15)",
            }}
            transition={{
              duration: state === "speaking" ? 0.4 + Math.random() * 0.2 : 0.12,
              delay: state === "speaking" ? delay : 0,
              repeat: state === "speaking" ? Infinity : 0,
              ease: "easeInOut",
            }}
          />
        );
      })}
    </div>
  );
}

/* ── status badge ── */
const STATE_LABELS: Record<ConversationState, string> = {
  idle: "Listening…",
  listening: "Listening…",
  thinking: "Thinking…",
  speaking: "Speaking…",
};

const STATE_COLORS: Record<ConversationState, string> = {
  idle: "rgba(255,255,255,0.18)",
  listening: "#4ade80",
  thinking: "#facc15",
  speaking: "#00e5ff",
};

export default function AvatarChat() {
  const { id } = useParams<{ id: string }>();
  const search = useSearch();
  const queryClient = useQueryClient();

  const avatarId = parseInt(id ?? "0", 10);
  const convIdFromUrl = new URLSearchParams(search).get("conv");

  const [activeConversationId, setActiveConversationId] = useState<number | null>(
    convIdFromUrl ? parseInt(convIdFromUrl, 10) : null
  );
  const [convState, setConvState] = useState<ConversationState>("idle");
  const [avatarTranscript, setAvatarTranscript] = useState<string | null>(null);
  const [userTranscript, setUserTranscript] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [detectedEmotion, setDetectedEmotion] = useState("neutral");
  const [avatarEmotion, setAvatarEmotion] = useState<EmotionState>("neutral");
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const greetedRef = useRef(false);
  const recordingRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: avatar, isLoading: avatarLoading } = useGetAvatar(avatarId, {
    query: { enabled: !!avatarId, queryKey: ["getAvatar", avatarId] },
  });
  const { data: conversations } = useListOpenaiConversations(
    { avatarId },
    { query: { enabled: !!avatarId, queryKey: ["listConversations", avatarId] } }
  );
  useGetOpenaiConversation(activeConversationId ?? 0, {
    query: { enabled: !!activeConversationId, queryKey: getGetOpenaiConversationQueryKey(activeConversationId ?? 0) },
  });

  const createConversation = useCreateOpenaiConversation();
  const { startRecording, stopRecording } = useVoiceRecorder();
  const { streamVoiceResponse, playbackState } = useVoiceStream({
    workletPath: "/audio-playback-worklet.js",
    onUserTranscript: (text) => {
      setUserTranscript(text);
      setConvState("thinking");
      setAvatarEmotion("thinking");
    },
    onTranscript: (_c, full) => {
      setAvatarTranscript(full);
      setConvState("speaking");
      setAvatarEmotion("neutral");
    },
    onComplete: async () => {
      setConvState("idle");
      setAvatarEmotion("neutral");
      setTimeout(() => { setUserTranscript(null); setAvatarTranscript(null); }, 3500);
      if (activeConversationId) {
        await queryClient.invalidateQueries({ queryKey: getGetOpenaiConversationQueryKey(activeConversationId) });
      }
    },
    onError: (err) => {
      setError(err.message);
      setConvState("idle");
      setAvatarEmotion("neutral");
      recordingRef.current = false;
    },
  });

  /* Sync playback state → conversation state */
  useEffect(() => {
    if (playbackState === "idle" && convState === "speaking") {
      setConvState("idle");
      setAvatarEmotion("neutral");
    }
  }, [playbackState, convState]);

  /* Auto-create or pick conversation */
  useEffect(() => {
    if (!activeConversationId && conversations && avatar) {
      if (conversations.length > 0) {
        setActiveConversationId(conversations[0].id);
      } else {
        createConversation.mutate(
          { data: { title: `Chat with ${avatar.name}`, avatarId } },
          { onSuccess: (conv) => setActiveConversationId(conv.id) }
        );
      }
    }
  }, [conversations, avatar, activeConversationId, avatarId]);

  /* Play greeting when conversation first becomes available */
  useEffect(() => {
    if (!activeConversationId || greetedRef.current || !avatar) return;
    greetedRef.current = true;

    setConvState("speaking");
    setAvatarEmotion("happy");

    playGreetStream(activeConversationId, (text) => {
      setAvatarTranscript(text);
    }).then(() => {
      setConvState("idle");
      setAvatarEmotion("neutral");
      setAvatarTranscript(null);
      setIsReady(true);
    }).catch(() => {
      setConvState("idle");
      setIsReady(true);
    });
  }, [activeConversationId, avatar]);

  /* Start recording when VAD detects speech */
  const handleSpeechStart = useCallback(async () => {
    if (convState !== "idle" || recordingRef.current || muted) return;
    setError(null);
    recordingRef.current = true;
    try {
      await startRecording();
      setConvState("listening");
      setUserTranscript(null);
      setAvatarTranscript(null);
    } catch {
      setError("Microphone access denied");
      recordingRef.current = false;
    }
  }, [convState, muted, startRecording]);

  /* Stop recording when silence detected */
  const handleSpeechEnd = useCallback(async () => {
    if (!recordingRef.current || convState !== "listening") return;
    recordingRef.current = false;
    setConvState("thinking");
    try {
      const blob = await stopRecording();
      if (!activeConversationId) return;
      await streamVoiceResponse(
        `/api/openai/conversations/${activeConversationId}/voice`,
        blob,
        { emotion: detectedEmotion }
      );
    } catch {
      setConvState("idle");
    }
  }, [convState, activeConversationId, stopRecording, streamVoiceResponse, detectedEmotion]);

  /* VAD — active when idle & not muted & ready */
  const vadEnabled = !muted && convState === "idle" && isReady;
  const { volume } = useVAD({
    enabled: vadEnabled,
    threshold: 0.013,
    silenceTimeout: 1600,
    onSpeechStart: handleSpeechStart,
    onSpeechEnd: handleSpeechEnd,
  });

  const handleEmotionDetected = useCallback((emotion: string) => {
    setDetectedEmotion(emotion);
    if (convState === "idle") setAvatarEmotion(EMOTION_TO_AVATAR[emotion] ?? "neutral");
  }, [convState]);

  const isSpeaking = convState === "speaking";
  const isListening = convState === "listening";

  if (avatarLoading) return (
    <div className="h-screen flex items-center justify-center">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
    </div>
  );

  if (!avatar) return (
    <div className="h-screen flex flex-col items-center justify-center gap-4">
      <p className="text-muted-foreground">Avatar not found</p>
      <Link href="/"><button className="text-primary hover:underline text-sm">Back to Avatars</button></Link>
    </div>
  );

  const statusLabel = muted ? "Muted — tap mic to unmute" : STATE_LABELS[convState];

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-background">
      {/* top nav */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center gap-3 px-6 py-4">
        <Link href="/">
          <button className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors text-sm">
            <ArrowLeft className="w-4 h-4" />
            <span>Avatars</span>
          </button>
        </Link>
        <div className="flex items-center gap-2 ml-2">
          <div className="w-7 h-7 rounded-full overflow-hidden border border-primary/30">
            {avatar.imageBase64 ? (
              <img
                src={avatar.imageBase64.startsWith("data:") ? avatar.imageBase64 : `data:image/jpeg;base64,${avatar.imageBase64}`}
                alt={avatar.name} className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-muted flex items-center justify-center text-primary text-xs font-bold">
                {avatar.name.charAt(0)}
              </div>
            )}
          </div>
          <span className="text-sm font-display font-semibold">{avatar.name}</span>
        </div>

        <AnimatePresence>
          {detectedEmotion !== "neutral" && (
            <motion.div
              initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
              className="ml-auto flex items-center gap-1.5 bg-card/60 border border-white/10 rounded-full px-3 py-1"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-[10px] text-muted-foreground capitalize tracking-wide">
                feeling {detectedEmotion}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* cartoon avatar — takes bulk of screen */}
      <div className="flex-1 relative">
        <CartoonAvatar
          imageBase64={avatar.imageBase64}
          isSpeaking={isSpeaking}
          isListening={isListening}
          emotion={avatarEmotion}
        />

        {/* speech bubbles */}
        <AnimatePresence>
          {(userTranscript || avatarTranscript) && (
            <motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
              className="absolute bottom-36 left-1/2 -translate-x-1/2 w-full max-w-md px-5 space-y-2"
            >
              {userTranscript && (
                <div className="flex justify-end">
                  <div className="bg-primary/20 border border-primary/30 rounded-2xl rounded-br-sm px-4 py-2 text-sm max-w-[70%] text-right">
                    {userTranscript}
                  </div>
                </div>
              )}
              {avatarTranscript && (
                <div className="flex justify-start">
                  <div className="bg-card/80 backdrop-blur border border-white/10 rounded-2xl rounded-bl-sm px-4 py-2 text-sm max-w-[70%]">
                    {avatarTranscript}
                    {isSpeaking && <span className="inline-block w-0.5 h-3 bg-primary ml-1 animate-pulse align-middle" />}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* bottom auto-listen UI */}
      <div className="absolute bottom-0 left-0 right-0 flex flex-col items-center gap-3 pb-8 z-10">
        {error && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-destructive text-xs">
            {error}
          </motion.p>
        )}

        {/* voice visualizer */}
        <VoiceVisualizer volume={vadEnabled ? volume : 0} state={convState} />

        {/* status dot + label */}
        <div className="flex items-center gap-2">
          <motion.div
            className="w-2 h-2 rounded-full"
            style={{ background: muted ? "rgba(255,255,255,0.2)" : STATE_COLORS[convState] }}
            animate={!muted && (convState === "idle" || convState === "listening")
              ? { scale: [1, 1.5, 1], opacity: [1, 0.5, 1] }
              : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.span
            key={statusLabel}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="text-xs text-muted-foreground tracking-wide"
          >
            {!activeConversationId ? "Connecting…" : statusLabel}
          </motion.span>
        </div>

        {/* mute toggle */}
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={() => setMuted((m) => !m)}
          className={`w-14 h-14 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
            muted
              ? "bg-destructive/20 border-destructive/50 text-destructive"
              : isListening
              ? "bg-green-500/20 border-green-400 text-green-400 shadow-[0_0_28px_rgba(74,222,128,0.5)]"
              : isSpeaking
              ? "bg-primary/20 border-primary text-primary shadow-[0_0_28px_rgba(0,229,255,0.4)]"
              : "bg-card border-white/15 text-muted-foreground hover:border-primary/40"
          }`}
          title={muted ? "Unmute" : "Mute"}
        >
          {isListening && !muted && (
            <motion.div
              className="absolute w-14 h-14 rounded-full border-2 border-green-400/50"
              animate={{ scale: [1, 1.5, 1], opacity: [0.6, 0, 0.6] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "easeOut" }}
            />
          )}
          {muted
            ? <MicOff className="w-5 h-5" />
            : <Mic className="w-5 h-5" />
          }
        </motion.button>
      </div>

      {/* webcam PIP */}
      <WebcamCapture onEmotionDetected={handleEmotionDetected} active />
    </div>
  );
}
