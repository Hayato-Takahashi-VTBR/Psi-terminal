import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  playCrtWarmup,
  playDiskSeek,
  playMemoryTick,
  playPostBeep,
  unlockAudioEngine,
} from '../utils/soundEngine';
import { PsiTridentIcon } from './PsiTridentIcon';

interface RetroBootSequenceProps {
  /** Called once the full vintage boot sequence completes (or user skips it). */
  onComplete: () => void;
  /** Whether Firebase auth initialization is still pending. */
  isWaitingForAuth: boolean;
  /** Active CRT phosphor color theme chosen by the user. */
  crtTheme?: 'green' | 'amber' | 'white';
}

interface BootLine {
  id: string;
  text: string;
  tone?: 'normal' | 'bright' | 'warn' | 'dim';
}

const PROGRESS_WIDTH = 22;

const renderBlockBar = (pct: number) => {
  const clamped = Math.max(0, Math.min(100, pct));
  const filled = Math.round((clamped / 100) * PROGRESS_WIDTH);
  return `[${'█'.repeat(filled)}${'░'.repeat(PROGRESS_WIDTH - filled)}] ${String(Math.round(clamped)).padStart(3, ' ')}%`;
};

/**
 * Full-screen authentic 1980s CRT / IBM-PC style BIOS boot sequence.
 * Runs for ~9.5 seconds with live RAM count, POST checks, drive seek clicks,
 * and CRT power-on animation. Includes a quiet skip option after 1.5s.
 */
