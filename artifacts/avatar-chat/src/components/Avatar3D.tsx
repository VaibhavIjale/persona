import { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Avatar3DProps {
  imageBase64?: string | null;
  isSpeaking?: boolean;
  isListening?: boolean;
  className?: string;
}

const WAVE_BARS = 28;
const PARTICLE_COUNT = 18;

function WaveBar({ index, total, isSpeaking }: { index: number; total: number; isSpeaking: boolean }) {
  const delay = (index / total) * 0.6;
  const baseHeight = 6;
  const maxExtra = isSpeaking ? 48 : 8;

  return (
    <motion.div
      className="rounded-full flex-shrink-0"
      style={{
        width: 3,
        background: isSpeaking
          ? `hsl(${190 + (index / total) * 80}, 100%, ${50 + (index / total) * 10}%)`
          : "rgba(0,229,255,0.25)",
        marginLeft: 2,
        marginRight: 2,
      }}
      animate={{
        height: isSpeaking
          ? [baseHeight, baseHeight + Math.sin((index / total) * Math.PI) * maxExtra + 10, baseHeight]
          : [baseHeight, baseHeight + 4, baseHeight],
        opacity: isSpeaking ? [0.6, 1, 0.6] : [0.2, 0.35, 0.2],
      }}
      transition={{
        duration: isSpeaking ? 0.4 + Math.random() * 0.3 : 1.8,
        delay,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    />
  );
}

function SoundWave({ isSpeaking }: { isSpeaking: boolean }) {
  return (
    <div className="flex items-center justify-center" style={{ height: 64 }}>
      {Array.from({ length: WAVE_BARS }).map((_, i) => (
        <WaveBar key={i} index={i} total={WAVE_BARS} isSpeaking={isSpeaking} />
      ))}
    </div>
  );
}

function PulseRing({
  delay,
  scale,
  color,
  active,
}: {
  delay: number;
  scale: number;
  color: string;
  active: boolean;
}) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          className="absolute rounded-full pointer-events-none"
          style={{
            inset: `${-scale * 100}%`,
            border: `1.5px solid ${color}`,
            opacity: 0,
          }}
          animate={{
            scale: [0.85, 1],
            opacity: [0.6, 0],
          }}
          transition={{
            duration: 1.6,
            delay,
            repeat: Infinity,
            ease: "easeOut",
          }}
        />
      )}
    </AnimatePresence>
  );
}

function FloatingParticle({ index, isSpeaking, isListening }: { index: number; isSpeaking: boolean; isListening: boolean }) {
  const angle = (index / PARTICLE_COUNT) * 360;
  const radius = 155 + (index % 3) * 30;
  const size = 2 + (index % 3);
  const duration = 3 + (index % 4) * 0.8;
  const delay = (index / PARTICLE_COUNT) * duration;

  const radians = (angle * Math.PI) / 180;
  const x = Math.cos(radians) * radius;
  const y = Math.sin(radians) * radius;

  const color = index % 3 === 0 ? "#00e5ff" : index % 3 === 1 ? "#9c27b0" : "#7b61ff";

  return (
    <motion.div
      className="absolute rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        left: "50%",
        top: "50%",
        marginLeft: -size / 2,
        marginTop: -size / 2,
      }}
      animate={{
        x: [x, x + Math.sin(delay) * 18, x],
        y: [y, y + Math.cos(delay) * 18, y],
        opacity: isSpeaking ? [0.5, 1, 0.5] : isListening ? [0.4, 0.8, 0.4] : [0.15, 0.4, 0.15],
        scale: isSpeaking ? [1, 1.8, 1] : [1, 1.3, 1],
      }}
      transition={{
        duration,
        delay,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    />
  );
}

function OrbitRing({ isSpeaking, isListening }: { isSpeaking: boolean; isListening: boolean }) {
  const active = isSpeaking || isListening;
  return (
    <motion.div
      className="absolute rounded-full pointer-events-none"
      style={{
        inset: -18,
        border: `1px solid ${isListening ? "#4ade80" : "#00e5ff"}`,
        opacity: active ? 0.3 : 0.1,
      }}
      animate={{
        rotate: 360,
        opacity: active ? [0.25, 0.45, 0.25] : [0.07, 0.12, 0.07],
      }}
      transition={{
        rotate: { duration: isSpeaking ? 4 : 10, repeat: Infinity, ease: "linear" },
        opacity: { duration: 2, repeat: Infinity, ease: "easeInOut" },
      }}
    />
  );
}

