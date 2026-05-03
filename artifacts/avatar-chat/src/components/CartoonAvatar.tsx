import { useState, useEffect, useRef, useMemo } from "react";
import { motion, animate } from "framer-motion";

export type EmotionState = "neutral" | "happy" | "empathetic" | "thinking" | "excited" | "surprised";

interface CartoonAvatarProps {
  imageBase64?: string | null;
  isSpeaking?: boolean;
  isListening?: boolean;
  emotion?: EmotionState;
  className?: string;
}

/* ── color extraction from the uploaded photo ── */
function extractColors(src: string): Promise<{ skin: string; hair: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0);
      const W = img.naturalWidth, H = img.naturalHeight;
      const skinPx = ctx.getImageData(Math.floor(W * 0.5), Math.floor(H * 0.45), 1, 1).data;
      const hairPx = ctx.getImageData(Math.floor(W * 0.5), Math.floor(H * 0.08), 1, 1).data;
      const toHex = ([r, g, b]: Uint8ClampedArray) => `rgb(${r},${g},${b})`;
      resolve({ skin: toHex(skinPx), hair: toHex(hairPx) });
    };
    img.onerror = () => resolve({ skin: "#F2BF96", hair: "#1D0F09" });
    img.src = src;
  });
}

/* ── expression definitions ── */
const EXPRESSIONS: Record<EmotionState, {
  leftBrow: string; rightBrow: string;
  mouthExtraCurve: number; eyeScale: number; headTilt: number;
}> = {
  neutral: {
    leftBrow:  "M 91,155 Q 114,148 140,152",
    rightBrow: "M 180,152 Q 206,148 229,155",
    mouthExtraCurve: 0, eyeScale: 1, headTilt: 0,
  },
  happy: {
    leftBrow:  "M 91,149 Q 114,141 140,146",
    rightBrow: "M 180,146 Q 206,141 229,149",
    mouthExtraCurve: 10, eyeScale: 1.06, headTilt: 2,
  },
  empathetic: {
    leftBrow:  "M 91,152 Q 114,148 140,156",
    rightBrow: "M 180,156 Q 206,148 229,152",
    mouthExtraCurve: -4, eyeScale: 0.94, headTilt: -2,
  },
  thinking: {
    leftBrow:  "M 91,155 Q 114,151 140,155",
    rightBrow: "M 180,149 Q 206,144 229,151",
    mouthExtraCurve: -2, eyeScale: 0.95, headTilt: 3,
  },
  excited: {
    leftBrow:  "M 91,147 Q 114,139 140,144",
    rightBrow: "M 180,144 Q 206,139 229,147",
    mouthExtraCurve: 16, eyeScale: 1.12, headTilt: 0,
  },
  surprised: {
    leftBrow:  "M 91,145 Q 114,137 140,142",
    rightBrow: "M 180,142 Q 206,137 229,145",
    mouthExtraCurve: 0, eyeScale: 1.18, headTilt: 0,
  },
};

/* ── SVG mouth paths for 3 open states ── */
function getMouthPath(openState: 0 | 1 | 2, extraCurve: number) {
  const base = 242;
  const smileUp = extraCurve;
  const lowerDrop = openState === 0 ? 0 : openState === 1 ? 9 : 16;
  const interiorRy = openState === 0 ? 0 : openState === 1 ? 7 : 13;

  const upperLip = `M 128,${base + smileUp}
    Q 145,${base - 6 + smileUp} 160,${base - 2 + smileUp}
    Q 175,${base - 6 + smileUp} 192,${base + smileUp}
    Q 175,${base + 4 + smileUp} 160,${base + 6 + smileUp}
    Q 145,${base + 4 + smileUp} 128,${base + smileUp} Z`;

  const lowerLip = `M 128,${base + smileUp}
    Q 160,${base + 14 + smileUp + lowerDrop} 192,${base + smileUp}
    Q 175,${base + 8 + smileUp + lowerDrop * 0.4} 160,${base + 10 + smileUp + lowerDrop * 0.4}
    Q 145,${base + 8 + smileUp + lowerDrop * 0.4} 128,${base + smileUp} Z`;

  return { upperLip, lowerLip, interiorRy, interiorCy: base + 3 + smileUp };
}

