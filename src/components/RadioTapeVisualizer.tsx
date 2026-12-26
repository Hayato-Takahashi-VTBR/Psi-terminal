import * as React from 'react';
import { useEffect, useRef, useState } from 'react';

interface RadioTapeVisualizerProps {
  playing: boolean;
  overload?: boolean;
  staticOnly?: boolean;
  numericFreq: number | null;
}

const TapeReel: React.FC<{ spinning: boolean; overload?: boolean; reverse?: boolean }> = ({
  spinning,
  overload,
  reverse,
}) => (
  <svg
    viewBox="0 0 36 36"
    className={`w-7 h-7 sm:w-8 sm:h-8 shrink-0 ${
      spinning
        ? overload
          ? 'animate-[spin_0.55s_linear_infinite]'
          : reverse
          ? 'animate-[spin_4.2s_linear_infinite_reverse]'
          : 'animate-[spin_3.6s_linear_infinite]'
        : ''
    }`}
    aria-hidden="true"
  >
    <circle
      cx="18"
      cy="18"
      r="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      className={overload ? 'text-red-400/90' : spinning ? 'text-green-300/90' : 'text-green-800'}
    />
    <circle
      cx="18"
      cy="18"
      r="11.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeDasharray="6 3"
      className={overload ? 'text-red-500/35' : spinning ? 'text-green-500/35' : 'text-green-950'}
    />
    {[0, 120, 240].map((deg) => (
      <rect
        key={deg}
        x="16.8"
        y="5.5"
        width="2.4"
        height="7"
        rx="0.5"
        fill="currentColor"
        transform={`rotate(${deg} 18 18)`}
        className={overload ? 'text-red-400' : spinning ? 'text-green-400' : 'text-green-800'}
      />
    ))}
    <circle
      cx="18"
      cy="18"
      r="3.2"
      fill="currentColor"
      className={overload ? 'text-red-300' : spinning ? 'text-green-200' : 'text-green-700'}
    />
  </svg>
);

export const RadioTapeVisualizer: React.FC<RadioTapeVisualizerProps> = ({
  playing,
  overload,
  staticOnly,
  numericFreq,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tapeCounter, setTapeCounter] = useState(0);

  useEffect(() => {
    if (!playing || staticOnly) return;
    const id = window.setInterval(() => {
      setTapeCounter((prev) => (prev + 1) % 1000);
    }, 950);
    return () => window.clearInterval(id);
  }, [playing, staticOnly]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const freqFactor =
      numericFreq && Number.isFinite(numericFreq)
        ? 0.045 + ((numericFreq % 20) / 20) * 0.045
        : 0.06;

    const renderFrame = () => {
      const w = canvas.width;
      const h = canvas.height;
      const mid = h / 2;

      ctx.clearRect(0, 0, w, h);

      // Faint oscilloscope graticule grid
      ctx.strokeStyle = overload ? 'rgba(239,68,68,0.16)' : 'rgba(74,222,128,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, mid);
      ctx.lineTo(w, mid);
      for (let gx = w / 6; gx < w; gx += w / 6) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
      }
      ctx.stroke();

      // Active phosphor waveform
      ctx.beginPath();
      ctx.lineWidth = overload ? 1.8 : 1.5;
      ctx.strokeStyle = overload
        ? 'rgba(248,113,113,0.95)'
        : playing
        ? staticOnly
          ? 'rgba(134,239,172,0.55)'
          : 'rgba(74,222,128,0.95)'
        : 'rgba(34,197,94,0.38)';

      for (let x = 0; x < w; x++) {
        let y = mid;
        if (overload) {
          const spike = Math.sin(x * 0.24 + phase * 3.1) * 0.72 + Math.cos(x * 0.53 - phase * 4.4) * 0.4;
          const jitter = (Math.random() - 0.5) * 0.55;
          y = mid + Math.max(-0.92, Math.min(0.92, spike + jitter)) * (h * 0.44);
        } else if (playing && staticOnly) {
          y = mid + (Math.random() - 0.5) * (h * 0.46);
        } else if (playing) {
          const envelope = 0.55 + 0.45 * Math.sin(x * 0.028 + phase * 0.9);
          const carrier = Math.sin(x * freqFactor + phase * 2.1);
          const harm = Math.sin(x * (freqFactor * 2.35) - phase * 1.35) * 0.32;
          const tinyNoise = (Math.random() - 0.5) * 0.08;
          y = mid + (carrier + harm + tinyNoise) * envelope * (h * 0.34);
        } else {
          y = mid + Math.sin(x * 0.03 + phase * 0.4) * 0.8 + (Math.random() - 0.5) * 0.4;
        }

        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      phase += overload ? 0.28 : playing ? 0.14 : 0.035;
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, overload, staticOnly, numericFreq]);

  const formattedCounter = String(tapeCounter).padStart(3, '0');

  return (
    <div
      aria-label="Visualizador de onda e fita magnética"
      className={`flex items-center gap-2 sm:gap-3 px-2 py-1.5 mb-2 border bg-black/90 ${
        overload ? 'border-red-500/70' : 'border-green-900/75'
      }`}
    >
      <div className="flex items-center gap-1.5 shrink-0">
        <TapeReel spinning={playing} overload={overload} />
        <div className="hidden xs:flex flex-col items-center leading-none">
          <span
            className={`text-[7px] font-bold tracking-[0.18em] uppercase ${
              overload ? 'text-red-400' : playing ? 'text-green-400' : 'text-green-700'
            }`}
          >
            FITA
          </span>
          <span
            className={`text-[9px] font-bold tabular-nums tracking-widest mt-0.5 px-1 py-0.5 border border-green-900/70 bg-black ${
              overload ? 'text-red-300' : playing ? 'text-green-200' : 'text-green-700'
            }`}
          >
            {formattedCounter}
          </span>
        </div>
        <TapeReel spinning={playing} overload={overload} reverse />
      </div>

      <div className="flex-1 min-w-0 h-8 sm:h-9 border border-green-900/60 bg-black relative overflow-hidden">
        <canvas
          ref={canvasRef}
          width={280}
          height={36}
          className="w-full h-full block"
        />
        <span
          className={`absolute top-0.5 right-1 text-[7px] font-bold uppercase tracking-widest pointer-events-none ${
            overload ? 'text-red-400 animate-pulse' : playing ? 'text-green-400/80' : 'text-green-800'
          }`}
        >
          {overload ? 'CLIP' : playing ? (staticOnly ? 'RUÍDO' : 'ONDA') : 'IDLE'}
        </span>
      </div>
    </div>
  );
};
