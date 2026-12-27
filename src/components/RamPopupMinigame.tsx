import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';
import { playPopupAlert, playPopupClose, playRamCriticalBeep } from '../utils/soundEngine';
import {
  DEFAULT_RAM_MINIGAME_CONFIG,
  type RamMinigameConfig,
} from '../utils/ramMinigameConfig';

export interface RamPopupDifficulty {
  tier: 1 | 2 | 3;
  label: string;
  durationSec: number;
  spawnIntervalMs: number;
  initialPopups: number;
  maxPopups: number;
  drainPerPopupPerSec: number;
  reliefOnClose: number;
  stubbornChance: number;
  evasiveChance: number;
}

export const getRamPopupDifficulty = (
  appearanceNumber: number,
  config: RamMinigameConfig = DEFAULT_RAM_MINIGAME_CONFIG
): RamPopupDifficulty => {
  const scale = Math.max(0.6, Math.min(1.6, config.difficultyScale || 1));
  const bonus = Math.max(-4, Math.min(10, Math.round(config.durationBonusSec || 0)));
  const t2 = config.escalationStartTier2 || 3;
  const t3 = config.escalationStartTier3 || 5;

  if (appearanceNumber >= t3) {
    return {
      tier: 3,
      label: 'COLAPSO',
      durationSec: Math.max(8, Math.min(35, 18 + bonus)),
      spawnIntervalMs: Math.max(460, Math.round(780 / scale)),
      initialPopups: 3,
      maxPopups: 10,
      drainPerPopupPerSec: Number((5.5 * scale).toFixed(2)),
      reliefOnClose: Number(Math.max(3.0, 4.8 / Math.sqrt(scale)).toFixed(2)),
      stubbornChance: 0.5,
      evasiveChance: 0.28,
    };
  }
  if (appearanceNumber >= t2) {
    return {
      tier: 2,
      label: 'CRÍTICO',
      durationSec: Math.max(8, Math.min(35, 15 + bonus)),
      spawnIntervalMs: Math.max(580, Math.round(1060 / scale)),
      initialPopups: 2,
      maxPopups: 8,
      drainPerPopupPerSec: Number((4.4 * scale).toFixed(2)),
      reliefOnClose: Number(Math.max(3.4, 5.6 / Math.sqrt(scale)).toFixed(2)),
      stubbornChance: 0.35,
      evasiveChance: 0.12,
    };
  }
  return {
    tier: 1,
    label: 'INSTÁVEL',
    durationSec: Math.max(7, Math.min(30, 12 + bonus)),
    spawnIntervalMs: Math.max(750, Math.round(1450 / scale)),
    initialPopups: 2,
    maxPopups: 6,
    drainPerPopupPerSec: Number((3.3 * scale).toFixed(2)),
    reliefOnClose: Number(Math.max(4.0, 6.5 / Math.sqrt(scale)).toFixed(2)),
    stubbornChance: 0,
    evasiveChance: 0,
  };
};

interface RoguePopup {
  id: string;
  title: string;
  message: string;
  code: string;
  kbLeak: number;
  xPct: number;
  yPct: number;
  clicksLeft: number;
  maxClicks: number;
  dodgesLeft: number;
  urgent: boolean;
}

const POPUP_TEMPLATES = [
  {
    title: 'VAZAMENTO_RAM.ERR',
    message: 'Bloco não liberado pelo barramento de vídeo.',
    code: '0x00F4',
  },
  {
    title: 'IRQ_CONFLITO_0x03',
    message: 'Interrupção fantasma tentando ocupar memória baixa.',
    code: 'IRQ-03',
  },
  {
    title: 'BUFFER_640K.SYS',
    message: 'Pilha de leitura excedeu o limite seguro.',
    code: 'MEM-OV',
  },
  {
    title: 'SETOR_CORROMPIDO',
    message: 'Tabela de alocação duplicada em laço infinito.',
    code: 'DSK-77',
  },
  {
    title: 'ECO_85.2_MHZ.DAT',
    message: 'Ruído residual injetando quadros no monitor.',
    code: 'RF-852',
  },
  {
    title: 'PROCESSO_ZUMBI.PID',
    message: 'Sub-rotina desconhecida recusou encerramento.',
    code: 'PID-09',
  },
  {
    title: 'RELE_INSTAVEL.LOG',
    message: 'Sobrecarga transitória no painel auxiliar.',
    code: 'RLY-19',
  },
  {
    title: 'PAGINA_INVALIDA',
    message: 'Referência quebrada consumindo registradores.',
    code: 'PG-301',
  },
];