/* ── blinking eyelid overlay ── */
function Eyelid({ cx, cy, isBlinking, eyeScale }: {
  cx: number; cy: number; isBlinking: boolean; eyeScale: number;
}) {
  return (
    <ellipse
      cx={cx} cy={cy}
      rx={22} ry={isBlinking ? 19 * eyeScale : 0}
      style={{ transition: isBlinking ? "ry 0.06s ease-in" : "ry 0.1s ease-out" }}
    />
  );
}

/* ── single eye group ── */
function Eye({ cx, cy, eyeScale, isBlinking, irisColor, pupilX }:
  { cx: number; cy: number; eyeScale: number; isBlinking: boolean; irisColor: string; pupilX: number }) {
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={22} ry={18 * eyeScale} fill="#FAFAFA" />
      <circle cx={cx + pupilX * 0.3} cy={cy} r={12 * eyeScale} fill={irisColor} />
      <circle cx={cx + pupilX * 0.3} cy={cy} r={6.5 * eyeScale} fill="#0F0500" />
      <circle cx={cx + pupilX * 0.3 + 4} cy={cy - 4} r={3.5} fill="white" opacity={0.85} />
      <ellipse cx={cx} cy={cy - 18 * eyeScale} rx={22} ry={6} fill="#F2BF96" />
      <Eyelid cx={cx} cy={cy} isBlinking={isBlinking} eyeScale={eyeScale} />
    </g>
  );
}

/* ── talking wave bars underneath the face ── */
function TalkWave({ isSpeaking }: { isSpeaking: boolean }) {
  const bars = 22;
  return (
    <div className="flex items-end justify-center gap-[3px]" style={{ height: 48, marginTop: 16 }}>
      {Array.from({ length: bars }).map((_, i) => {
        const mid = (bars - 1) / 2;
        const bell = 1 - Math.abs(i - mid) / mid;
        const delay = (i / bars) * 0.5;
        return (
          <motion.div
            key={i}
            className="rounded-full"
            style={{
              width: 3,
              background: isSpeaking
                ? `hsl(${190 + i * 3}, 100%, ${50 + bell * 15}%)`
                : "rgba(0,229,255,0.22)",
            }}
            animate={{
              height: isSpeaking
                ? [6, 6 + bell * 36 * (0.6 + Math.sin(i) * 0.4), 6]
                : [4, 7, 4],
              opacity: isSpeaking ? [0.7, 1, 0.7] : [0.18, 0.3, 0.18],
            }}
            transition={{
              duration: isSpeaking ? 0.38 + Math.random() * 0.22 : 2.2,
              delay, repeat: Infinity, ease: "easeInOut",
            }}
          />
        );
      })}
    </div>
  );
}

