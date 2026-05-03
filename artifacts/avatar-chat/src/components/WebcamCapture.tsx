import { useRef, useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Camera, CameraOff, Eye } from "lucide-react";

interface WebcamCaptureProps {
  onEmotionDetected?: (emotion: string) => void;
  active?: boolean;
}

export function WebcamCapture({ onEmotionDetected, active = false }: WebcamCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isOn, setIsOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const detectionRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: "user" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsOn(true);
      setError(null);
    } catch {
      setError("Camera access denied");
    }
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsOn(false);
    if (detectionRef.current) clearInterval(detectionRef.current);
  }, []);

  const captureFrame = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.65);
    return dataUrl.split(",")[1] ?? null;
  }, []);

  const detectEmotion = useCallback(async () => {
    if (!onEmotionDetected || detecting) return;
    const frame = captureFrame();
    if (!frame) return;
    setDetecting(true);
    try {
      const res = await fetch("/api/openai/emotion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: frame }),
      });
      if (res.ok) {
        const { emotion } = await res.json();
        if (emotion) onEmotionDetected(emotion);
      }
    } catch {
      // silently ignore
    } finally {
      setDetecting(false);
    }
  }, [captureFrame, detecting, onEmotionDetected]);

  /* run emotion detection every 5 seconds when camera is on and conversation is active */
  useEffect(() => {
    if (detectionRef.current) clearInterval(detectionRef.current);
    if (isOn && active && onEmotionDetected) {
      detectionRef.current = setInterval(detectEmotion, 5000);
    }
    return () => { if (detectionRef.current) clearInterval(detectionRef.current); };
  }, [isOn, active, detectEmotion, onEmotionDetected]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  return (
    <div className="fixed bottom-28 right-5 z-20 flex flex-col items-end gap-2">
      <AnimatePresence>
        {isOn && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 10 }}
            className="relative rounded-2xl overflow-hidden border border-white/15 shadow-[0_0_20px_rgba(0,229,255,0.15)]"
            style={{ width: 130, height: 98 }}
          >
            <video
              ref={videoRef}
              muted
              playsInline
              style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
            />
            {detecting && (
              <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary animate-pulse" />
            )}
            <div className="absolute bottom-1 left-2 flex items-center gap-1">
              <Eye className="w-2.5 h-2.5 text-primary" />
              <span className="text-[9px] text-primary font-medium tracking-wide">LIVE</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <p className="text-[10px] text-destructive text-right max-w-[130px]">{error}</p>
      )}

      <motion.button
        whileTap={{ scale: 0.92 }}
        onClick={isOn ? stopCamera : startCamera}
        className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all duration-300 ${
          isOn
            ? "bg-primary/20 border-primary/50 text-primary shadow-[0_0_12px_rgba(0,229,255,0.3)]"
            : "bg-card border-white/10 text-muted-foreground hover:border-primary/30"
        }`}
        title={isOn ? "Turn off camera" : "Turn on camera"}
      >
        {isOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
      </motion.button>
    </div>
  );
}
