import { memo } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { Avatar } from "@workspace/api-client-react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AvatarCardProps {
  avatar: Avatar;
}

export const AvatarCard = memo(function AvatarCard({ avatar }: AvatarCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -5 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="group relative flex flex-col items-center justify-center p-8 overflow-hidden rounded-2xl bg-card border border-white/5 hover:border-primary/50 transition-colors duration-500"
    >
      <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
      
      <div className="relative w-32 h-32 mb-6">
        <div className="absolute inset-[-10%] rounded-full bg-primary/20 blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
        <div className="relative w-full h-full rounded-full overflow-hidden border-2 border-white/10 group-hover:border-primary/50 transition-colors duration-500 shadow-xl">
          {avatar.imageBase64 ? (
            <img 
              src={avatar.imageBase64} 
              alt={avatar.name} 
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-secondary/20 flex items-center justify-center text-3xl font-display text-primary/50">
              {avatar.name.charAt(0).toUpperCase()}
            </div>
          )}
        </div>
      </div>

      <h3 className="text-xl font-display font-semibold text-foreground mb-2 text-center tracking-tight">
        {avatar.name}
      </h3>
      
      <p className="text-sm text-muted-foreground text-center line-clamp-2 mb-6 min-h-[40px]">
        {avatar.bio}
      </p>

      <Link href={`/avatar/${avatar.id}`} className="w-full">
        <Button 
          variant="outline" 
          className="w-full group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary transition-all duration-300"
        >
          <MessageCircle className="w-4 h-4 mr-2" />
          Connect
        </Button>
      </Link>
    </motion.div>
  );
});
