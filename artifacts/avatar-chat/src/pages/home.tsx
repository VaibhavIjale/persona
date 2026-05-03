import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Sparkles } from "lucide-react";
import { useListAvatars } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AvatarCard } from "@/components/AvatarCard";

export default function Home() {
  const { data: avatars, isLoading } = useListAvatars();

  return (
    <div className="min-h-screen px-6 py-12 max-w-6xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="mb-16 text-center"
      >
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-6 tracking-wide uppercase">
          <Sparkles className="w-3 h-3" />
          AI Persona Engine
        </div>
        <h1 className="text-5xl md:text-6xl font-display font-bold text-foreground mb-4 tracking-tight">
          Soul<span className="text-primary">Sync</span>
        </h1>
        <p className="text-lg text-muted-foreground max-w-xl mx-auto">
          Upload a photo, describe their essence. Then have a real conversation — powered by AI, guided by memory.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="flex justify-end mb-8"
      >
        <Link href="/create">
          <Button className="gap-2 shadow-[0_0_20px_rgba(0,229,255,0.2)] hover:shadow-[0_0_30px_rgba(0,229,255,0.35)] transition-shadow duration-300">
            <Plus className="w-4 h-4" />
            Create New Avatar
          </Button>
        </Link>
      </motion.div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : avatars && avatars.length > 0 ? (
        <AnimatePresence>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {avatars.map((avatar, i) => (
              <motion.div
                key={avatar.id}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08, duration: 0.5 }}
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
          transition={{ delay: 0.3, duration: 0.6 }}
          className="flex flex-col items-center justify-center py-32 text-center"
        >
          <div className="w-24 h-24 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mb-6 shadow-[0_0_40px_rgba(0,229,255,0.15)]">
            <Sparkles className="w-10 h-10 text-primary" />
          </div>
          <h2 className="text-2xl font-display font-semibold text-foreground mb-3">
            No avatars yet
          </h2>
          <p className="text-muted-foreground mb-8 max-w-sm">
            Create your first avatar — upload a photo and describe the person, then watch them come alive.
          </p>
          <Link href="/create">
            <Button size="lg" className="gap-2 shadow-[0_0_24px_rgba(0,229,255,0.2)]">
              <Plus className="w-5 h-5" />
              Create Your First Avatar
            </Button>
          </Link>
        </motion.div>
      )}
    </div>
  );
}