export function Avatar3D({ imageBase64, isSpeaking = false, isListening = false, className = "" }: Avatar3DProps) {
  const src = useMemo(() => {
    if (!imageBase64) return null;
    return imageBase64.startsWith("data:") ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`;
  }, [imageBase64]);

  const glowColor = isListening ? "rgba(74,222,128,0.5)" : isSpeaking ? "rgba(0,229,255,0.6)" : "rgba(0,229,255,0.18)";
  const borderColor = isListening ? "#4ade80" : isSpeaking ? "#00e5ff" : "rgba(0,229,255,0.35)";

  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center relative overflow-hidden ${className}`}
      style={{
        background: "radial-gradient(ellipse at 50% 40%, hsl(270,70%,7%) 0%, hsl(240,60%,3%) 70%)",
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isSpeaking
            ? "radial-gradient(ellipse at 50% 45%, rgba(0,229,255,0.06) 0%, transparent 65%)"
            : isListening
            ? "radial-gradient(ellipse at 50% 45%, rgba(74,222,128,0.05) 0%, transparent 65%)"
            : "none",
          transition: "background 0.6s ease",
        }}
      />

      <div className="relative flex flex-col items-center">
        {Array.from({ length: PARTICLE_COUNT }).map((_, i) => (
          <FloatingParticle key={i} index={i} isSpeaking={isSpeaking} isListening={isListening} />
        ))}

        <div className="relative" style={{ width: 220, height: 220 }}>
          <PulseRing delay={0} scale={0.18} color={borderColor} active={isSpeaking || isListening} />
          <PulseRing delay={0.5} scale={0.25} color={borderColor} active={isSpeaking || isListening} />
          <PulseRing delay={1.0} scale={0.32} color={borderColor} active={isSpeaking} />

          <OrbitRing isSpeaking={isSpeaking} isListening={isListening} />

          <motion.div
            className="absolute rounded-full overflow-hidden"
            style={{
              inset: 0,
              border: `2.5px solid ${borderColor}`,
              boxShadow: `0 0 0 4px ${glowColor}, 0 0 40px ${glowColor}, 0 0 80px ${isListening ? "rgba(74,222,128,0.12)" : "rgba(0,229,255,0.1)"}`,
            }}
            animate={{
              boxShadow: isSpeaking
                ? [
                    `0 0 0 4px rgba(0,229,255,0.4), 0 0 40px rgba(0,229,255,0.5), 0 0 80px rgba(0,229,255,0.12)`,
                    `0 0 0 10px rgba(0,229,255,0.15), 0 0 60px rgba(0,229,255,0.7), 0 0 100px rgba(0,229,255,0.18)`,
                    `0 0 0 4px rgba(0,229,255,0.4), 0 0 40px rgba(0,229,255,0.5), 0 0 80px rgba(0,229,255,0.12)`,
                  ]
                : isListening
                ? [
                    `0 0 0 4px rgba(74,222,128,0.35), 0 0 35px rgba(74,222,128,0.45), 0 0 70px rgba(74,222,128,0.1)`,
                    `0 0 0 8px rgba(74,222,128,0.15), 0 0 55px rgba(74,222,128,0.6), 0 0 90px rgba(74,222,128,0.15)`,
                    `0 0 0 4px rgba(74,222,128,0.35), 0 0 35px rgba(74,222,128,0.45), 0 0 70px rgba(74,222,128,0.1)`,
                  ]
                : `0 0 0 3px rgba(0,229,255,0.18), 0 0 24px rgba(0,229,255,0.12), 0 0 48px rgba(0,229,255,0.06)`,
              scale: isSpeaking ? [1, 1.015, 1] : 1,
            }}
            transition={{
              duration: isSpeaking ? 0.5 : isListening ? 0.8 : 0,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            {src ? (
              <img src={src} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center text-7xl font-display font-bold"
                style={{ background: "hsl(240,50%,10%)", color: "rgba(0,229,255,0.4)" }}
              >
                ?
              </div>
            )}
          </motion.div>
        </div>

        <div className="mt-10 w-64">
          <SoundWave isSpeaking={isSpeaking} />
        </div>
      </div>
    </div>
  );
}
