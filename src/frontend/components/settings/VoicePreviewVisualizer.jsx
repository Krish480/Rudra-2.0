"use client";

import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { Loader2, Square, Volume2 } from "lucide-react";

/**
 * 60fps HiDPI HTML5 Canvas Harmonic Wave & Spectrum Stage for voice previews.
 * Connects to a Web Audio API AnalyserNode (fftSize = 256) while playing,
 * and renders an organic breathing silk wave when idle.
 */
export default function VoicePreviewVisualizer({
  voiceName = "Default Studio Voice",
  providerLabel = "ElevenLabs Neural",
  isPlaying = false,
  isLoading = false,
  analyserNode = null,
  progress = 0,
  durationLabel = "",
  onStop,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = null;
    let phase = 0;

    const freqData = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;
    const timeData = analyserNode ? new Uint8Array(analyserNode.fftSize) : null;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      return { width: rect.width, height: rect.height, dpr };
    };

    const drawFrame = () => {
      const { width, height, dpr } = syncCanvasSize();
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;

      // Subtle horizon hairline
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(width, cy);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Ambient studio radial spotlight
      const bgGrad = ctx.createRadialGradient(cx, cy, 6, cx, cy, Math.max(width, height) * 0.55);
      bgGrad.addColorStop(0, isPlaying ? "rgba(254, 123, 43, 0.16)" : "rgba(254, 123, 43, 0.06)");
      bgGrad.addColorStop(0.5, isPlaying ? "rgba(34, 211, 238, 0.09)" : "rgba(34, 211, 238, 0.025)");
      bgGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      if (isPlaying && analyserNode && freqData && timeData) {
        analyserNode.getByteFrequencyData(freqData);
        analyserNode.getByteTimeDomainData(timeData);
        if (!reducedMotion) phase += 0.065;

        const binCount = freqData.length;
        let lowBand = 0;
        let midBand = 0;
        let highBand = 0;

        const third = Math.max(1, Math.floor(binCount / 3));
        for (let i = 0; i < binCount; i++) {
          const val = freqData[i] / 255;
          if (i < third) lowBand += val;
          else if (i < third * 2) midBand += val;
          else highBand += val;
        }
        lowBand /= third;
        midBand /= third;
        highBand /= Math.max(1, binCount - third * 2);

        // 1. Subtle symmetrical studio spectrum bars behind harmonic waves
        const barCount = 48;
        const gap = 3;
        const usableW = Math.max(140, width - 36);
        const barW = Math.max(2, (usableW - gap * (barCount - 1)) / barCount);
        const startX = (width - (barW * barCount + gap * (barCount - 1))) / 2;

        const barGrad = ctx.createLinearGradient(0, 0, width, 0);
        barGrad.addColorStop(0, "rgba(34, 211, 238, 0.25)");
        barGrad.addColorStop(0.5, "rgba(254, 123, 43, 0.42)");
        barGrad.addColorStop(1, "rgba(34, 211, 238, 0.25)");
        ctx.fillStyle = barGrad;

        for (let i = 0; i < barCount; i++) {
          const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
          const binIdx = Math.min(binCount - 1, Math.floor(distFromCenter * (binCount * 0.72)));
          const amp = freqData[binIdx] / 255;
          const barH = Math.max(4, amp * (height * 0.68));
          const x = startX + i * (barW + gap);
          const y = cy - barH / 2;

          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, Math.min(3, barW / 2));
          ctx.fill();
        }

        // 2. Layered glowing harmonic sine waves reactive to frequency bands
        const harmonics = [
          {
            color: "rgba(34, 211, 238, 0.72)",
            shadow: "rgba(34, 211, 238, 0.45)",
            freq: 0.024,
            speed: 1.25,
            amp: 12 + midBand * (height * 0.34),
            width: 1.6,
          },
          {
            color: "rgba(254, 123, 43, 0.92)",
            shadow: "rgba(254, 123, 43, 0.55)",
            freq: 0.017,
            speed: 0.95,
            amp: 14 + lowBand * (height * 0.38),
            width: 2.2,
          },
          {
            color: "rgba(255, 255, 255, 0.55)",
            shadow: "rgba(255, 255, 255, 0.25)",
            freq: 0.033,
            speed: 1.65,
            amp: 7 + highBand * (height * 0.28),
            width: 1.15,
          },
        ];

        for (const h of harmonics) {
          ctx.save();
          ctx.beginPath();
          for (let x = 0; x <= width; x += 3) {
            const env = Math.pow(Math.sin((x / width) * Math.PI), 1.35);
            const timeSample = timeData[Math.min(timeData.length - 1, Math.floor((x / width) * timeData.length))];
            const timeOffset = ((timeSample - 128) / 128) * 14;
            const y = cy + (Math.sin(x * h.freq + phase * h.speed) * h.amp + timeOffset) * env;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.shadowColor = h.shadow;
          ctx.shadowBlur = 10;
          ctx.strokeStyle = h.color;
          ctx.lineWidth = h.width;
          ctx.stroke();
          ctx.restore();
        }
      } else {
        // Calm silk breathing waves (idle or loading)
        const speed = isLoading ? 0.075 : 0.022;
        if (!reducedMotion) phase += speed;

        const baseAmp = isLoading ? 15 : 7.5;
        const waves = [
          { color: "rgba(34, 211, 238, 0.36)", freq: 0.028, offset: 1.4, amp: baseAmp * 0.72, lw: 1.35 },
          { color: "rgba(254, 123, 43, 0.62)", freq: 0.02, offset: 0, amp: baseAmp, lw: 1.85 },
          { color: "rgba(255, 255, 255, 0.16)", freq: 0.037, offset: 2.9, amp: baseAmp * 0.42, lw: 1 },
        ];

        for (const w of waves) {
          ctx.beginPath();
          for (let x = 0; x <= width; x += 3) {
            const env = Math.pow(Math.sin((x / width) * Math.PI), 1.4);
            const y = cy + Math.sin(x * w.freq + phase + w.offset) * w.amp * env;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = w.color;
          ctx.lineWidth = w.lw;
          ctx.stroke();
        }
      }

      ctx.restore();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    const observer = new ResizeObserver(() => {
      if (reducedMotion) drawFrame();
    });
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, isLoading, analyserNode]);

  const clampedProgress = Math.max(0, Math.min(1, Number(progress) || 0));

  return (
    <div className="rounded-2xl border border-[var(--border-color)] bg-[#07090F] overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
      {/* Studio Visualizer Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-white/[0.07]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
              isPlaying
                ? "bg-[#22D3EE] shadow-[0_0_8px_#22D3EE]"
                : isLoading
                ? "bg-[var(--accent-color)] shadow-[0_0_8px_var(--accent-color)]"
                : "bg-zinc-500"
            }`}
          />
          <Volume2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" strokeWidth={1.75} />
          <span className="text-xs font-medium text-zinc-100 truncate">{voiceName}</span>
          <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 text-[11px] font-medium text-cyan-300 shrink-0">
            {providerLabel}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {durationLabel && (
            <span className="text-[11px] text-zinc-400 tabular-nums hidden sm:inline">
              {durationLabel}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
            {isLoading && <Loader2 className="w-3 h-3 animate-spin text-[var(--accent-color)]" strokeWidth={1.75} />}
            {isLoading ? "Synthesizing" : isPlaying ? "Playing" : "Ready"}
          </span>
          {(isPlaying || isLoading) && onStop && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={onStop}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/15 border border-red-500/35 text-red-300 text-[11px] font-medium hover:bg-red-500/25 transition-colors cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" strokeWidth={1.75} />
              <span>Stop</span>
            </motion.button>
          )}
        </div>
      </div>

      {/* Canvas Stage */}
      <div className="relative w-full h-36 sm:h-40">
        <canvas
          ref={canvasRef}
          aria-label={`Audio visualizer for ${voiceName}`}
          className="w-full h-full block"
        />
      </div>

      {/* Live Playback Progress Track */}
      <div className="h-1 w-full bg-white/[0.04] overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#22D3EE] via-[#FE7B2B] to-[#FE7B2B] transition-[width] duration-100 ease-linear"
          style={{ width: `${clampedProgress * 100}%` }}
        />
      </div>
    </div>
  );
}
