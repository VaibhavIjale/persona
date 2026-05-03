import { useRef, useEffect, useState } from "react";

interface VADOptions {
  enabled: boolean;
  threshold?: number;
  silenceTimeout?: number;
  onSpeechStart?: () => void;
  onSpeechEnd?: () => void;
}

export function useVAD({
  enabled,
  threshold = 0.013,
  silenceTimeout = 1600,
  onSpeechStart,
  onSpeechEnd,
}: VADOptions) {
  const [volume, setVolume] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const animRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSpeakingRef = useRef(false);
  const onSpeechStartRef = useRef(onSpeechStart);
  const onSpeechEndRef = useRef(onSpeechEnd);

  useEffect(() => { onSpeechStartRef.current = onSpeechStart; }, [onSpeechStart]);
  useEffect(() => { onSpeechEndRef.current = onSpeechEnd; }, [onSpeechEnd]);

  useEffect(() => {
    if (!enabled) {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      contextRef.current?.close().catch(() => {});
      streamRef.current = null;
      contextRef.current = null;
      isSpeakingRef.current = false;
      setVolume(0);
      return;
    }

    let active = true;

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (!active) { stream.getTracks().forEach((t) => t.stop()); return; }

        streamRef.current = stream;
        const ctx = new AudioContext();
        contextRef.current = ctx;

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.82;
        source.connect(analyser);

        const buffer = new Float32Array(analyser.fftSize);

        function tick() {
          if (!active) return;
          analyser.getFloatTimeDomainData(buffer);

          let sum = 0;
          for (const x of buffer) sum += x * x;
          const rms = Math.sqrt(sum / buffer.length);
          setVolume(rms);

          if (rms > threshold) {
            if (!isSpeakingRef.current) {
              isSpeakingRef.current = true;
              onSpeechStartRef.current?.();
            }
            if (silenceTimerRef.current) {
              clearTimeout(silenceTimerRef.current);
              silenceTimerRef.current = null;
            }
          } else if (isSpeakingRef.current && !silenceTimerRef.current) {
            silenceTimerRef.current = setTimeout(() => {
              if (isSpeakingRef.current && active) {
                isSpeakingRef.current = false;
                silenceTimerRef.current = null;
                onSpeechEndRef.current?.();
              }
            }, silenceTimeout);
          }

          animRef.current = requestAnimationFrame(tick);
        }

        tick();
      } catch {
        // mic access denied — silently fail
      }
    }

    start();

    return () => {
      active = false;
      if (animRef.current) cancelAnimationFrame(animRef.current);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      contextRef.current?.close().catch(() => {});
      isSpeakingRef.current = false;
    };
  }, [enabled, threshold, silenceTimeout]);

  return { volume };
}
