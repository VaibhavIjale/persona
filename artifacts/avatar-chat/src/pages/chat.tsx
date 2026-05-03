import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, useSearch, Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Loader2, MicOff, Mic, MessageSquare, X, SmilePlus } from "lucide-react";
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
  sad: "empathetic", concerned: "empathetic", thinking: "thinking", neutral: "neutral",
};

const EMOTION_EMOJI: Record<string, string> = {
  happy: "😊", excited: "🤩", surprised: "😮", sad: "😔",
  concerned: "😟", thinking: "🤔", neutral: "😐",
};

/* ── generic SSE audio player ── */
async function playAvatarSSE(
  url: string,
  body: Record<string, unknown>,
  onTranscript: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const audioCtx = new AudioContext();
  let nextStart = audioCtx.currentTime;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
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
        } catch { /* skip */ }
      }
    }
    const wait = nextStart - audioCtx.currentTime;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait * 1000 + 250));
  } finally {
    audioCtx.close().catch(() => {});
  }
}

/* ── live voice waveform ── */
function VoiceWave({ volume, state }: { volume: number; state: ConversationState }) {
  const bars = 24;
  return (
    <div className="flex items-center justify-center gap-[2.5px]" style={{ height: 36 }}>
      {Array.from({ length: bars }).map((_, i) => {
        const mid = (bars - 1) / 2;
        const bell = 1 - Math.abs(i - mid) / mid;
        const driven = volume * 220 * bell;
        const base = state === "speaking" ? 5 + bell * 16 : 2;
        const h = Math.min(36, base + driven);
        return (
          <motion.div
            key={i}
            className="rounded-full"
            style={{ width: 2.5 }}
            animate={{
              height: state === "speaking" ? [h, h + bell * 12, h] : Math.max(2, h),
              background: state === "listening"
                ? `hsl(${148 + i * 3}, 85%, ${42 + bell * 18}%)`
                : state === "speaking"
                ? `hsl(${186 + i * 3}, 100%, ${48 + bell * 14}%)`
                : "rgba(255,255,255,0.12)",
            }}
            transition={{
              duration: state === "speaking" ? 0.35 + Math.random() * 0.2 : 0.1,
              delay: state === "speaking" ? (i / bars) * 0.2 : 0,
              repeat: state === "speaking" ? Infinity : 0,
              ease: "easeInOut",
            }}
          />
        );
      })}
    </div>
  );
}

