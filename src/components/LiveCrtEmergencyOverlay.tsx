import * as React from 'react';
import { useEffect, useState } from 'react';
import { AlertTriangle, Eye, Radio, ShieldAlert, X } from 'lucide-react';
import type { LiveArgEventPayload } from '../utils/liveArgEventsConfig';

interface LiveCrtEmergencyOverlayProps {
  event: LiveArgEventPayload | null;
  onDismiss: () => void;
}

export const LiveCrtEmergencyOverlay: React.FC<LiveCrtEmergencyOverlayProps> = ({
  event,
  onDismiss,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    if (!event) {
      setSecondsLeft(0);
      return;
    }
    if (event.autoCloseSec > 0) {
      setSecondsLeft(event.autoCloseSec);
      const timer = window.setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            window.clearInterval(timer);
            onDismiss();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => window.clearInterval(timer);
    }
    setSecondsLeft(0);
  }, [event, onDismiss]);

  useEffect(() => {
    if (!event) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [event, onDismiss]);

  if (!event) return null;

  const isCritical = event.severity === 'critical';
  const isWarning = event.severity === 'warning';
  const isNarrative = event.kind === 'narrative_drop';

  const palette = isCritical
    ? {
        backdrop: 'bg-red-950/70 animate-ram-emergency',
        border: 'border-red-500 shadow-[0_0_40px_rgba(239,68,68,0.45)]',
        bar: 'bg-red-950/90 border-b border-red-500/80 text-red-100',
        chip: 'border-red-400 bg-red-600/25 text-red-100',
        accent: 'text-red-300',
        body: 'text-red-50',
        clue: 'border-amber-500/70 bg-amber-950/35 text-amber-100',
        btn: 'border-red-400 bg-red-950/60 hover:bg-red-500 hover:text-black text-red-100',
        progress: 'bg-red-400',
      }
    : isWarning
      ? {
          backdrop: 'bg-amber-950/60',
          border: 'border-amber-400 shadow-[0_0_36px_rgba(245,158,11,0.35)]',
          bar: 'bg-amber-950/90 border-b border-amber-500/70 text-amber-100',
          chip: 'border-amber-400 bg-amber-500/20 text-amber-100',
          accent: 'text-amber-300',
          body: 'text-amber-50',
          clue: 'border-green-500/60 bg-green-950/30 text-green-100',
          btn: 'border-amber-400 bg-amber-950/60 hover:bg-amber-400 hover:text-black text-amber-100',
          progress: 'bg-amber-400',
        }
      : {
          backdrop: 'bg-black/75',
          border: 'border-green-400 shadow-[0_0_36px_rgba(34,197,94,0.35)]',
          bar: 'bg-green-950/90 border-b border-green-500/70 text-green-100',
          chip: 'border-green-400 bg-green-500/20 text-green-100',
          accent: 'text-green-300',
          body: 'text-green-50',
          clue: 'border-cyan-500/60 bg-cyan-950/30 text-cyan-100',
          btn: 'border-green-400 bg-green-950/60 hover:bg-green-400 hover:text-black text-green-100',
          progress: 'bg-green-400',
        };

  const progressPct =
    event.autoCloseSec > 0
      ? Math.max(0, Math.min(100, (secondsLeft / event.autoCloseSec) * 100))
      : 0;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={event.title}
      data-testid="live-crt-emergency-overlay"
      className={`fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-6 backdrop-blur-[2px] ${palette.backdrop}`}
    >
      {/* Sync tear bar for dramatic critical/warning intercept feel */}
      {(isCritical || isWarning) && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 h-1.5 bg-white/35 mix-blend-screen animate-ram-tear"
        />
      )}

      {/* Subtle scanline texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-20 crt-noise-texture"
      />

      <div
        className={`relative w-full max-w-xl bg-black/95 border-2 font-mono overflow-hidden ${palette.border} ${
          isCritical ? 'animate-ram-jitter-soft' : ''
        }`}
      >
        {/* Top retro alert bar */}
        <div className={`px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 ${palette.bar}`}>
          <div className="flex items-center gap-2 min-w-0">
            {isCritical ? (
              <ShieldAlert className="w-4 h-4 shrink-0 animate-pulse" />
            ) : isNarrative ? (
              <Radio className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span className="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] truncate">
              {isNarrative ? 'TRANSMISSÃO INTERCEPTADA' : 'ALERTA DE EMERGÊNCIA CRT'}
            </span>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar alerta"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center border border-white/25 hover:bg-white hover:text-black transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auto-close progress bar */}
        {event.autoCloseSec > 0 && (
          <div className="w-full h-1 bg-zinc-900 overflow-hidden">
            <div
              className={`h-full transition-all duration-1000 linear ${palette.progress}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2 py-0.5 border text-[9px] font-bold uppercase tracking-widest ${palette.chip}`}>
              {event.chapterCode}
            </span>
            <span className="text-[9px] uppercase tracking-wider text-zinc-400">
              {isNarrative ? 'ARQUIVO SALVO NO DOSSIÊ' : 'INTERFERÊNCIA AO VIVO'}
            </span>
          </div>

          <h2 className={`text-base sm:text-xl font-black uppercase tracking-[0.12em] leading-snug ${palette.accent}`}>
            {event.title}
          </h2>

          {event.message && (
            <div className={`border-l-2 border-current/40 pl-3.5 py-1 space-y-1.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${palette.body}`}>
              {event.message}
            </div>
          )}

          {event.clueHint && (
            <div className={`border p-3 flex items-start gap-2.5 text-[10px] sm:text-xs leading-relaxed ${palette.clue}`}>
              <Eye className="w-4 h-4 shrink-0 mt-0.5 opacity-90" />
              <div>
                <div className="text-[9px] font-bold uppercase tracking-[0.18em] opacity-80 mb-0.5">
                  Pista Interceptada
                </div>
                <div>{event.clueHint}</div>
              </div>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10">
            <span className="text-[9px] text-zinc-400 uppercase tracking-wider">
              {event.autoCloseSec > 0
                ? `Fechamento automático em ${secondsLeft}s • Digite "dossie" para reler`
                : 'Digite "dossie" no console para reler esta transmissão'}
            </span>

            <button
              type="button"
              onClick={onDismiss}
              data-testid="live-crt-overlay-dismiss"
              className={`min-h-[44px] px-4 py-2 border text-[10px] font-bold uppercase tracking-[0.18em] cursor-pointer transition-colors ${palette.btn}`}
            >
              Confirmar [ESC]
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
