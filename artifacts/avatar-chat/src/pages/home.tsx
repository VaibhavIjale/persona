import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Sparkles, Mic, Eye, Zap, MessageCircleHeart, ArrowRight } from "lucide-react";
import { useListAvatars } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AvatarCard } from "@/components/AvatarCard";

const FEATURES = [
  {
    icon: Mic,
    title: "Auto-Listen",
    desc: "Speak naturally — no buttons. It hears you the moment you talk.",
    color: "#4ade80",
    glow: "rgba(74,222,128,0.15)",
  },
  {
    icon: Eye,
    title: "Sees Your Emotions",
    desc: "Webcam reads your face and adjusts how the avatar responds to you.",
    color: "#00e5ff",
    glow: "rgba(0,229,255,0.15)",
  },
  {
    icon: MessageCircleHeart,
    title: "Proactive Care",
    desc: "When it notices you're sad or excited, it speaks up on its own.",
    color: "#f472b6",
    glow: "rgba(244,114,182,0.15)",
  },
  {
    icon: Zap,
    title: "Voice AI",
    desc: "Real speech-to-speech with the avatar's persona — powered by GPT.",
    color: "#facc15",
    glow: "rgba(250,204,21,0.15)",
  },
];

export default function Home() {
  const { data: avatars, isLoading } = useListAvatars();

  return (
    <div className="min-h-screen">
      {/* ── hero ── */}
      <div className="relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 70% 50% at 50% -10%, rgba(0,229,255,0.08) 0%, transparent 70%)",
          }}
        />

        <div className="max-w-6xl mx-auto px-6 pt-16 pb-12 text-center relative">
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-6 tracking-wide uppercase">
              <Sparkles className="w-3 h-3" />
              AI Persona Engine
            </div>
            <h1 className="text-5xl md:text-7xl font-display font-bold text-foreground mb-4 tracking-tight">
              Soul<span className="text-primary">Sync</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-lg mx-auto mb-8">
              Upload a photo, describe their essence — then have a real, emotionally-aware conversation powered by AI.
            </p>

            <Link href="/create">
              <Button size="lg" className="gap-2 shadow-[0_0_24px_rgba(0,229,255,0.25)] hover:shadow-[0_0_36px_rgba(0,229,255,0.4)] transition-all duration-300">
                <Plus className="w-4 h-4" />
                Create Your Avatar
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </motion.div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 pb-12">
        {/* ── feature cards ── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5 }}
          className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-14"
        >
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.07, duration: 0.4 }}
              className="relative rounded-2xl border border-white/8 bg-card/40 backdrop-blur p-4 overflow-hidden"
              style={{ boxShadow: `inset 0 0 30px ${f.glow}` }}
            >
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center mb-3"
                style={{
                  background: f.glow.replace("0.15", "0.2"),
                  border: `1px solid ${f.color}30`,
                }}
              >
                <f.icon className="w-4 h-4" style={{ color: f.color }} />
              </div>
              <p className="text-sm font-semibold text-foreground mb-1">{f.title}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
              <div
                className="absolute inset-x-0 bottom-0 h-px opacity-40"
                style={{
                  background: `linear-gradient(90deg, transparent, ${f.color}, transparent)`,
                }}
              />
            </motion.div>
          ))}
        </motion.div>

        {/* ── avatars section ── */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-display font-semibold text-foreground">Your Avatars</h2>
          <Link href="/create">
            <button className="flex items-center gap-1.5 text-sm text-primary hover:text-primary/80 transition-colors">
              <Plus className="w-3.5 h-3.5" />
              New Avatar
            </button>
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}
          </div>
        ) : avatars && avatars.length > 0 ? (
          <AnimatePresence>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {avatars.map((avatar, i) => (
                <motion.div
                  key={avatar.id}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.07, duration: 0.4 }}
                >
                  <AvatarCard avatar={avatar} />
                </motion.div>
              ))}
            </div>
          </AnimatePresence>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="flex flex-col items-center justify-center py-24 text-center"
          >
            <div className="w-20 h-20 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mb-5 shadow-[0_0_40px_rgba(0,229,255,0.12)]">
              <Sparkles className="w-9 h-9 text-primary" />
            </div>
            <h3 className="text-xl font-display font-semibold mb-2">No avatars yet</h3>
            <p className="text-muted-foreground text-sm mb-7 max-w-sm">
              Create your first avatar — upload a photo and describe the person, then watch them come alive.
            </p>
            <Link href="/create">
              <Button size="lg" className="gap-2">
                <Plus className="w-4 h-4" />
                Create Your First Avatar
              </Button>
            </Link>
          </motion.div>
        )}
      </div>

      {/* ── footer strip ── */}
      <div className="border-t border-white/5 py-5 text-center">
        <p className="text-[11px] text-muted-foreground tracking-wide">
          Powered by GPT-4o · Whisper STT · OpenAI TTS · Emotion Vision AI
        </p>
      </div>
    </div>
  );
}