/* ── history panel ── */
function HistoryPanel({
  messages, avatarName, avatarImage, onClose,
}: {
  messages: { id: number; role: string; content: string; createdAt: string }[];
  avatarName: string;
  avatarImage?: string | null;
  onClose: () => void;
}) {
  const imgSrc = avatarImage
    ? (avatarImage.startsWith("data:") ? avatarImage : `data:image/jpeg;base64,${avatarImage}`)
    : null;

  return (
    <motion.div
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 28, stiffness: 300 }}
      className="fixed inset-x-0 bottom-0 z-50 bg-background/95 backdrop-blur-xl border-t border-white/10 rounded-t-3xl shadow-2xl"
      style={{ maxHeight: "72vh" }}
    >
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/8">
        <span className="text-sm font-semibold text-foreground">Conversation</span>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-white/5 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="overflow-y-auto px-4 py-3 space-y-3" style={{ maxHeight: "calc(72vh - 56px)" }}>
        {messages.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-8">No messages yet.</p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`flex gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
              {msg.role === "assistant" && (
                <div className="w-7 h-7 rounded-full overflow-hidden border border-primary/20 flex-shrink-0 mt-0.5">
                  {imgSrc
                    ? <img src={imgSrc} alt={avatarName} className="w-full h-full object-cover" />
                    : <div className="w-full h-full bg-primary/20 flex items-center justify-center text-primary text-xs">{avatarName[0]}</div>
                  }
                </div>
              )}
              <div className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
                msg.role === "user"
                  ? "bg-primary/20 border border-primary/25 rounded-br-sm text-foreground"
                  : "bg-card border border-white/8 rounded-bl-sm text-foreground"
              }`}>
                {msg.content}
              </div>
            </div>
          ))
        )}
      </div>
    </motion.div>
  );
}

/* ════════════════════════════════════
   Main page
════════════════════════════════════ */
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
  const [emotionHistory, setEmotionHistory] = useState<string[]>([]);
  const [avatarEmotion, setAvatarEmotion] = useState<EmotionState>("neutral");
  const [isReady, setIsReady] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const greetedRef = useRef(false);
  const recordingRef = useRef(false);
  const lastProactiveRef = useRef(0);
  const proactiveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const proactiveAbortRef = useRef<AbortController | null>(null);

  /* ── data hooks ── */
  const { data: avatar, isLoading: avatarLoading } = useGetAvatar(avatarId, {
    query: { enabled: !!avatarId, queryKey: ["getAvatar", avatarId] },
  });
  const { data: conversations } = useListOpenaiConversations(
    { avatarId },
    { query: { enabled: !!avatarId, queryKey: ["listConversations", avatarId] } }
  );
  const { data: conversationData } = useGetOpenaiConversation(activeConversationId ?? 0, {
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
        await queryClient.invalidateQueries({
          queryKey: getGetOpenaiConversationQueryKey(activeConversationId),
        });
      }
    },
    onError: (err) => {
      setError(err.message);
      setConvState("idle");
      setAvatarEmotion("neutral");
      recordingRef.current = false;
    },
  });

  /* ── sync playback state ── */
  useEffect(() => {
    if (playbackState === "idle" && convState === "speaking") {
      setConvState("idle");
      setAvatarEmotion("neutral");
    }
  }, [playbackState, convState]);

  /* ── auto-create or pick conversation ── */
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

  /* ── play greeting on first load ── */
  useEffect(() => {
    if (!activeConversationId || greetedRef.current || !avatar) return;
    greetedRef.current = true;
    setConvState("speaking");
    setAvatarEmotion("happy");

    playAvatarSSE(
      `/api/openai/conversations/${activeConversationId}/greet`, {},
      (text) => setAvatarTranscript(text),
    ).then(() => {
      setConvState("idle");
      setAvatarEmotion("neutral");
      setAvatarTranscript(null);
      setIsReady(true);
      if (activeConversationId) {
        queryClient.invalidateQueries({
          queryKey: getGetOpenaiConversationQueryKey(activeConversationId),
        });
      }
    }).catch(() => {
      setConvState("idle");
      setIsReady(true);
    });
  }, [activeConversationId, avatar]);

  /* ── proactive emotion reaction ── */
  const triggerEmotionReaction = useCallback(async (emotion: string) => {
    if (convState !== "idle" || !activeConversationId || muted) return;
    const abort = new AbortController();
    proactiveAbortRef.current = abort;

    setConvState("speaking");
    setAvatarEmotion(EMOTION_TO_AVATAR[emotion] ?? "neutral");

    try {
      await playAvatarSSE(
        `/api/openai/conversations/${activeConversationId}/react-emotion`,
        { emotion },
        (text) => setAvatarTranscript(text),
        abort.signal,
      );
    } catch { /* aborted or error */ }

    setConvState("idle");
    setAvatarEmotion("neutral");
    setTimeout(() => setAvatarTranscript(null), 3000);
    if (activeConversationId) {
      queryClient.invalidateQueries({
        queryKey: getGetOpenaiConversationQueryKey(activeConversationId),
      });
    }
  }, [convState, activeConversationId, muted, queryClient]);

  /* ── VAD callbacks ── */
  const handleSpeechStart = useCallback(async () => {
    if (convState !== "idle" || recordingRef.current || muted) return;
    // cancel any pending proactive reaction
    if (proactiveTimerRef.current) clearTimeout(proactiveTimerRef.current);
    proactiveAbortRef.current?.abort();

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

  /* ── VAD ── */
  const vadEnabled = !muted && convState === "idle" && isReady;
  const { volume } = useVAD({
    enabled: vadEnabled,
    threshold: 0.013,
    silenceTimeout: 1600,
    onSpeechStart: handleSpeechStart,
    onSpeechEnd: handleSpeechEnd,
  });

  /* ── emotion detection → avatar expression + proactive reaction ── */
  const handleEmotionDetected = useCallback((emotion: string) => {
    setDetectedEmotion(emotion);
    setEmotionHistory((prev) => {
      const next = [emotion, ...prev.filter((e) => e !== emotion)].slice(0, 5);
      return next;
    });

    if (convState === "idle" && !muted) {
      setAvatarEmotion(EMOTION_TO_AVATAR[emotion] ?? "neutral");
    }

    const STRONG = ["happy", "sad", "excited", "surprised", "concerned"];
    const COOLDOWN = 50_000;
    if (
      STRONG.includes(emotion) &&
      isReady &&
      convState === "idle" &&
      !muted &&
      Date.now() - lastProactiveRef.current > COOLDOWN
    ) {
      lastProactiveRef.current = Date.now();
      if (proactiveTimerRef.current) clearTimeout(proactiveTimerRef.current);
      proactiveTimerRef.current = setTimeout(() => {
        triggerEmotionReaction(emotion);
      }, 2000);
    }
  }, [convState, muted, isReady, triggerEmotionReaction]);

  /* ── messages from conversation data ── */
  const messages = (conversationData as any)?.messages ?? [];

  const isSpeaking = convState === "speaking";
  const isListening = convState === "listening";
  const isThinking = convState === "thinking";

  const statusText = muted
    ? "Paused"
    : !isReady ? "Starting…"
    : isListening ? "Listening…"
    : isThinking ? "Thinking…"
    : isSpeaking ? "Speaking…"
    : "I'm listening";

  const statusColor = muted ? "rgba(255,255,255,0.2)"
    : isListening ? "#4ade80"
    : isSpeaking ? "#00e5ff"
    : isThinking ? "#facc15"
    : "rgba(255,255,255,0.35)";

  if (avatarLoading) return (
    <div className="h-screen flex items-center justify-center">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
    </div>
  );
  if (!avatar) return (
    <div className="h-screen flex flex-col items-center justify-center gap-4">
      <p className="text-muted-foreground">Avatar not found</p>
      <Link href="/"><button className="text-primary hover:underline text-sm">Back</button></Link>
    </div>
  );

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-background">

      {/* ── top nav ── */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center gap-3 px-5 py-4">
        <Link href="/">
          <button className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors text-sm">
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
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
              <div className="w-full h-full bg-muted flex items-center justify-center text-primary text-[10px] font-bold">
                {avatar.name[0]}
              </div>
            )}
          </div>
          <span className="text-sm font-semibold">{avatar.name}</span>
        </div>

        {/* emotion badge strip */}
        <div className="ml-auto flex items-center gap-1.5">
          <AnimatePresence mode="popLayout">
            {emotionHistory.slice(0, 3).map((e, i) => (
              <motion.span
                key={e + i}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1 - i * 0.25, scale: 1 - i * 0.08 }}
                exit={{ opacity: 0, scale: 0.5 }}
                className="text-sm"
                title={e}
              >
                {EMOTION_EMOJI[e] ?? "😐"}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {/* ── avatar ── */}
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
              initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }}
              className="absolute bottom-28 left-1/2 -translate-x-1/2 w-full max-w-md px-5 space-y-2 pointer-events-none"
            >
              {userTranscript && (
                <div className="flex justify-end">
                  <div className="bg-primary/20 border border-primary/25 rounded-2xl rounded-br-sm px-4 py-2 text-sm max-w-[72%] text-right">
                    {userTranscript}
                  </div>
                </div>
              )}
              {avatarTranscript && (
                <div className="flex justify-start">
                  <div className="bg-card/80 backdrop-blur border border-white/10 rounded-2xl rounded-bl-sm px-4 py-2 text-sm max-w-[72%]">
                    {avatarTranscript}
                    {isSpeaking && <span className="inline-block w-0.5 h-3 bg-primary ml-1 animate-pulse align-middle" />}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── bottom control bar ── */}
      <div className="absolute bottom-0 left-0 right-0 z-10 pb-7 px-6">
        {error && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="text-center text-destructive text-xs mb-2">
            {error}
          </motion.p>
        )}

        <div className="flex items-end justify-between gap-4">

          {/* left: history */}
          <motion.button
            whileTap={{ scale: 0.88 }}
            onClick={() => setShowHistory((s) => !s)}
            className={`flex flex-col items-center gap-1 transition-colors ${showHistory ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
          >
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border transition-all ${showHistory ? "bg-primary/15 border-primary/40" : "bg-card/60 border-white/10"}`}>
              <MessageSquare className="w-4 h-4" />
            </div>
            <span className="text-[9px] tracking-wide uppercase">History</span>
          </motion.button>

          {/* center: wave + status */}
          <div className="flex-1 flex flex-col items-center gap-1.5">
            <VoiceWave volume={vadEnabled ? volume : 0} state={convState} />
            <div className="flex items-center gap-1.5">
              <motion.div
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: statusColor }}
                animate={!muted && (convState === "idle" || convState === "listening")
                  ? { scale: [1, 1.6, 1], opacity: [1, 0.4, 1] }
                  : {}}
                transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.span
                key={statusText}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="text-[10px] text-muted-foreground tracking-wide"
              >
                {!activeConversationId ? "Connecting…" : statusText}
              </motion.span>
            </div>
          </div>

          {/* right: mute */}
          <motion.button
            whileTap={{ scale: 0.88 }}
            onClick={() => setMuted((m) => !m)}
            className={`flex flex-col items-center gap-1 transition-colors ${muted ? "text-destructive" : "text-muted-foreground hover:text-foreground"}`}
          >
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border transition-all ${
              muted ? "bg-destructive/15 border-destructive/40"
              : isListening ? "bg-green-500/15 border-green-400/50"
              : "bg-card/60 border-white/10"
            }`}>
              {isListening && !muted && (
                <motion.div
                  className="absolute w-10 h-10 rounded-2xl border border-green-400/40"
                  animate={{ scale: [1, 1.35, 1], opacity: [0.5, 0, 0.5] }}
                  transition={{ duration: 1.1, repeat: Infinity }}
                />
              )}
              {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </div>
            <span className="text-[9px] tracking-wide uppercase">{muted ? "Muted" : "Live"}</span>
          </motion.button>
        </div>
      </div>

      {/* ── webcam (bottom-right, above controls) ── */}
      <WebcamCapture onEmotionDetected={handleEmotionDetected} active />

      {/* ── history panel ── */}
      <AnimatePresence>
        {showHistory && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
              onClick={() => setShowHistory(false)}
            />
            <HistoryPanel
              messages={messages}
              avatarName={avatar.name}
              avatarImage={avatar.imageBase64}
              onClose={() => setShowHistory(false)}
            />
          </>
        )}
      </AnimatePresence>

      {/* ── proactive emotion indicator ── */}
      <AnimatePresence>
        {isSpeaking && avatarEmotion !== "neutral" && !userTranscript && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="fixed top-16 right-4 z-20 flex items-center gap-1.5 bg-card/70 backdrop-blur border border-white/10 rounded-full px-3 py-1.5"
          >
            <SmilePlus className="w-3 h-3 text-primary" />
            <span className="text-[10px] text-muted-foreground tracking-wide">Responding to your mood</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