interface RamPopupMinigameProps {
  active: boolean;
  appearanceNumber: number;
  config?: RamMinigameConfig;
  enigmaName?: string | null;
  onWin: () => void;
  onFail: () => void;
}

const getSafePopupCoords = (): { xPct: number; yPct: number } => {
  const isNarrow = typeof window !== 'undefined' && window.innerWidth < 640;
  if (isNarrow) {
    // Keep popups centered horizontally inside mobile viewport and cleanly below the RAM HUD bar
    return {
      xPct: 4 + Math.random() * 6,
      yPct: 24 + Math.random() * 40,
    };
  }
  return {
    xPct: 5 + Math.random() * 56,
    yPct: 20 + Math.random() * 46,
  };
};

const createRandomPopup = (
  diff: RamPopupDifficulty,
  seq: number,
  customTitles: string[]
): RoguePopup => {
  const tpl = POPUP_TEMPLATES[Math.floor(Math.random() * POPUP_TEMPLATES.length)];
  const useCustom = customTitles.length > 0 && Math.random() < 0.45;
  const title = useCustom
    ? customTitles[Math.floor(Math.random() * customTitles.length)]
    : tpl.title;
  const isStubborn = Math.random() < diff.stubbornChance;
  const isEvasive = !isStubborn && Math.random() < diff.evasiveChance;
  const maxClicks = isStubborn ? 2 : 1;
  const pos = getSafePopupCoords();
  return {
    id: `pop_${Date.now()}_${seq}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    message: tpl.message,
    code: tpl.code,
    kbLeak: Math.floor(24 + Math.random() * 44) * (isStubborn ? 2 : 1),
    xPct: pos.xPct,
    yPct: pos.yPct,
    clicksLeft: maxClicks,
    maxClicks,
    dodgesLeft: isEvasive ? 1 : 0,
    urgent: isStubborn || isEvasive || diff.tier === 3,
  };
};

export const RamPopupMinigame: React.FC<RamPopupMinigameProps> = ({
  active,
  appearanceNumber,
  config = DEFAULT_RAM_MINIGAME_CONFIG,
  enigmaName,
  onWin,
  onFail,
}) => {
  const diff = getRamPopupDifficulty(appearanceNumber, config);

  const [popups, setPopups] = useState<RoguePopup[]>([]);
  const [ramPct, setRamPct] = useState(18);
  const [timeLeft, setTimeLeft] = useState(diff.durationSec);
  const [closedCount, setClosedCount] = useState(0);
  const [wonBanner, setWonBanner] = useState(false);

  const seqRef = useRef(0);
  const finishedRef = useRef(false);
  const popupsRef = useRef<RoguePopup[]>([]);
  const ramRef = useRef(18);
  const timeLeftRef = useRef(diff.durationSec);
  const lastCriticalBeepRef = useRef(0);
  const onWinRef = useRef(onWin);
  const onFailRef = useRef(onFail);
  const configRef = useRef(config);

  useEffect(() => {
    onWinRef.current = onWin;
    onFailRef.current = onFail;
    configRef.current = config;
  }, [onWin, onFail, config]);

  useEffect(() => {
    popupsRef.current = popups;
  }, [popups]);

  useEffect(() => {
    if (!active) {
      setPopups([]);
      setRamPct(18);
      setTimeLeft(diff.durationSec);
      setClosedCount(0);
      setWonBanner(false);
      finishedRef.current = false;
      return;
    }

    const activeCfg = configRef.current;
    const currentDiff = getRamPopupDifficulty(appearanceNumber, activeCfg);
    const customTitles = activeCfg.customPopupTitles || [];
    finishedRef.current = false;
    seqRef.current = 0;
    ramRef.current = 18;
    timeLeftRef.current = currentDiff.durationSec;
    lastCriticalBeepRef.current = 0;

    const initial: RoguePopup[] = [];
    for (let i = 0; i < currentDiff.initialPopups; i++) {
      seqRef.current += 1;
      initial.push(createRandomPopup(currentDiff, seqRef.current, customTitles));
    }
    popupsRef.current = initial;
    setPopups(initial);
    setRamPct(18);
    setTimeLeft(currentDiff.durationSec);
    setClosedCount(0);
    setWonBanner(false);
    playPopupAlert(currentDiff.tier >= 2);

    const spawnTimer = window.setInterval(() => {
      if (finishedRef.current) return;
      if (popupsRef.current.length >= currentDiff.maxPopups) return;
      seqRef.current += 1;
      const next = createRandomPopup(currentDiff, seqRef.current, customTitles);
      setPopups((prev) => {
        if (prev.length >= currentDiff.maxPopups) return prev;
        const updated = [...prev, next];
        popupsRef.current = updated;
        return updated;
      });
      playPopupAlert(next.urgent);
    }, currentDiff.spawnIntervalMs);

    let winDelayTimer: number | null = null;
    const tickTimer = window.setInterval(() => {
      if (finishedRef.current) return;

      const nextTime = Math.max(0, timeLeftRef.current - 0.1);
      timeLeftRef.current = nextTime;
      setTimeLeft(nextTime);

      const count = popupsRef.current.length;
      const delta =
        count > 0
          ? count * currentDiff.drainPerPopupPerSec * 0.1
          : -0.55;
      const nextRam = Math.max(5, Math.min(100, ramRef.current + delta));
      ramRef.current = nextRam;
      setRamPct(nextRam);

      const now = Date.now();
      if (nextRam >= 78 && now - lastCriticalBeepRef.current > (nextRam >= 90 ? 480 : 850)) {
        lastCriticalBeepRef.current = now;
        playRamCriticalBeep();
      }

      if (nextRam >= 100) {
        finishedRef.current = true;
        window.clearInterval(spawnTimer);
        window.clearInterval(tickTimer);
        onFailRef.current();
        return;
      }

      if (nextTime <= 0) {
        finishedRef.current = true;
        window.clearInterval(spawnTimer);
        window.clearInterval(tickTimer);
        popupsRef.current = [];
        setPopups([]);
        setWonBanner(true);
        winDelayTimer = window.setTimeout(() => {
          onWinRef.current();
        }, 900);
      }
    }, 100);

    return () => {
      window.clearInterval(spawnTimer);
      window.clearInterval(tickTimer);
      if (winDelayTimer !== null) window.clearTimeout(winDelayTimer);
    };
  }, [active, appearanceNumber]);

  if (!active) return null;

  const handleClosePopup = (popupId: string) => {
    if (finishedRef.current) return;
    const target = popupsRef.current.find((p) => p.id === popupId);
    if (!target) return;

    if (target.dodgesLeft > 0) {
      playPopupAlert(true);
      const pos = getSafePopupCoords();
      const dodged = popupsRef.current.map((p) =>
        p.id === popupId
          ? {
              ...p,
              dodgesLeft: p.dodgesLeft - 1,
              xPct: pos.xPct,
              yPct: pos.yPct,
            }
          : p
      );
      popupsRef.current = dodged;
      setPopups(dodged);
      return;
    }

    if (target.clicksLeft > 1) {
      playPopupClose();
      const weakened = popupsRef.current.map((p) =>
        p.id === popupId ? { ...p, clicksLeft: p.clicksLeft - 1 } : p
      );
      popupsRef.current = weakened;
      setPopups(weakened);
      return;
    }

    playPopupClose();
    setClosedCount((c) => c + 1);
    const nextRam = Math.max(5, ramRef.current - diff.reliefOnClose);
    ramRef.current = nextRam;
    setRamPct(nextRam);
    const remaining = popupsRef.current.filter((p) => p.id !== popupId);
    popupsRef.current = remaining;
    setPopups(remaining);
  };

  const ramRounded = Math.round(ramPct);
  const usedKb = Math.round((ramPct / 100) * 640);
  const isWarm = !wonBanner && ramPct >= 50 && ramPct < 75;
  const isDanger = !wonBanner && ramPct >= 75 && ramPct < 90;
  const isEmergency = !wonBanner && ramPct >= 90;

  const ramBarColor =
    ramPct >= 75
      ? 'bg-red-500 shadow-[0_0_16px_rgba(239,68,68,0.92)]'
      : ramPct >= 48
      ? 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.72)]'
      : 'bg-green-400';

  const noiseOpacity = wonBanner
    ? 0
    : Math.max(0, Math.min(0.24, ((ramPct - 45) / 55) * 0.24));

  return (
    <div
      data-testid="ram-popup-minigame"
      className={`fixed inset-0 z-[130] overflow-hidden font-mono select-none transition-colors duration-200 ${
        isEmergency
          ? 'bg-red-950/55 animate-ram-emergency'
          : isDanger
          ? 'bg-red-950/38 shadow-[inset_0_0_80px_rgba(220,38,38,0.45)] ring-2 ring-inset ring-red-500/75'
          : isWarm
          ? 'bg-black/72 shadow-[inset_0_0_55px_rgba(217,119,6,0.28)]'
          : 'bg-black/65'
      }`}
    >
      {/* Escalating static interference layer as RAM fills */}
      {noiseOpacity > 0.01 && (
        <div
          aria-hidden="true"
          style={{ opacity: noiseOpacity }}
          className="pointer-events-none absolute inset-0 crt-noise-texture mix-blend-screen"
        />
      )}

      {/* Sweeping horizontal CRT sync tear bar on danger / emergency */}
      {(isDanger || isEmergency) && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 animate-ram-tear ${
            isEmergency
              ? 'h-3 bg-gradient-to-b from-transparent via-red-400/55 to-transparent'
              : 'h-1.5 bg-gradient-to-b from-transparent via-red-500/35 to-transparent'
          }`}
        />
      )}

      {/* Top RAM Alert HUD */}
      <div
        className={`absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 w-[min(96vw,680px)] border-2 bg-[#090202]/96 px-3 sm:px-4 py-2 sm:py-2.5 shadow-[0_14px_45px_rgba(0,0,0,0.95)] z-20 ${
          isEmergency
            ? 'border-red-400 shadow-[0_0_28px_rgba(239,68,68,0.65)]'
            : 'border-red-500/90'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-1.5 sm:mb-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                isEmergency
                  ? 'text-red-300 animate-bounce'
                  : 'text-red-400 animate-pulse'
              }`}
            />
            <span className="text-[10px] sm:text-xs font-black uppercase tracking-[0.14em] sm:tracking-[0.18em] text-red-300 truncate">
              {wonBanner
                ? 'MEMÓRIA ESTABILIZADA'
                : isEmergency
                ? 'EMERGÊNCIA 640K! FECHE TUDO!'
                : 'VAZAMENTO DE RAM — FECHE OS POPUPS!'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase shrink-0">
            <span className="px-1.5 py-0.5 border border-amber-500/75 text-amber-300">
              NV.{diff.tier} {diff.label}
            </span>
            <span className="px-1.5 py-0.5 border border-green-700/75 text-green-300 tabular-nums">
              {Math.ceil(timeLeft)}S
            </span>
          </div>
        </div>

        {/* RAM Meter Bar */}
        <div className="h-3.5 sm:h-4 w-full bg-zinc-950 border border-red-900/80 overflow-hidden relative">
          <div
            style={{ width: `${ramPct}%` }}
            className={`h-full transition-all duration-100 ${wonBanner ? 'bg-green-400' : ramBarColor}`}
          />
          <div className="absolute inset-0 flex items-center justify-center text-[9px] font-black tracking-widest text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] tabular-nums">
            RAM: {ramRounded}% ({usedKb}K / 640K)
          </div>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[8px] sm:text-[9px] uppercase tracking-wider text-zinc-400">
          <span className="truncate max-w-[65%]">
            {enigmaName
              ? `EM RISCO: ${enigmaName}`
              : 'FALHA REINICIA O CONSOLE'}
          </span>
          <span className="shrink-0 tabular-nums text-green-400">
            ABERTOS: {popups.length} • OK: {closedCount}
          </span>
        </div>
      </div>

      {/* Win flash banner */}
      {wonBanner && (
        <div className="absolute inset-0 flex items-center justify-center p-4 z-30">
          <div className="border-2 border-green-400 bg-[#020a04]/95 px-6 py-4 text-center shadow-[0_0_40px_rgba(74,222,128,0.35)]">
            <ShieldCheck className="w-8 h-8 text-green-400 mx-auto mb-2" />
            <div className="text-sm font-black uppercase tracking-[0.2em] text-green-300">
              RAM LIBERADA
            </div>
            <div className="text-[10px] text-green-500 mt-1 uppercase tracking-widest">
              {closedCount} janela(s) encerrada(s). Retornando ao terminal...
            </div>
          </div>
        </div>
      )}

      {/* Popup Field (receives escalating jitter as RAM approaches 100%) */}
      <div
        className={`absolute inset-0 ${
          isEmergency
            ? 'animate-ram-jitter-hard'
            : isDanger
            ? 'animate-ram-jitter-soft'
            : ''
        }`}
      >
        {popups.map((p, idx) => (
          <div
            key={p.id}
            style={{
              left: `${p.xPct}%`,
              top: `${p.yPct}%`,
              zIndex: 10 + idx,
            }}
            className={`absolute w-[88vw] max-w-[295px] border-2 bg-[#060303] transition-[left,top] duration-150 ${
              isEmergency
                ? 'shadow-[-2px_0_0_rgba(239,68,68,0.55),2px_0_0_rgba(34,211,238,0.35),0_12px_32px_rgba(0,0,0,0.94)]'
                : 'shadow-[0_12px_32px_rgba(0,0,0,0.92)]'
            } ${
              p.dodgesLeft > 0
                ? 'border-amber-400'
                : p.clicksLeft > 1
                ? 'border-red-400'
                : 'border-red-600/90'
            }`}
          >
            {/* Popup Header */}
            <div
              className={`px-2 py-1 flex items-center justify-between gap-2 text-black select-none ${
                p.dodgesLeft > 0
                  ? 'bg-amber-400'
                  : p.clicksLeft > 1
                  ? 'bg-red-400'
                  : 'bg-red-600'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider truncate">
                  {p.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleClosePopup(p.id)}
                aria-label={`Fechar erro ${p.title}`}
                className="shrink-0 min-w-[38px] min-h-[34px] sm:min-w-[30px] sm:min-h-[26px] flex items-center justify-center bg-black text-red-300 hover:bg-white hover:text-black active:scale-95 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>

            {/* Popup Body */}
            <div className="p-2.5 sm:p-2.5 space-y-2">
              <div className="text-[10px] sm:text-[10px] text-red-100 leading-snug">
                {p.message}
              </div>
              <div className="flex items-center justify-between gap-2 text-[8px] uppercase tracking-wider text-red-300/80">
                <span>
                  {p.code} • +{p.kbLeak}K
                </span>
                {p.dodgesLeft > 0 ? (
                  <span className="px-1 border border-amber-500/80 text-amber-300 font-bold">
                    INSTÁVEL
                  </span>
                ) : p.clicksLeft > 1 ? (
                  <span className="px-1 border border-red-400/80 text-red-200 font-bold">
                    TRAVA {p.clicksLeft}/{p.maxClicks}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => handleClosePopup(p.id)}
                className="w-full py-2.5 sm:py-1.5 border border-red-500/80 bg-red-950/50 hover:bg-red-400 hover:text-black active:bg-red-300 active:text-black text-red-200 text-[10px] sm:text-[9px] font-black uppercase tracking-[0.18em] cursor-pointer transition-colors"
              >
                {p.dodgesLeft > 0
                  ? 'INTERCEPTAR'
                  : p.clicksLeft > 1
                  ? `FORÇAR FECHAMENTO (${p.clicksLeft})`
                  : 'FECHAR PROCESSO'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
