import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, useSearch, Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Mic, MicOff, Loader2 } from "lucide-react";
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

type ConversationState = "idle" | "listening" | "thinking" | "speaking";

const EMOTION_TO_AVATAR: Record<string, EmotionState> = {
  happy: "happy",
  excited: "excited",
  surprised: "surprised",
  sad: "empathetic",
  concerned: "empathetic",
  thinking: "thinking",
  neutral: "neutral",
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
  const [userTranscript, setUserTranscript] = useState<string | null>(null);
  const [avatarTranscript, setAvatarTranscript] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("Hold to speak");
  const [error, setError] = useState<string | null>(null);
  const [detectedEmotion, setDetectedEmotion] = useState<string>("neutral");
  const [avatarEmotion, setAvatarEmotion] = useState<EmotionState>("neutral");
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHolding = useRef(false);

  const { data: avatar, isLoading: avatarLoading } = useGetAvatar(avatarId, {
    query: { enabled: !!avatarId, queryKey: ["getAvatar", avatarId] },
  });

  const { data: conversations } = useListOpenaiConversations(
    { avatarId },
    { query: { enabled: !!avatarId, queryKey: ["listConversations", avatarId] } }
  );

  useGetOpenaiConversation(activeConversationId ?? 0, {
    query: {
      enabled: !!activeConversationId,
      queryKey: getGetOpenaiConversationQueryKey(activeConversationId ?? 0),
    },
  });

  const createConversation = useCreateOpenaiConversation();

  const { state: recordingState, startRecording, stopRecording } = useVoiceRecorder();

  const { streamVoiceResponse, playbackState } = useVoiceStream({
    workletPath: "/audio-playback-worklet.js",
    onUserTranscript: (text) => {
      setUserTranscript(text);
      setConvState("thinking");
      setStatusMsg("Thinking...");
      setAvatarEmotion("thinking");
    },
    onTranscript: (_chunk, full) => {
      setAvatarTranscript(full);
      setConvState("speaking");
      setStatusMsg("Speaking...");
      setAvatarEmotion("neutral");
    },
    onComplete: async () => {
      setConvState("idle");
      setStatusMsg("Hold to speak");
      setAvatarEmotion("neutral");
      setTimeout(() => {
        setUserTranscript(null);
        setAvatarTranscript(null);
      }, 4000);
      if (activeConversationId) {
        await queryClient.invalidateQueries({
          queryKey: getGetOpenaiConversationQueryKey(activeConversationId),
        });
      }
    },
    onError: (err) => {
      setError(err.message);
      setConvState("idle");
      setStatusMsg("Hold to speak");
      setAvatarEmotion("neutral");
    },
  });

  useEffect(() => {
    if (!activeConversationId && conversations && conversations.length > 0 && avatar) {
      setActiveConversationId(conversations[0].id);
    } else if (!activeConversationId && conversations && conversations.length === 0 && avatar) {
      createConversation.mutate(
        { data: { title: `Chat with ${avatar.name}`, avatarId } },
        { onSuccess: (conv) => setActiveConversationId(conv.id) }
      );
    }
  }, [conversations, avatar, activeConversationId, avatarId]);

  useEffect(() => {
    if (playbackState === "idle" && convState === "speaking") {
      setConvState("idle");
      setStatusMsg("Hold to speak");
    }
  }, [playbackState, convState]);

  /* update avatar expression when user emotion is detected */
  const handleEmotionDetected = useCallback((emotion: string) => {
    setDetectedEmotion(emotion);
    if (convState === "idle") {
      const mapped = EMOTION_TO_AVATAR[emotion] ?? "neutral";
      setAvatarEmotion(mapped);
    }
  }, [convState]);

  const startTalking = useCallback(async () => {
    if (convState !== "idle" || !activeConversationId) return;
    setError(null);
    setUserTranscript(null);
    setAvatarTranscript(null);
    try {
      await startRecording();
      setConvState("listening");
      setStatusMsg("Listening...");
      setAvatarEmotion("neutral");
    } catch {
      setError("Could not access microphone");
      setConvState("idle");
    }
  }, [convState, activeConversationId, startRecording]);

  const stopTalking = useCallback(async () => {
    if (convState !== "listening") return;
    setConvState("thinking");
    setStatusMsg("Processing...");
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
      setStatusMsg("Hold to speak");
    }
  }, [convState, activeConversationId, stopRecording, streamVoiceResponse, detectedEmotion]);

  const handlePointerDown = useCallback(() => {
    if (isHolding.current) return;
    isHolding.current = true;
    holdTimerRef.current = setTimeout(() => startTalking(), 100);
  }, [startTalking]);

  const handlePointerUp = useCallback(() => {
    isHolding.current = false;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    stopTalking();
  }, [stopTalking]);

  const isSpeaking = convState === "speaking";
  const isListening = convState === "listening";
  const isThinking = convState === "thinking";
  const conversationActive = convState !== "idle";

  if (avatarLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!avatar) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Avatar not found</p>
        <Link href="/"><button className="text-primary hover:underline text-sm">Back to Avatars</button></Link>
      </div>
    );
  }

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
        <div className="flex items-center gap-2.5 ml-2">
          <div className="w-7 h-7 rounded-full overflow-hidden border border-primary/30 shadow-[0_0_8px_rgba(0,229,255,0.2)]">
            {avatar.imageBase64 ? (
              <img
                src={avatar.imageBase64.startsWith("data:") ? avatar.imageBase64 : `data:image/jpeg;base64,${avatar.imageBase64}`}
                alt={avatar.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-muted flex items-center justify-center text-primary text-xs font-bold">
                {avatar.name.charAt(0)}
              </div>
            )}
          </div>
          <span className="text-sm font-display font-semibold text-foreground">{avatar.name}</span>
        </div>

        {/* detected emotion badge */}
        <AnimatePresence>
          {detectedEmotion !== "neutral" && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -6 }}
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

      {/* cartoon avatar */}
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
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="absolute bottom-36 left-1/2 -translate-x-1/2 w-full max-w-lg px-6"
            >
              {userTranscript && (
                <div className="mb-3 flex justify-end">
                  <div className="bg-primary/20 border border-primary/30 rounded-2xl rounded-br-sm px-4 py-2 text-sm text-foreground max-w-xs text-right">
                    {userTranscript}
                  </div>
                </div>
              )}
              {avatarTranscript && (
                <div className="flex justify-start">
                  <div className="bg-card/80 backdrop-blur border border-white/10 rounded-2xl rounded-bl-sm px-4 py-2 text-sm text-foreground max-w-xs">
                    {avatarTranscript}
                    {isSpeaking && (
                      <span className="inline-block w-0.5 h-3 bg-primary ml-1 animate-pulse align-middle" />
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* webcam PIP */}
      <WebcamCapture
        onEmotionDetected={handleEmotionDetected}
        active={conversationActive || true}
      />

      {/* bottom controls */}
      <div className="absolute bottom-0 left-0 right-0 flex flex-col items-center gap-3 pb-10 z-10">
        {error && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-destructive text-xs">
            {error}
          </motion.p>
        )}

        <motion.p
          key={statusMsg}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-xs text-muted-foreground tracking-wide uppercase"
        >
          {!activeConversationId ? "Connecting..." : statusMsg}
        </motion.p>

        <motion.button
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          disabled={!activeConversationId || isThinking}
          whileTap={{ scale: 0.93 }}
          className={`relative w-20 h-20 rounded-full flex items-center justify-center select-none touch-none transition-all duration-300 ${
            isListening
              ? "bg-primary shadow-[0_0_40px_rgba(0,229,255,0.6)] border-2 border-primary"
              : isThinking || isSpeaking
              ? "bg-muted border-2 border-white/10 cursor-not-allowed opacity-60"
              : "bg-card border-2 border-white/15 hover:border-primary/50 hover:shadow-[0_0_24px_rgba(0,229,255,0.2)]"
          }`}
          data-testid="button-talk"
        >
          {isListening && (
            <motion.div
              className="absolute inset-0 rounded-full bg-primary/20"
              animate={{ scale: [1, 1.4, 1] }}
              transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
            />
          )}
          {isThinking ? (
            <Loader2 className="w-8 h-8 text-muted-foreground animate-spin" />
          ) : isListening ? (
            <MicOff className="w-8 h-8 text-primary-foreground" />
          ) : (
            <Mic className={`w-8 h-8 ${isSpeaking ? "text-muted-foreground" : "text-foreground"}`} />
          )}
        </motion.button>
      </div>
    </div>
  );
}
