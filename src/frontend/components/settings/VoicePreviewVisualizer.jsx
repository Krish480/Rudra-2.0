"use client";

import { useEffect, useRef } from "react";

/**
 * Live graphic audio visualizer for voice previews.
 * Connects to a Web Audio API AnalyserNode (fftSize = 128) while playing,
 * and renders a calm breathing wave when idle.
 */
export default function VoicePreviewVisualizer({
  voiceName = "ElevenLabs Default",
  providerLabel = "ElevenLabs",
  isPlaying = false,
  isLoading = false,
  analyserNode = null,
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

      // Background subtle grid/glow
      const bgGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(width, height) * 0.55);
      bgGrad.addColorStop(0, isPlaying ? "rgba(254, 123, 43, 0.14)" : "rgba(254, 123, 43, 0.06)");
      bgGrad.addColorStop(0.55, isPlaying ? "rgba(34, 211, 238, 0.08)" : "rgba(34, 211, 238, 0.02)");
      bgGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      if (isPlaying && analyserNode && freqData && timeData) {
        analyserNode.getByteFrequencyData(freqData);
        analyserNode.getByteTimeDomainData(timeData);

        let energySum = 0;
        const binCount = freqData.length;
        for (let i = 0; i < binCount; i++) {
          energySum += freqData[i] / 255;
        }
        const avgEnergy = energySum / Math.max(1, binCount);

        // 1. Glowing radial pulse rings
        const baseRadius = Math.min(width, height) * 0.2;
        for (let ring = 0; ring < 3; ring++) {
          const r = baseRadius + ring * 14 + avgEnergy * (22 + ring * 10);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle =
            ring % 2 === 0
              ? `rgba(254, 123, 43, ${0.38 - ring * 0.09})`
              : `rgba(34, 211, 238, ${0.28 - ring * 0.07})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // 2. Symmetrical multi-bar equalizer
        const barCount = 40;
        const gap = 4;
        const usableW = Math.max(120, width - 32);
        const barW = Math.max(2, (usableW - gap * (barCount - 1)) / barCount);
        const startX = (width - (barW * barCount + gap * (barCount - 1))) / 2;

        const barGrad = ctx.createLinearGradient(0, 0, width, 0);
        barGrad.addColorStop(0, "#22D3EE");
        barGrad.addColorStop(0.5, "#FE7B2B");
        barGrad.addColorStop(1, "#22D3EE");

        ctx.fillStyle = barGrad;
        for (let i = 0; i < barCount; i++) {
          // Mirror bins symmetrically from center outwards
          const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
          const binIdx = Math.min(binCount - 1, Math.floor(distFromCenter * (binCount * 0.75)));
          const amp = freqData[binIdx] / 255;
          const barH = Math.max(6, amp * (height * 0.72));
          const x = startX + i * (barW + gap);
          const y = cy - barH / 2;

          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, Math.min(4, barW / 2));
          ctx.fill();
        }

        // 3. Subtle live time-domain waveform overlay
        ctx.beginPath();
        const sliceW = width / timeData.length;
        for (let i = 0; i < timeData.length; i++) {
          const v = (timeData[i] - 128) / 128;
          const y = cy + v * (height * 0.25);
          const x = i * sliceW;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        // Calm idle / loading breathing wave
        const speed = isLoading ? 0.075 : 0.025;
        if (!reducedMotion) phase += speed;

        const amplitude = isLoading ? 14 : 7;

        // Calm central ring
        ctx.beginPath();
        ctx.arc(cx, cy, 26 + (isLoading ? Math.sin(phase * 2) * 4 : Math.sin(phase) * 2), 0, Math.PI * 2);
        ctx.strokeStyle = isLoading ? "rgba(34, 211, 238, 0.35)" : "rgba(254, 123, 43, 0.22)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Two gentle sine waves in amber and cyan
        const waves = [
          { color: "rgba(254, 123, 43, 0.55)", freq: 0.022, offset: 0, amp: amplitude },
          { color: "rgba(34, 211, 238, 0.38)", freq: 0.031, offset: 1.8, amp: amplitude * 0.72 },
        ];

        for (const w of waves) {
          ctx.beginPath();
          for (let x = 0; x <= width; x += 4) {
            const env = Math.sin((x / width) * Math.PI);
            const y = cy + Math.sin(x * w.freq + phase + w.offset) * w.amp * env;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = w.color;
          ctx.lineWidth = 1.75;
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

  return (
    <div className="rounded-2xl border border-[var(--border-color)] bg-[#070A10]/90 overflow-hidden shadow-inner">
      {/* Studio Visualizer Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-white/[0.07]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isPlaying
                ? "bg-[#22D3EE] shadow-[0_0_8px_#22D3EE]"
                : isLoading
                ? "bg-[var(--accent-color)] shadow-[0_0_8px_var(--accent-color)]"
                : "bg-[var(--accent-color)]/60"
            }`}
          />
          <span className="text-xs font-bold text-gray-100 truncate">{voiceName}</span>
          <span className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10px] font-semibold text-cyan-300 shrink-0">
            {providerLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            {isLoading ? "Synthesizing..." : isPlaying ? "Live Preview" : "Idle"}
          </span>
          {isPlaying && onStop && (
            <button
              type="button"
              onClick={onStop}
              className="px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 text-[11px] font-semibold hover:bg-red-500/30 transition-colors cursor-pointer"
            >
              Stop
            </button>
          )}
        </div>
      </div>

      {/* Canvas Graphic Display */}
      <div className="relative w-full h-32 sm:h-36">
        <canvas
          ref={canvasRef}
          aria-label={`Audio visualizer for ${voiceName}`}
          className="w-full h-full block"
        />
      </div>
    </div>
  );
}