export const RetroBootSequence: React.FC<RetroBootSequenceProps> = ({
  onComplete,
  isWaitingForAuth,
  crtTheme = 'green',
}) => {
  const modeLabel = crtTheme === 'amber' ? 'P3' : crtTheme === 'white' ? 'P4' : 'P31';
  const [phase, setPhase] = useState<'warmup' | 'bios' | 'loading' | 'ready'>('warmup');
  const [baseRamKb, setBaseRamKb] = useState(0);
  const [extRamKb, setExtRamKb] = useState(0);
  const [showExtRam, setShowExtRam] = useState(false);
  const [baseRamDone, setBaseRamDone] = useState(false);
  const [extRamDone, setExtRamDone] = useState(false);
  const [visibleLines, setVisibleLines] = useState<BootLine[]>([]);
  const [dosProgress, setDosProgress] = useState(0);
  const [showSkip, setShowSkip] = useState(false);
  const [sequenceFinished, setSequenceFinished] = useState(false);
  const [hddActive, setHddActive] = useState(false);

  const completedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const intervalsRef = useRef<number[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const finishBoot = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    timersRef.current.forEach((t) => window.clearTimeout(t));
    intervalsRef.current.forEach((i) => window.clearInterval(i));
    timersRef.current = [];
    intervalsRef.current = [];
    onComplete();
  };

  useEffect(() => {
    if (sequenceFinished && !isWaitingForAuth) {
      finishBoot();
    }
  }, [sequenceFinished, isWaitingForAuth]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleLines, baseRamKb, extRamKb, dosProgress, phase]);

  useEffect(() => {
    const schedule = (ms: number, fn: () => void) => {
      const id = window.setTimeout(fn, ms);
      timersRef.current.push(id);
    };
    const pushLine = (id: string, text: string, tone: BootLine['tone'] = 'normal') => {
      setVisibleLines((prev) => (prev.some((l) => l.id === id) ? prev : [...prev, { id, text, tone }]));
    };

    // 0.0s — Unlock audio engine & CRT power-on flash / warm-up hum (unmutable)
    unlockAudioEngine();
    playCrtWarmup();

    // 0.85s — BIOS header appears
    schedule(850, () => {
      setPhase('bios');
      playDiskSeek(true);
    });

    // 1.5s — Allow impatient users / returning admins to skip
    schedule(1500, () => {
      setShowSkip(true);
    });

    // 1.35s — Classic base RAM counter (00000K -> 00640K)
    schedule(1350, () => {
      let current = 0;
      const ramInt = window.setInterval(() => {
        current = Math.min(640, current + 32);
        setBaseRamKb(current);
        if (current % 128 === 0) playMemoryTick(true);
        if (current >= 640) {
          window.clearInterval(ramInt);
          setBaseRamDone(true);
          setShowExtRam(true);
        }
      }, 65);
      intervalsRef.current.push(ramInt);
    });

    // 2.85s — Extended RAM counter (00000K -> 01024K)
    schedule(2850, () => {
      let ext = 0;
      const extInt = window.setInterval(() => {
        ext = Math.min(1024, ext + 128);
        setExtRamKb(ext);
        if (ext % 256 === 0) playMemoryTick(true);
        if (ext >= 1024) {
          window.clearInterval(extInt);
          setExtRamDone(true);
        }
      }, 75);
      intervalsRef.current.push(extInt);
    });

    // 3.7s — Single BIOS POST beep + hardware detection lines
    schedule(3700, () => {
      playPostBeep();
      pushLine('hw-vid', 'VÍDEO: ADAPTADOR FÓSFORO VERDE 80x25 ........ [ OK ]');
    });
    schedule(4150, () => {
      playDiskSeek(true);
      pushLine('hw-kbd', 'TECLADO: CONTROLADOR AT-84 .................. [ OK ]');
    });
    schedule(4580, () => {
      pushLine('hw-rtc', 'RELÓGIO CMOS: 03:01:00 ...................... [ OK ]', 'bright');
    });
    schedule(5050, () => {
      setHddActive(true);
      playDiskSeek(true);
      pushLine('hw-fdd', 'UNIDADE A: DISQUETE 5.25" (1.2MB) ........... [ OK ]');
    });
    schedule(5520, () => {
      playDiskSeek(true);
      pushLine('hw-hdd', 'UNIDADE C: DISCO RÍGIDO PSI-20MB ............ [ OK ]');
      setHddActive(false);
    });
    schedule(6000, () => {
      playDiskSeek(true);
      pushLine('hw-mdm', 'MODEM ACÚSTICO: 1200 BAUD / LINHA 00 ........ [ SYNC ]');
    });
    schedule(6450, () => {
      pushLine('hw-err', 'AVISO: CAMADA EXTERNA (BILHETEIRA) .......... [ ROMPIDA ]', 'warn');
    });

    // 7.05s — Loading PSI-DOS & mounting filesystem
    schedule(7050, () => {
      setPhase('loading');
      setHddActive(true);
      playDiskSeek(true);
      pushLine('os-sep', '--------------------------------------------------------', 'dim');
      pushLine('os-boot', 'Iniciando PSI-DOS v4.20...', 'bright');
    });
    schedule(7500, () => {
      playDiskSeek(true);
      pushLine('os-himem', '  > Carregando HIMEM.SYS e driver P31...');
    });
    schedule(7920, () => {
      playDiskSeek(true);
      pushLine('os-mnt', '  > Montando /RAIZ, /PESQUISA, /LOGS...');
    });

    // 7.1s -> 9.05s — Blocky loading bar
    schedule(7100, () => {
      let pct = 0;
      const barInt = window.setInterval(() => {
        pct = Math.min(100, pct + Math.floor(6 + Math.random() * 7));
        setDosProgress(pct);
        if (pct >= 100) {
          window.clearInterval(barInt);
          setHddActive(false);
        }
      }, 135);
      intervalsRef.current.push(barInt);
    });

    // 9.15s — Ready beep & handoff
    schedule(9150, () => {
      setDosProgress(100);
      setHddActive(false);
      setPhase('ready');
      playPostBeep();
      pushLine('os-ready', 'C:\\PSI> TERMINAL PRONTO. ABRINDO INTERFACE...', 'bright');
    });

    // 9.9s — Enter terminal
    schedule(9900, () => {
      setSequenceFinished(true);
    });

    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      intervalsRef.current.forEach((i) => window.clearInterval(i));
      timersRef.current = [];
      intervalsRef.current = [];
    };
  }, []);

  // Allow ESC or Enter to skip once skip is visible
  useEffect(() => {
    if (!showSkip) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finishBoot();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSkip]);

  return (
    <div
      onPointerDown={() => unlockAudioEngine()}
      className="h-[100dvh] w-full bg-[#060807] p-1.5 sm:p-4 md:p-6 flex items-center justify-center overflow-hidden font-mono select-none"
    >
      {/* Outer 1977 Monitor Housing */}
      <div
        className={`w-full h-full max-w-[1400px] border-2 md:border-[12px] rounded-md md:rounded-[28px] flex flex-col overflow-hidden relative ${
          crtTheme === 'amber'
            ? 'crt-monitor-housing-amber border-[#2c241b]'
            : 'crt-monitor-housing border-zinc-800/95'
        }`}
      >
        {/* Recessed CRT Glass Tube */}
        <div
          data-crt-theme={crtTheme}
          className={`flex-1 min-h-0 relative overflow-hidden crt-no-glow crt-turn-on rounded-sm md:rounded-[20px] md:m-2 flex flex-col ${
            crtTheme === 'amber' ? 'crt-monitor-frame-amber' : 'crt-monitor-frame'
          }`}
        >
          {/* Authentic CRT Raster Mask, Glass Reflection & Curved Edge Vignette */}
          <div className="absolute inset-0 pointer-events-none z-40 opacity-[0.42] crt-overlay rounded-sm md:rounded-[20px]" />
          <div
            className={`absolute inset-0 pointer-events-none z-40 rounded-sm md:rounded-[20px] ${
              crtTheme === 'amber' ? 'crt-glass-reflection-amber' : 'crt-glass-reflection'
            }`}
          />
          <div
            className={`absolute inset-0 pointer-events-none z-40 rounded-sm md:rounded-[20px] ${
              crtTheme === 'amber' ? 'crt-edge-vignette-amber' : 'crt-edge-vignette'
            }`}
          />
          <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden rounded-sm md:rounded-[20px]">
            <div className="absolute top-0 left-0 w-full h-[2px] bg-green-300/[0.08] animate-scanline" />
          </div>

          {/* Skip control only (boot audio is intentionally unmutable) */}
          {showSkip && (
            <div className="absolute top-3 right-3 z-50">
              <button
                type="button"
                onClick={finishBoot}
                className="px-2.5 py-1 border border-green-700/80 bg-black/85 text-green-400 hover:text-green-200 hover:border-green-400 text-[9px] sm:text-[10px] uppercase tracking-widest cursor-pointer transition-colors"
              >
                [ESC] Pular
              </button>
            </div>
          )}

          {/* Authentic BIOS Text Screen */}
          <div
            ref={scrollRef}
            className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-5 sm:p-9 md:p-11 text-green-500/90 crt-no-glow text-[10px] sm:text-xs md:text-sm leading-relaxed relative z-10"
          >
            {phase !== 'warmup' && (
              <div className="max-w-3xl space-y-1.5">
                {/* BIOS Header */}
                <div className="flex items-start justify-between gap-4 border-b border-green-900/70 pb-3 mb-4">
                  <div className="space-y-0.5">
                    <div className="text-green-400 font-bold tracking-wider">
                      PSI-BIOS (C) 1974–1977 PSI SYSTEMS CORP.
                    </div>
                    <div className="text-green-500/75">
                      TERMINAL MONOCROMÁTICO {modeLabel} // REV 4.2.0
                    </div>
                    <div className="text-green-600/80">
                      CPU: PSI-8086 @ 4.77 MHz &nbsp;|&nbsp; FPU: NENHUM
                    </div>
                  </div>
                  <PsiTridentIcon className="w-9 h-9 sm:w-11 sm:h-11 text-green-500/80 shrink-0 hidden xs:block" />
                </div>

                {/* Live RAM Counter */}
                <div className="space-y-0.5 mb-3">
                  <div>
                    MEMÓRIA BASE:{' '}
                    <span className="text-green-300/90 font-bold">
                      {String(baseRamKb).padStart(5, '0')} KB
                    </span>
                    {baseRamDone ? ' OK' : ' _'}
                  </div>
                  {showExtRam && (
                    <div>
                      MEMÓRIA EST.:{' '}
                      <span className="text-green-300/90 font-bold">
                        {String(extRamKb).padStart(5, '0')} KB
                      </span>
                      {extRamDone ? ' OK' : ' _'}
                    </div>
                  )}
                </div>

                {/* Hardware & Boot Lines */}
                <div className="space-y-1 pt-1">
                  {visibleLines.map((line) => (
                    <div
                      key={line.id}
                      className={
                        line.tone === 'warn'
                          ? 'text-amber-400/90 font-bold'
                          : line.tone === 'bright'
                          ? 'text-green-300/90 font-bold'
                          : line.tone === 'dim'
                          ? 'text-green-800'
                          : 'text-green-500/85'
                      }
                    >
                      {line.text}
                    </div>
                  ))}
                </div>

                {/* Blocky DOS Loading Bar */}
                {(phase === 'loading' || phase === 'ready') && (
                  <div className="pt-4 space-y-1">
                    <div className="text-green-400/90 font-bold tracking-tight whitespace-pre overflow-x-auto">
                      {renderBlockBar(dosProgress)}
                    </div>
                    {isWaitingForAuth && phase === 'ready' && (
                      <div className="text-amber-400/85 text-[10px] sm:text-xs">
                        Aguardando confirmação de rede da estação...
                      </div>
                    )}
                  </div>
                )}

                {/* Classic Blinking Block Cursor */}
                <div className="pt-2 flex items-center gap-1">
                  <span className="inline-block w-2 h-3.5 sm:w-2.5 sm:h-4 bg-green-500/85 retro-block-cursor" />
                </div>
              </div>
            )}
          </div>

          {/* Subtle Bottom Monitor Info Strip */}
          <div className="shrink-0 border-t border-green-900/50 bg-black/80 px-4 sm:px-7 py-1.5 flex items-center justify-between text-[9px] sm:text-[10px] text-green-700 uppercase tracking-widest relative z-20">
            <span>MODO: TEXTO 80×25</span>
            <span className="hidden sm:inline">ESTAÇÃO ZERO // LINHA 00</span>
            <span>{crtTheme === 'amber' ? 'P3-AMBER' : crtTheme === 'white' ? 'P4-WHITE' : 'P31-GREEN'}</span>
          </div>
        </div>

        {/* Physical Monitor Bottom Chin with LEDs */}
        <div className="shrink-0 bg-zinc-900 px-4 py-1.5 md:py-2 flex items-center justify-between border-t border-zinc-800 text-[8px] sm:text-[9px] text-zinc-500 uppercase tracking-[0.22em]">
          <span className="font-bold text-zinc-400">PSI // MODELO MK-IV</span>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  hddActive
                    ? 'bg-amber-400'
                    : 'bg-zinc-700'
                }`}
              />
              HDD
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-green-500/85" />
              PWR
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