/* ── floating sparkle particles ── */
function Particle({ index, active }: { index: number; active: boolean }) {
  const angle = (index / 14) * Math.PI * 2;
  const r = 148 + (index % 3) * 24;
  const x = Math.cos(angle) * r;
  const y = Math.sin(angle) * r;
  const size = 2.5 + (index % 3) * 0.8;
  const dur = 2.8 + (index % 5) * 0.6;
  const color = ["#00e5ff", "#9c27b0", "#7b61ff", "#00e5ff"][index % 4];
  return (
    <motion.div
      className="absolute rounded-full pointer-events-none"
      style={{ width: size, height: size, background: color, left: "50%", top: "45%",
               marginLeft: -size / 2, marginTop: -size / 2 }}
      animate={{
        x: [x, x + Math.sin(index) * 14, x],
        y: [y, y + Math.cos(index) * 14, y],
        opacity: active ? [0.4, 0.85, 0.4] : [0.08, 0.2, 0.08],
        scale: active ? [1, 1.6, 1] : [1, 1.15, 1],
      }}
      transition={{ duration: dur, delay: (index / 14) * dur, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

/* ── main cartoon face SVG ── */
function CartoonFace({
  skinColor, hairColor, irisColor,
  expression, openState, isBlinking, isSpeaking, isListening,
  pupilX,
}: {
  skinColor: string; hairColor: string; irisColor: string;
  expression: typeof EXPRESSIONS[EmotionState];
  openState: 0 | 1 | 2;
  isBlinking: boolean; isSpeaking: boolean; isListening: boolean;
  pupilX: number;
}) {
  const { upperLip, lowerLip, interiorRy, interiorCy } =
    getMouthPath(openState, expression.mouthExtraCurve);

  const glowColor = isListening
    ? "rgba(74,222,128,0.55)"
    : isSpeaking
    ? "rgba(0,229,255,0.65)"
    : "rgba(0,229,255,0.2)";

  return (
    <svg
      viewBox="0 0 320 420"
      style={{ width: "100%", height: "100%", filter: `drop-shadow(0 0 18px ${glowColor})` }}
    >
      {/* ── neck ── */}
      <rect x="132" y="318" width="56" height="50" rx="16" fill={skinColor} />
      <rect x="108" y="355" width="104" height="30" rx="8" fill="#1a0f2e" />

      {/* ── ears ── */}
      <ellipse cx="57" cy="214" rx="15" ry="20" fill={skinColor} />
      <ellipse cx="59" cy="214" rx="9" ry="13" fill={`color-mix(in srgb, ${skinColor} 70%, #c07040)`} />
      <ellipse cx="263" cy="214" rx="15" ry="20" fill={skinColor} />
      <ellipse cx="261" cy="214" rx="9" ry="13" fill={`color-mix(in srgb, ${skinColor} 70%, #c07040)`} />

      {/* ── face oval ── */}
      <ellipse cx="160" cy="212" rx="104" ry="120" fill={skinColor} />

      {/* ── hair back layer ── */}
      <path
        d="M 62,185 Q 58,100 100,68 Q 130,42 160,38 Q 190,42 220,68 Q 262,100 258,185
           Q 248,155 240,135 Q 220,80 160,72 Q 100,80 80,135 Q 72,155 62,185 Z"
        fill={hairColor}
      />

      {/* ── cheek blush ── */}
      <ellipse cx="87" cy="222" rx="24" ry="13" fill="rgba(230,130,100,0.22)" />
      <ellipse cx="233" cy="222" rx="24" ry="13" fill="rgba(230,130,100,0.22)" />

      {/* ── eyebrows ── */}
      <path d={expression.leftBrow}  stroke={hairColor} strokeWidth="5.5" fill="none" strokeLinecap="round" />
      <path d={expression.rightBrow} stroke={hairColor} strokeWidth="5.5" fill="none" strokeLinecap="round" />

      {/* ── left eye ── */}
      <Eye cx={118} cy={180} eyeScale={expression.eyeScale}
           isBlinking={isBlinking} irisColor={irisColor} pupilX={pupilX} />
      {/* ── right eye ── */}
      <Eye cx={202} cy={180} eyeScale={expression.eyeScale}
           isBlinking={isBlinking} irisColor={irisColor} pupilX={pupilX} />

      {/* ── nose ── */}
      <path
        d="M 153,200 Q 150,212 156,218 Q 160,220 164,218 Q 170,212 167,200"
        stroke={`color-mix(in srgb, ${skinColor} 55%, #b06030)`}
        strokeWidth="2" fill="none" strokeLinecap="round"
      />

      {/* ── mouth interior ── */}
      <ellipse cx="160" cy={interiorCy} rx="28" ry={interiorRy} fill="#6B1515" />

      {/* ── teeth (visible when open) ── */}
      {interiorRy > 4 && (
        <ellipse cx="160" cy={interiorCy - 3} rx={22} ry={interiorRy * 0.45} fill="#F8F0E8" />
      )}

      {/* ── upper lip ── */}
      <path d={upperLip} fill="#D4785E" />

      {/* ── lower lip ── */}
      <path d={lowerLip} fill="#C5604A" />

      {/* ── hair front ── */}
      <path
        d="M 62,172 Q 60,90 100,60 Q 130,36 160,32 Q 190,36 220,60 Q 260,90 258,172
           Q 248,140 236,120 Q 215,72 160,66 Q 105,72 84,120 Q 72,140 62,172 Z"
        fill={hairColor}
      />

      {/* ── listening glow ring ── */}
      {isListening && (
        <ellipse cx="160" cy="212" rx="110" ry="126"
          fill="none" stroke="#4ade80" strokeWidth="2.5" opacity="0.45" />
      )}
    </svg>
  );
}

/* ════════════════════════════════════════
   Main exported component
════════════════════════════════════════ */
export function CartoonAvatar({
  imageBase64, isSpeaking = false, isListening = false,
  emotion = "neutral", className = "",
}: CartoonAvatarProps) {
  const [colors, setColors] = useState({ skin: "#F2BF96", hair: "#1D0F09" });
  const [isBlinking, setIsBlinking] = useState(false);
  const [openState, setOpenState] = useState<0 | 1 | 2>(0);
  const [pupilX, setPupilX] = useState(0);
  const blinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mouthTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /* extract colors from photo */
  useEffect(() => {
    if (!imageBase64) return;
    const src = imageBase64.startsWith("data:") ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`;
    extractColors(src).then(setColors);
  }, [imageBase64]);

  /* blink loop */
  useEffect(() => {
    const scheduleBlink = () => {
      blinkTimerRef.current = setTimeout(() => {
        setIsBlinking(true);
        setTimeout(() => { setIsBlinking(false); scheduleBlink(); }, 110);
      }, 2200 + Math.random() * 3200);
    };
    scheduleBlink();
    return () => { if (blinkTimerRef.current) clearTimeout(blinkTimerRef.current); };
  }, []);

  /* talking mouth */
  useEffect(() => {
    if (mouthTimerRef.current) clearInterval(mouthTimerRef.current);
    if (!isSpeaking) { setOpenState(0); return; }
    let step = 0;
    const CYCLE: (0 | 1 | 2)[] = [0, 1, 2, 1, 0, 1, 2, 2, 1, 0];
    mouthTimerRef.current = setInterval(() => {
      setOpenState(CYCLE[step % CYCLE.length]);
      step++;
    }, 110);
    return () => { if (mouthTimerRef.current) clearInterval(mouthTimerRef.current); };
  }, [isSpeaking]);

  /* slow pupil drift */
  useEffect(() => {
    let dir = 1;
    const t = setInterval(() => {
      setPupilX(prev => {
        const next = prev + dir * 0.6;
        if (Math.abs(next) > 5) dir *= -1;
        return next;
      });
    }, 80);
    return () => clearInterval(t);
  }, []);

  const irisColor = useMemo(() => {
    return colors.hair.startsWith("rgb")
      ? colors.hair.replace("rgb", "rgba").replace(")", ",0.85)")
      : "#5C3A28";
  }, [colors.hair]);

  const expr = EXPRESSIONS[emotion] ?? EXPRESSIONS.neutral;
  const isActive = isSpeaking || isListening;

  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center relative overflow-hidden ${className}`}
      style={{
        background: "radial-gradient(ellipse at 50% 38%, hsl(270,70%,7%) 0%, hsl(240,60%,3%) 70%)",
      }}
    >
      {/* bg glow */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-700"
        style={{
          opacity: isActive ? 1 : 0,
          background: isListening
            ? "radial-gradient(ellipse at 50% 42%, rgba(74,222,128,0.07) 0%, transparent 60%)"
            : "radial-gradient(ellipse at 50% 42%, rgba(0,229,255,0.07) 0%, transparent 60%)",
        }}
      />

      {/* particles */}
      <div className="relative flex flex-col items-center">
        {Array.from({ length: 14 }).map((_, i) => (
          <Particle key={i} index={i} active={isActive} />
        ))}

        {/* cartoon face */}
        <motion.div
          style={{ width: 280, height: 310, position: "relative" }}
          animate={{
            rotate: expr.headTilt,
            y: isSpeaking ? [0, -4, 0] : 0,
          }}
          transition={{
            rotate: { duration: 0.6, ease: "easeOut" },
            y: { duration: 0.55, repeat: isSpeaking ? Infinity : 0, ease: "easeInOut" },
          }}
        >
          <CartoonFace
            skinColor={colors.skin}
            hairColor={colors.hair}
            irisColor={irisColor}
            expression={expr}
            openState={openState}
            isBlinking={isBlinking}
            isSpeaking={isSpeaking}
            isListening={isListening}
            pupilX={pupilX}
          />
        </motion.div>

        <TalkWave isSpeaking={isSpeaking} />
      </div>
    </div>
  );
}
