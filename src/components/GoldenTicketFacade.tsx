import * as React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Loader2,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PsiTridentIcon } from './PsiTridentIcon';
import { generateGoldenTicketPng } from './ticketCanvas';
import { db, doc, setDoc, serverTimestamp } from '../firebase';
import {
  playBreachSequence,
  playClick,
  playError,
  playGlitch,
  playKeyTick,
  playPrinterFeed,
  playSuccess,
  playTicketStamp,
  unlockAudioEngine,
  useSoundMuted,
} from '../utils/soundEngine';

interface GoldenTicketFacadeProps {
  onUnlockFacade: () => void;
  mode?: 'facade' | 'reissue';
  onClose?: () => void;
}

interface VerifiedMinecraftPlayer {
  username: string;
  uuid: string;
}

type ImageMode = 'head' | 'body' | 'custom';
type VerifyStatus = 'idle' | 'checking' | 'valid' | 'invalid' | 'error';

const CARRIAGES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const SEAT_LETTERS = ['A', 'B', 'C', 'D'];
const TRIDENT_UNLOCK_CLICKS = 7;

const generateTicketId = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
  const chunk = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `PSI-${chunk(4)}-${chunk(4)}`;
};

const generateRandomSeat = () => {
  const carriage = CARRIAGES[Math.floor(Math.random() * CARRIAGES.length)];
  const row = String(Math.floor(Math.random() * 42) + 1).padStart(2, '0');
  const letter = SEAT_LETTERS[Math.floor(Math.random() * SEAT_LETTERS.length)];
  return { carriage, seat: `${row}${letter}` };
};

const formatIssuedDate = () => {
  const now = new Date();
  const shifted = new Date(now);
  shifted.setFullYear(1977);
  return shifted.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const formatStationClock = () => {
  const now = new Date();
  return now.toLocaleTimeString('pt-BR', { hour12: false });
};

const normalizeUuid = (raw: string) => raw.replace(/-/g, '').toLowerCase();

type LookupResult =
  | { status: 'found'; player: VerifiedMinecraftPlayer }
  | { status: 'not_found' }
  | { status: 'unavailable' };

const fetchJsonWithTimeout = async (url: string, timeoutMs = 4500) => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res;
  } finally {
    window.clearTimeout(timer);
  }
};

const verifyMinecraftNick = async (nick: string): Promise<LookupResult> => {
  const trimmed = nick.trim();
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(trimmed)) return { status: 'not_found' };

  let sawExplicitNotFound = false;

  // 1. PlayerDB
  try {
    const res = await fetchJsonWithTimeout(
      `https://playerdb.co/api/player/minecraft/${encodeURIComponent(trimmed)}`
    );
    if (res.ok) {
      const json = await res.json();
      if (json?.success && json?.data?.player?.username && json?.data?.player?.id) {
        return {
          status: 'found',
          player: {
            username: String(json.data.player.username),
            uuid: normalizeUuid(String(json.data.player.id)),
          },
        };
      }
      if (json?.code === 'minecraft.api_failure' || json?.success === false) {
        sawExplicitNotFound = true;
      }
    } else if (res.status === 404) {
      sawExplicitNotFound = true;
    }
  } catch {
    // try next provider
  }

  // 2. Ashcon
  try {
    const res = await fetchJsonWithTimeout(
      `https://api.ashcon.app/mojang/v2/user/${encodeURIComponent(trimmed)}`
    );
    if (res.ok) {
      const json = await res.json();
      if (json?.username && json?.uuid) {
        return {
          status: 'found',
          player: {
            username: String(json.username),
            uuid: normalizeUuid(String(json.uuid)),
          },
        };
      }
    } else if (res.status === 404) {
      sawExplicitNotFound = true;
    }
  } catch {
    // try next provider
  }

  // 3. Minetools
  try {
    const res = await fetchJsonWithTimeout(
      `https://api.minetools.eu/uuid/${encodeURIComponent(trimmed)}`
    );
    if (res.ok) {
      const json = await res.json();
      if (json?.status === 'OK' && json?.name && json?.id) {
        return {
          status: 'found',
          player: {
            username: String(json.name),
            uuid: normalizeUuid(String(json.id)),
          },
        };
      }
      if (json?.status === 'ERR') {
        sawExplicitNotFound = true;
      }
    }
  } catch {
    // try next provider
  }

  // 4. Crafthead profile
  try {
    const res = await fetchJsonWithTimeout(
      `https://crafthead.net/profile/${encodeURIComponent(trimmed)}`
    );
    if (res.ok) {
      const json = await res.json();
      if (json?.name && json?.id) {
        return {
          status: 'found',
          player: {
            username: String(json.name),
            uuid: normalizeUuid(String(json.id)),
          },
        };
      }
    } else if (res.status === 404) {
      sawExplicitNotFound = true;
    }
  } catch {
    // all providers unreachable
  }

  return sawExplicitNotFound ? { status: 'not_found' } : { status: 'unavailable' };
};

export const GoldenTicketFacade: React.FC<GoldenTicketFacadeProps> = ({
  onUnlockFacade,
  mode = 'facade',
  onClose,
}) => {
  const [nickInput, setNickInput] = useState('');
  const [verifyStatus, setVerifyStatus] = useState<VerifyStatus>('idle');
  const [verifiedPlayer, setVerifiedPlayer] = useState<VerifiedMinecraftPlayer | null>(null);
  const [verifyMessage, setVerifyMessage] = useState('');

  const [ticketId, setTicketId] = useState<string>(() => generateTicketId());
  const [seatInfo, setSeatInfo] = useState<{ carriage: string; seat: string }>(() => generateRandomSeat());
  const [issuedDate] = useState<string>(() => formatIssuedDate());

  const [imageMode, setImageMode] = useState<ImageMode>('head');
  const [customImageDataUrl, setCustomImageDataUrl] = useState<string | null>(null);
  const [customImageName, setCustomImageName] = useState<string>('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printOffsetPct, setPrintOffsetPct] = useState(0);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Secret trident glitch / breach states
  const [tridentClicks, setTridentClicks] = useState(0);
  const [microGlitch, setMicroGlitch] = useState(false);
  const [isBreaching, setIsBreaching] = useState(false);
  const [breachPhrase, setBreachPhrase] = useState('3301');
  const [show3301Flash, setShow3301Flash] = useState(false);
  const [stationClock, setStationClock] = useState<string>(() => formatStationClock());
  const [isMuted, toggleMute] = useSoundMuted();

  const [imageFallbackIdx, setImageFallbackIdx] = useState(0);
  const clickResetTimerRef = useRef<number | null>(null);
  const tridentClicksRef = useRef(0);
  const customImageInputRef = useRef<HTMLInputElement>(null);
  const verifyTimerRef = useRef<number | null>(null);
  const verifyReqIdRef = useRef(0);
  const extraTimersRef = useRef<number[]>([]);
  const breachIntervalRef = useRef<number | null>(null);

  const scheduleTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      extraTimersRef.current = extraTimersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    extraTimersRef.current.push(id);
    return id;
  };

  // Live station clock (real HH:MM:SS paired with 1977 date)
  useEffect(() => {
    const id = window.setInterval(() => setStationClock(formatStationClock()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Clean up all timers/intervals on unmount
  useEffect(() => {
    return () => {
      if (clickResetTimerRef.current) window.clearTimeout(clickResetTimerRef.current);
      if (verifyTimerRef.current) window.clearTimeout(verifyTimerRef.current);
      if (breachIntervalRef.current) window.clearInterval(breachIntervalRef.current);
      extraTimersRef.current.forEach((t) => window.clearTimeout(t));
      extraTimersRef.current = [];
    };
  }, []);

  // Allow Escape to return to terminal in reissue mode
  useEffect(() => {
    if (mode !== 'reissue' || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, onClose]);

  // Real-time debounced Minecraft nick verification
  const runNickVerification = async (rawNick: string) => {
    const trimmed = rawNick.trim();
    if (!trimmed) {
      setVerifyStatus('idle');
      setVerifiedPlayer(null);
      setVerifyMessage('');
      return;
    }

    if (!/^[a-zA-Z0-9_]{3,16}$/.test(trimmed)) {
      setVerifyStatus('invalid');
      setVerifiedPlayer(null);
      setVerifyMessage('Use um Nick válido do Minecraft (3–16 caracteres: letras, números ou _).');
      return;
    }

    const reqId = ++verifyReqIdRef.current;
    setVerifyStatus('checking');
    setVerifyMessage('Verificando registro no Minecraft...');

    try {
      const result = await verifyMinecraftNick(trimmed);
      if (reqId !== verifyReqIdRef.current) return;

      if (result.status === 'found') {
        setVerifiedPlayer(result.player);
        setVerifyStatus('valid');
        setVerifyMessage(`REGISTRO CONFIRMADO: ${result.player.username}`);
        setDownloadError(null);
        playSuccess();
      } else if (result.status === 'not_found') {
        setVerifiedPlayer(null);
        setVerifyStatus('invalid');
        setVerifyMessage('ERRO: Passageiro não encontrado no cadastro.');
        playError();
      } else {
        // Fallback when browser/network/CORS blocks all external Minecraft APIs
        setVerifiedPlayer({ username: trimmed, uuid: trimmed });
        setVerifyStatus('valid');
        setVerifyMessage('Servidores de consulta indisponíveis — liberado pelo formato válido do Minecraft.');
        setDownloadError(null);
      }
    } catch {
      if (reqId !== verifyReqIdRef.current) return;
      setVerifiedPlayer({ username: trimmed, uuid: trimmed });
      setVerifyStatus('valid');
      setVerifyMessage('Servidores de consulta indisponíveis — liberado pelo formato válido do Minecraft.');
      setDownloadError(null);
    }
  };

  useEffect(() => {
    if (verifyTimerRef.current) window.clearTimeout(verifyTimerRef.current);
    const trimmed = nickInput.trim();
    if (!trimmed) {
      verifyReqIdRef.current += 1;
      setVerifyStatus('idle');
      setVerifiedPlayer(null);
      setVerifyMessage('');
      return;
    }
    if (verifiedPlayer && verifiedPlayer.username.toLowerCase() === trimmed.toLowerCase()) {
      return;
    }
    verifyTimerRef.current = window.setTimeout(() => {
      runNickVerification(trimmed);
    }, 650);
  }, [nickInput]);

  // Subtle & escalating glitch on repeated trident clicks
  const handleTridentClick = () => {
    if (isBreaching) return;

    if (clickResetTimerRef.current) window.clearTimeout(clickResetTimerRef.current);
    const nextCount = tridentClicksRef.current + 1;
    tridentClicksRef.current = nextCount;
    setTridentClicks(nextCount);

    if (nextCount >= 3 && nextCount < TRIDENT_UNLOCK_CLICKS) {
      setMicroGlitch(true);
      playGlitch(0.25 + nextCount * 0.11);
      scheduleTimer(() => setMicroGlitch(false), 180 + nextCount * 28);
    } else if (nextCount < 3) {
      playClick();
    }

    if (nextCount >= TRIDENT_UNLOCK_CLICKS) {
      if (mode === 'reissue') {
        setMicroGlitch(true);
        playGlitch(0.75);
        tridentClicksRef.current = 0;
        setTridentClicks(0);
        scheduleTimer(() => setMicroGlitch(false), 320);
        return;
      }

      setIsBreaching(true);
      playBreachSequence();
      const phrases = ['3301', 'PSI // ERR_0x4F', 'SINAL INTERCEPTADO', '3301', 'FACHADA ROMPIDA'];
      let idx = 0;
      setBreachPhrase(phrases[0]);
      if (breachIntervalRef.current) window.clearInterval(breachIntervalRef.current);
      breachIntervalRef.current = window.setInterval(() => {
        idx = (idx + 1) % phrases.length;
        setBreachPhrase(phrases[idx]);
      }, 280);

      scheduleTimer(() => {
        if (breachIntervalRef.current) {
          window.clearInterval(breachIntervalRef.current);
          breachIntervalRef.current = null;
        }
        onUnlockFacade();
      }, 2100);
      return;
    }

    clickResetTimerRef.current = window.setTimeout(() => {
      tridentClicksRef.current = 0;
      setTridentClicks(0);
    }, 4500);
  };

  const handleRerollTicket = () => {
    playClick();
    setTicketId(generateTicketId());
    setSeatInfo(generateRandomSeat());
  };

  const handleCustomImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setDownloadError('Selecione um arquivo de imagem válido.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCustomImageDataUrl(String(reader.result || ''));
      setCustomImageName(file.name);
      setImageMode('custom');
      setDownloadError(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const activeImageData = useMemo(() => {
    if (imageMode === 'custom' && customImageDataUrl) {
      return {
        primary: customImageDataUrl,
        fallbacks: [] as string[],
        fit: 'cover' as const,
      };
    }
    if (verifiedPlayer) {
      if (imageMode === 'body') {
        return {
          primary: `https://mc-heads.net/body/${verifiedPlayer.uuid}/240`,
          fallbacks: [
            `https://mc-heads.net/avatar/${verifiedPlayer.uuid}/240`,
            `https://minotar.net/body/${verifiedPlayer.username}/200.png`,
          ],
          fit: 'contain' as const,
        };
      }
      return {
        primary: `https://mc-heads.net/avatar/${verifiedPlayer.uuid}/240`,
        fallbacks: [
          `https://minotar.net/helm/${verifiedPlayer.username}/240.png`,
          `https://mc-heads.net/head/${verifiedPlayer.uuid}/240`,
        ],
        fit: 'cover' as const,
      };
    }
    return {
      primary: null,
      fallbacks: [] as string[],
      fit: 'cover' as const,
    };
  }, [imageMode, customImageDataUrl, verifiedPlayer]);

  useEffect(() => {
    setImageFallbackIdx(0);
  }, [activeImageData.primary]);

  const previewImageUrls = useMemo(() => {
    if (!activeImageData.primary) return [] as string[];
    return [activeImageData.primary, ...activeImageData.fallbacks];
  }, [activeImageData]);
  const activePreviewUrl = previewImageUrls[imageFallbackIdx] || null;

  const handleDownloadTicket = async () => {
    setDownloadError(null);
    if (!verifiedPlayer || verifyStatus !== 'valid') {
      setDownloadError('Confirme um Nick válido do Minecraft antes de emitir o bilhete.');
      return;
    }

    setIsDownloading(true);
    setIsPrinting(true);
    setPrintOffsetPct(100);
    playPrinterFeed(6);
    const feedSteps = [78, 56, 36, 18, 6, 0];
    feedSteps.forEach((pct, i) => {
      scheduleTimer(() => setPrintOffsetPct(pct), (i + 1) * 145);
    });
    try {
      const [pngUrl] = await Promise.all([
        generateGoldenTicketPng({
          passengerName: verifiedPlayer.username,
          ticketId,
          carriage: seatInfo.carriage,
          seat: seatInfo.seat,
          imageUrl: activeImageData.primary,
          fallbackImageUrls: activeImageData.fallbacks,
          imageFit: activeImageData.fit,
          issuedDate,
        }),
        new Promise((resolve) => scheduleTimer(() => resolve(undefined), 980)),
      ]);

      const link = document.createElement('a');
      link.download = `PSI-EDEN-${verifiedPlayer.username}-${ticketId}.png`;
      link.href = pngUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Persist emitted ticket record for the admin panel (non-blocking)
      try {
        localStorage.setItem('psi_last_ticket_id', ticketId);
      } catch {
        // ignore storage errors
      }
      setDoc(doc(db, 'tickets', ticketId), {
        ticketId,
        minecraftNick: verifiedPlayer.username,
        uuid: String(verifiedPlayer.uuid || '').slice(0, 40),
        carriage: seatInfo.carriage,
        seat: seatInfo.seat,
        destination: 'ÉDEN',
        imageMode,
        issuedDate,
        createdAt: serverTimestamp(),
      }).catch((saveErr) => {
        console.warn('Falha ao registrar bilhete no painel:', saveErr);
      });

      // Play heavy brass punch + glitch whisper and flash 3301
      playTicketStamp();
      setShow3301Flash(true);
      scheduleTimer(() => setShow3301Flash(false), 620);
    } catch (err: any) {
      setDownloadError(err?.message || 'Erro ao gerar o bilhete dourado.');
    } finally {
      setIsDownloading(false);
      setIsPrinting(false);
      setPrintOffsetPct(0);
    }
  };

  const tensionLevel = Math.min(tridentClicks, TRIDENT_UNLOCK_CLICKS);

  return (
    <div
      onPointerDown={() => unlockAudioEngine()}
      onKeyDown={() => unlockAudioEngine()}
      className={`fixed inset-0 h-[100dvh] w-full overflow-hidden facade-reset-shadow bg-[#060504] text-amber-200 font-mono select-none p-1 sm:p-3 md:p-5 flex items-center justify-center ${
        mode === 'reissue' ? 'z-[150]' : ''
      } ${
        isBreaching ? 'psi-breach-shake' : ''
      } ${microGlitch ? 'psi-glitch-active' : ''}`}
    >
      {/* Heavy 1977 Steel & Bakelite Station Monitor Housing */}
      <div className="w-full h-full max-w-[1380px] crt-monitor-housing-amber border-2 md:border-[12px] border-[#2c241b] rounded-sm md:rounded-[24px] flex flex-col overflow-hidden relative">
        {/* Recessed Amber Phosphor CRT Tube */}
        <div className="flex-1 min-h-0 relative overflow-hidden crt-monitor-frame-amber rounded-[2px] md:rounded-[16px] md:m-2 flex flex-col">
          {/* Authentic CRT Raster Mask, Subtle Micro-Grain, Curved Sheen & Vignette */}
          <div className="absolute inset-0 pointer-events-none z-40 opacity-[0.34] crt-overlay rounded-[2px] md:rounded-[16px]" />
          <div className="absolute inset-0 pointer-events-none z-30 opacity-[0.028] crt-noise-texture rounded-[2px] md:rounded-[16px]" />
          <div className="absolute inset-0 pointer-events-none z-40 crt-glass-reflection-amber rounded-[2px] md:rounded-[16px]" />
          <div className="absolute inset-0 pointer-events-none z-40 crt-edge-vignette-amber rounded-[2px] md:rounded-[16px]" />
          <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden rounded-[2px] md:rounded-[16px]">
            <div className="absolute top-0 left-0 w-full h-[2px] bg-amber-300/[0.08] animate-scanline" />
          </div>

          {/* Escalating interference lines during clicks 3..6 */}
          {tensionLevel >= 3 && microGlitch && (
            <div
              className="absolute inset-0 pointer-events-none z-40 rounded-[2px] md:rounded-[16px]"
              style={{
                background:
                  tensionLevel >= 5
                    ? 'repeating-linear-gradient(0deg, rgba(0,255,110,0.09) 0px, transparent 2px, rgba(255,30,60,0.12) 4px, transparent 7px)'
                    : 'repeating-linear-gradient(0deg, rgba(255,225,160,0.06) 0px, transparent 3px)',
              }}
            />
          )}

          {/* Inverted Top System Status Bar (Authentic 1977 Terminal Strip) */}
          <div className="shrink-0 relative z-30 bg-gradient-to-r from-[#b88427] via-[#d39e38] to-[#b88427] text-[#140d02] px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2 text-[9px] sm:text-[10px] font-black uppercase tracking-[0.18em] border-b border-[#5b3d0c]">
            <div className="flex items-center gap-2 min-w-0">
              {mode === 'reissue' && onClose && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    onClose();
                  }}
                  aria-label="Voltar ao Terminal"
                  className="flex items-center gap-1 px-2 py-0.5 bg-[#140d02] text-amber-300 hover:bg-[#2a1d06] transition-colors cursor-pointer shrink-0 text-[9px] border border-amber-700/50"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span className="hidden xs:inline">VOLTAR</span>
                </button>
              )}
              <span className="truncate flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#140d02] inline-block shrink-0" />
                PSI // BILHETERIA CENTRAL — TERM. 04
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0 font-bold">
              <span className="hidden md:inline opacity-80">{issuedDate}</span>
              <span className="hidden md:inline opacity-45">|</span>
              <span className="tabular-nums bg-[#140d02]/15 px-1.5 py-0.5">{stationClock}</span>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Ativar efeitos' : 'Silenciar efeitos'}
                title={isMuted ? 'Ativar efeitos sonoros' : 'Silenciar efeitos sonoros (som ambiente permanece ativo)'}
                className="flex items-center gap-1 px-1.5 py-0.5 bg-[#140d02] text-amber-300 hover:bg-[#2a1d06] transition-colors cursor-pointer text-[8px] sm:text-[9px] border border-amber-700/50"
              >
                {isMuted ? <VolumeX className="w-3 h-3 opacity-70" /> : <Volume2 className="w-3 h-3" />}
                <span className="hidden sm:inline">{isMuted ? 'FX:OFF' : 'FX:ON'}</span>
              </button>
            </div>
          </div>

          {/* Main Workstation Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden facade-scrollbar relative z-10 px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
            <div className="max-w-6xl mx-auto flex flex-col gap-5 sm:gap-6 min-h-full">
              {/* Double-Rule 1977 Railway Ledger Banner */}
              <header className="relative border-y-2 border-double border-amber-500/70 bg-[#0b0803]/70 py-3.5 sm:py-4 px-3 sm:px-5 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 shadow-[inset_0_0_24px_rgba(217,164,59,0.06)]">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  {/* Clickable Trident Seal — secret 7-click access */}
                  <button
                    type="button"
                    onClick={handleTridentClick}
                    className={`p-2.5 border border-amber-600/70 bg-[#080602] cursor-pointer psi-glitch-hover shrink-0 transition-all focus:outline-none shadow-[inset_0_0_12px_rgba(0,0,0,0.85)] ${
                      tensionLevel >= 4
                        ? 'border-red-500/80 shadow-[0_0_14px_rgba(255,60,80,0.3)]'
                        : 'hover:border-amber-300'
                    }`}
                    aria-label="PSI"
                  >
                    <PsiTridentIcon
                      className={`w-10 h-10 sm:w-12 sm:h-12 transition-colors duration-200 ${
                        tensionLevel >= 5
                          ? 'text-green-400'
                          : tensionLevel >= 3
                          ? 'text-amber-100'
                          : 'text-[#e6b34c]'
                      }`}
                    />
                  </button>

                  <div className="min-w-0 text-center sm:text-left space-y-1">
                    <div className="flex flex-wrap items-baseline justify-center sm:justify-start gap-2.5">
                      <h1
                        className="psi-glitch-hover text-2xl sm:text-4xl font-black tracking-[0.28em] text-[#f2cb72] uppercase leading-none"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        PSI
                      </h1>
                      <span className="text-[10px] sm:text-xs font-bold tracking-[0.24em] text-amber-300/90 uppercase border-l border-amber-700/60 pl-2.5 hidden xs:inline">
                        COMPANHIA FERROVIÁRIA
                      </span>
                    </div>
                    <p className="text-[9px] sm:text-[10px] text-amber-400/75 tracking-[0.16em] uppercase">
                      ESTAÇÃO ZERO &nbsp;»&nbsp; DESTINO: <span className="text-amber-100 font-bold psi-glitch-hover cursor-default">ÉDEN</span> &nbsp;»&nbsp; LINHA 00
                    </p>
                  </div>
                </div>

                {/* Small Railway Dispatch Readout */}
                <div className="shrink-0 border border-amber-600/70 bg-[#070502] px-3.5 py-2 text-[9px] sm:text-[10px] tracking-[0.18em] uppercase text-amber-300/85 flex sm:flex-col items-center sm:items-end gap-3 sm:gap-0.5 shadow-[inset_0_0_10px_rgba(0,0,0,0.8)]">
                  <span className="text-amber-500/85 text-[8px]">PRÓXIMA PARTIDA</span>
                  <span className="font-black text-amber-100 text-base sm:text-lg tracking-[0.22em] tabular-nums leading-none">
                    03:01
                  </span>
                </div>
              </header>

              {/* Two-Column Station Terminal Console */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start flex-1">
                {/* LEFT: Raw 1977 Text-Mode Input Console */}
                <section className="lg:col-span-5 border border-amber-600/70 bg-[#0a0804]/92 shadow-[0_12px_32px_rgba(0,0,0,0.65)] flex flex-col">
                  <div className="border-b border-amber-600/60 bg-amber-900/25 px-3.5 py-2 flex items-center justify-between text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200">
                    <span>C:\EMISSOR\BILHETE.COM</span>
                    <span className="text-amber-400/80">MODO: TEXTO</span>
                  </div>

                  <div className="p-4 sm:p-5 space-y-5">
                    {/* Field 01: Passenger Nick */}
                    <div className="space-y-2">
                      <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400/90">
                        01. PASSAGEIRO (REGISTRO MINECRAFT)
                      </div>
                      <div className="flex items-stretch gap-2">
                        <div className="flex-1 flex items-center border-b-2 border-amber-700/70 focus-within:border-amber-300 bg-[#050402] px-2 transition-colors min-w-0">
                          <span className="text-amber-500 text-xs mr-2 select-none">&gt;</span>
                          <input
                            id="mc-nick-input"
                            type="text"
                            maxLength={16}
                            value={nickInput}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              const prevLen = nickInput.length;
                              if (nextVal.length < prevLen) {
                                playKeyTick('backspace');
                              } else if (nextVal.endsWith(' ')) {
                                playKeyTick('space');
                              } else if (nextVal.length > prevLen) {
                                playKeyTick('normal');
                              }
                              setNickInput(nextVal);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                playKeyTick('enter');
                                runNickVerification(nickInput);
                              }
                            }}
                            placeholder="INFORME O NOME..."
                            className="flex-1 bg-transparent py-2.5 text-xs sm:text-sm font-mono text-amber-100 placeholder:text-amber-700/45 outline-none select-text uppercase tracking-wider min-w-0"
                            autoComplete="off"
                            spellCheck={false}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            playClick();
                            runNickVerification(nickInput);
                          }}
                          disabled={verifyStatus === 'checking' || !nickInput.trim()}
                          className="px-2.5 sm:px-3 border border-amber-600/75 bg-amber-950/35 text-amber-200 text-[9px] sm:text-[10px] font-bold uppercase tracking-widest hover:bg-amber-400 hover:text-[#140d02] disabled:opacity-35 transition-colors shrink-0 cursor-pointer"
                        >
                          {verifyStatus === 'checking' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            '[VERIFICAR]'
                          )}
                        </button>
                      </div>

                      {verifyMessage && (
                        <div
                          className={`text-[9px] sm:text-[10px] tracking-wider leading-relaxed border-l-2 pl-2.5 py-1 ${
                            verifyStatus === 'valid'
                              ? 'border-emerald-500 text-emerald-300/90 bg-emerald-950/15'
                              : verifyStatus === 'checking'
                              ? 'border-amber-500 text-amber-300/85 bg-amber-950/15'
                              : 'border-red-500 text-red-300/90 bg-red-950/15'
                          }`}
                        >
                          {verifyStatus === 'valid' ? 'OK :: ' : verifyStatus === 'checking' ? '... ' : '!! '}
                          {verifyMessage}
                        </div>
                      )}
                    </div>

                    <div className="border-t border-dashed border-amber-800/60" />

                    {/* Field 02: Portrait Type (classic DOS radio syntax) */}
                    <div className="space-y-2.5">
                      <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400/90">
                        02. RETRATO IMPRESSO
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            ['head', 'ROSTO'],
                            ['body', 'CORPO'],
                            ['custom', 'ARQUIVO'],
                          ] as Array<[ImageMode, string]>
                        ).map(([m, label]) => {
                          const active = imageMode === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                playClick();
                                if (m === 'custom' && !customImageDataUrl) {
                                  customImageInputRef.current?.click();
                                } else {
                                  setImageMode(m);
                                }
                              }}
                              className={`flex-1 min-w-[90px] py-2 px-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-[#c99634] text-[#140d02] border-[#f1cf77]'
                                  : 'bg-[#050402] text-amber-400/70 border-amber-800/65 hover:border-amber-500 hover:text-amber-200'
                              }`}
                            >
                              {active ? `(•) ${label}` : `( ) ${label}`}
                            </button>
                          );
                        })}
                      </div>

                      <input
                        ref={customImageInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleCustomImageUpload}
                      />

                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          customImageInputRef.current?.click();
                        }}
                        className="w-full py-1.5 px-2.5 border border-dashed border-amber-800/70 text-[9px] uppercase tracking-[0.16em] text-amber-400/75 hover:border-amber-400 hover:text-amber-100 transition-colors text-left truncate cursor-pointer"
                      >
                        &gt; {customImageName ? `ARQUIVO: ${customImageName}` : 'ANEXAR IMAGEM EXTERNA...'}
                      </button>
                    </div>

                    <div className="border-t border-dashed border-amber-800/60" />

                    {/* Field 03: Manifest Ledger */}
                    <div className="space-y-1.5 text-[10px] sm:text-[11px] font-mono">
                      <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-amber-400/90 mb-2">
                        03. DADOS DE EMBARQUE
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-amber-500/75 shrink-0">SÉRIE</span>
                        <span className="flex-1 border-b border-dotted border-amber-900/70" />
                        <span className="font-bold text-amber-200 tracking-wider">{ticketId}</span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-amber-500/75 shrink-0">VAGÃO / POLTRONA</span>
                        <span className="flex-1 border-b border-dotted border-amber-900/70" />
                        <span className="font-bold text-amber-200 tracking-wider">
                          {seatInfo.carriage} • {seatInfo.seat}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-amber-500/75 shrink-0">DATA / HORA</span>
                        <span className="flex-1 border-b border-dotted border-amber-900/70" />
                        <span className="font-bold text-amber-200">{issuedDate} — 03:01</span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-amber-500/75 shrink-0">RETORNO</span>
                        <span className="flex-1 border-b border-dotted border-amber-900/70" />
                        <span className="text-amber-400/80">NÃO PREVISTO</span>
                      </div>
                    </div>

                    {downloadError && (
                      <div className="text-[10px] px-2.5 py-1.5 border-l-2 border-red-500 bg-red-950/25 text-red-300">
                        ERRO: {downloadError}
                      </div>
                    )}

                    {/* Primary & Secondary Console Keys */}
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadTicket}
                        disabled={isDownloading || verifyStatus !== 'valid'}
                        className="w-full py-3 bg-[#d9a43b] text-[#140d02] border-2 border-[#f4d77e] font-black text-[11px] sm:text-xs uppercase tracking-[0.22em] hover:bg-[#ecc262] active:translate-y-px disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                      >
                        {isDownloading ? '[ IMPRIMINDO BILHETE... ]' : '[ EMITIR BILHETE DOURADO ]'}
                      </button>

                      <button
                        type="button"
                        onClick={handleRerollTicket}
                        className="w-full py-2 border border-amber-800/70 bg-[#050402] text-amber-400/85 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.18em] hover:border-amber-400 hover:text-amber-100 transition-colors cursor-pointer"
                      >
                        [ SORTEAR OUTRA SÉRIE E POLTRONA ]
                      </button>
                    </div>
                  </div>
                </section>

                {/* RIGHT: Continuous Tractor-Feed Printer Bay Showing the Stamped Golden Ticket */}
                <section className="lg:col-span-7 border border-amber-600/70 bg-[#090704]/92 shadow-[0_12px_32px_rgba(0,0,0,0.65)] flex flex-col">
                  <div className="border-b border-amber-600/60 bg-amber-900/25 px-3.5 py-2 flex items-center justify-between text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200">
                    <span>IMPRESSORA MATRICIAL // FOLHA CONTÍNUA</span>
                    <span
                      className={`text-[9px] flex items-center gap-1.5 ${
                        verifyStatus === 'valid' ? 'text-emerald-300' : 'text-amber-400/80'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          verifyStatus === 'valid' ? 'bg-emerald-400' : 'bg-amber-600'
                        }`}
                      />
                      {verifyStatus === 'valid' ? 'PRONTO' : 'EM ESPERA'}
                    </span>
                  </div>

                  {/* Tractor-feed perforated side tracks */}
                  <div className="relative p-4 sm:p-6 flex flex-col gap-4 bg-[radial-gradient(circle_at_50%_35%,rgba(217,164,59,0.05),transparent_70%)]">
                    <div
                      className="hidden sm:flex flex-col justify-between py-2 absolute left-1.5 inset-y-0 pointer-events-none opacity-45"
                      aria-hidden="true"
                    >
                      {Array.from({ length: 12 }).map((_, i) => (
                        <span key={i} className="w-1.5 h-1.5 rounded-full border border-amber-700/75 bg-[#040302]" />
                      ))}
                    </div>
                    <div
                      className="hidden sm:flex flex-col justify-between py-2 absolute right-1.5 inset-y-0 pointer-events-none opacity-45"
                      aria-hidden="true"
                    >
                      {Array.from({ length: 12 }).map((_, i) => (
                        <span key={i} className="w-1.5 h-1.5 rounded-full border border-amber-700/75 bg-[#040302]" />
                      ))}
                    </div>

                    <div className="sm:px-3 relative overflow-hidden">
                      {isPrinting && (
                        <div className="mb-1.5 flex items-center justify-between text-[8px] font-bold uppercase tracking-[0.2em] text-amber-300 animate-pulse">
                          <span>▲ ALIMENTANDO PAPEL CONTÍNUO...</span>
                          <span>{100 - printOffsetPct}%</span>
                        </div>
                      )}
                      <div
                        className="relative drop-shadow-[0_14px_30px_rgba(0,0,0,0.92)] transition-all duration-100 ease-linear"
                        style={
                          isPrinting
                            ? {
                                clipPath: `inset(0 0 ${printOffsetPct}% 0)`,
                                transform: `translateY(-${Math.round(printOffsetPct * 0.14)}%)`,
                              }
                            : undefined
                        }
                      >
                        {/* Sharp-Cornered 1977 Golden Railway Cardstock Ticket */}
                      <div className="ticket-gold-surface relative rounded-[3px] text-[#1b1205] overflow-hidden border-2 border-[#3b2507] shadow-[inset_0_0_0_1px_rgba(255,244,200,0.45),0_18px_38px_rgba(0,0,0,0.75)]">
                        {/* Subtle top & bottom brass sheen edge */}
                        <div className="absolute inset-x-0 top-0 h-px bg-[#fff4cf]/65 pointer-events-none z-20" />
                        <div className="absolute inset-x-0 bottom-0 h-px bg-[#3b2507]/70 pointer-events-none z-20" />
                        {/* Semicircular side punch notches */}
                        <div className="hidden sm:block absolute -left-3.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#090704] border-r-2 border-[#3b2507] shadow-[inset_-2px_0_4px_rgba(0,0,0,0.8)] z-20" />
                        <div className="hidden sm:block absolute -right-3.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#090704] border-l-2 border-[#3b2507] shadow-[inset_2px_0_4px_rgba(0,0,0,0.8)] z-20" />

                        <div className="flex flex-col sm:flex-row">
                          {/* Main Ticket Body */}
                          <div className="flex-1 p-3 sm:p-4 relative">
                            <div className="pointer-events-none absolute right-5 bottom-5 opacity-[0.07]">
                              <PsiTridentIcon className="w-40 h-40 text-[#160e03]" />
                            </div>

                            <div className="border-2 border-[#261805] p-0.5 relative z-10">
                              <div className="bg-[#181004] text-[#f4d77e] px-3 py-2 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5">
                                  <button
                                    type="button"
                                    onClick={handleTridentClick}
                                    className="psi-glitch-hover cursor-pointer focus:outline-none"
                                    aria-label="Símbolo PSI"
                                  >
                                    <PsiTridentIcon className="w-6 h-6 sm:w-7 sm:h-7 text-[#f4d77e]" />
                                  </button>
                                  <div className="leading-none">
                                    <div
                                      className="psi-glitch-hover text-lg sm:text-xl font-black tracking-[0.24em] cursor-default inline-block"
                                      style={{ fontFamily: 'var(--font-display)' }}
                                    >
                                      PSI
                                    </div>
                                    <div className="text-[7px] font-mono tracking-[0.22em] text-[#f4d77e]/65 uppercase mt-0.5">
                                      Expresso Noturno
                                    </div>
                                  </div>
                                </div>
                                <div className="text-right font-mono">
                                  <div className="text-[7px] tracking-widest text-[#f4d77e]/55 uppercase">SÉRIE</div>
                                  <div className="text-[10px] sm:text-xs font-bold tracking-wider">{ticketId}</div>
                                </div>
                              </div>

                              <div className="p-3 sm:p-4 flex flex-col xs:flex-row gap-4 items-center xs:items-stretch">
                                <div className="flex flex-col items-center shrink-0">
                                  <div className="w-24 h-28 sm:w-28 sm:h-36 bg-[#140d04] border-2 border-[#261805] overflow-hidden flex items-center justify-center relative shadow-[inset_0_0_12px_rgba(0,0,0,0.85)]">
                                    {activePreviewUrl ? (
                                      <img
                                        src={activePreviewUrl}
                                        alt={verifiedPlayer?.username || 'Retrato'}
                                        onError={() => {
                                          setImageFallbackIdx((prev) => prev + 1);
                                        }}
                                        className={`w-full h-full ${
                                          activeImageData.fit === 'contain' ? 'object-contain p-1' : 'object-cover'
                                        }`}
                                        style={{ imageRendering: imageMode === 'custom' ? 'auto' : 'pixelated' }}
                                      />
                                    ) : (
                                      <PsiTridentIcon className="w-10 h-10 text-[#e8c663]/35" />
                                    )}
                                    <div
                                      className="absolute inset-0 pointer-events-none"
                                      style={{
                                        background:
                                          'radial-gradient(circle at center, transparent 52%, rgba(16,10,3,0.45) 100%)',
                                      }}
                                    />
                                  </div>
                                  <div className="mt-1.5 flex items-center gap-1 text-[7px] font-mono font-bold uppercase tracking-widest text-[#261805]/85">
                                    {verifyStatus === 'valid' && <ShieldCheck className="w-2.5 h-2.5" />}
                                    <span>{verifyStatus === 'valid' ? 'CARIMBADO' : 'EM ABERTO'}</span>
                                  </div>
                                </div>

                                <div className="flex-1 min-w-0 flex flex-col justify-between text-center xs:text-left">
                                  <div>
                                    <div className="text-[7px] sm:text-[8px] font-mono font-bold uppercase tracking-[0.22em] text-[#261805]/70">
                                      Estação Zero → Destino Final
                                    </div>
                                    <div
                                      className="psi-glitch-hover inline-block text-3xl sm:text-5xl font-black tracking-[0.08em] text-[#140c02] leading-tight mt-0.5 cursor-default"
                                      style={{ fontFamily: 'var(--font-display)' }}
                                    >
                                      ÉDEN
                                    </div>
                                    <div className="h-px bg-[#261805]/35 my-2" />
                                    <div className="text-[7px] sm:text-[8px] font-mono font-bold uppercase tracking-[0.2em] text-[#261805]/65">
                                      Passageiro
                                    </div>
                                    <div className="text-base sm:text-xl font-mono font-black tracking-wide text-[#140c02] truncate">
                                      {verifiedPlayer?.username || nickInput.trim().toUpperCase() || 'SEM REGISTRO'}
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-3 gap-2 pt-2.5 mt-2 border-t border-[#261805]/30 font-mono">
                                    <div>
                                      <div className="text-[7px] uppercase tracking-widest text-[#261805]/65">Vagão</div>
                                      <div className="text-sm sm:text-base font-black">{seatInfo.carriage}</div>
                                    </div>
                                    <div>
                                      <div className="text-[7px] uppercase tracking-widest text-[#261805]/65">Assento</div>
                                      <div className="text-sm sm:text-base font-black">{seatInfo.seat}</div>
                                    </div>
                                    <div>
                                      <div className="text-[7px] uppercase tracking-widest text-[#261805]/65">Saída</div>
                                      <div className="text-sm sm:text-base font-black">03:01</div>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="px-3 py-1.5 border-t border-[#261805]/30 flex items-center justify-between gap-2 text-[7px] sm:text-[8px] font-mono font-bold uppercase tracking-widest text-[#261805]/75">
                                <span>Emissão: {issuedDate}</span>
                                <span>Só de ida</span>
                              </div>
                            </div>
                          </div>

                          {/* Perforated Tear-Off Stub */}
                          <div className="border-t-2 sm:border-t-0 sm:border-l-2 border-dashed border-[#241704]/75 sm:w-40 p-3 sm:p-4 flex flex-row sm:flex-col items-center justify-between text-center gap-2 relative">
                            <div className="flex flex-col items-center gap-1">
                              <PsiTridentIcon className="w-6 h-6 text-[#1a1103] psi-glitch-hover" />
                              <div
                                className="psi-glitch-hover text-xs font-black tracking-[0.22em]"
                                style={{ fontFamily: 'var(--font-display)' }}
                              >
                                PSI
                              </div>
                            </div>

                            <div className="space-y-0.5">
                              <div className="text-[7px] font-mono uppercase tracking-widest text-[#261805]/65">
                                Destino
                              </div>
                              <div
                                className="psi-glitch-hover text-lg font-black tracking-wider inline-block"
                                style={{ fontFamily: 'var(--font-display)' }}
                              >
                                ÉDEN
                              </div>
                            </div>

                            <div className="font-mono space-y-0.5">
                              <div className="text-[10px] font-black">
                                {seatInfo.carriage} • {seatInfo.seat}
                              </div>
                              <div className="text-[7px] opacity-75">{ticketId}</div>
                            </div>

                            <div className="hidden sm:flex items-end justify-center gap-[2px] h-10 w-full px-1" aria-hidden="true">
                              {Array.from({ length: 22 }, (_, idx) => {
                                const code = ticketId.charCodeAt(idx % ticketId.length) + idx * 7;
                                return (
                                  <span
                                    key={idx}
                                    className="bg-[#140c02]"
                                    style={{
                                      width: `${(code % 3) + 1}px`,
                                      height: `${72 + (code % 28)}%`,
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                      </div>
                    </div>

                    {/* Station Departure Board Strip */}
                    <div className="sm:mx-3 border border-amber-800/60 bg-[#050402] px-3 py-2 text-[9px] sm:text-[10px] uppercase tracking-[0.16em]">
                      <div className="grid grid-cols-4 gap-2 text-amber-600/80 text-[8px] border-b border-amber-900/50 pb-1 mb-1">
                        <span>HORA</span>
                        <span>LINHA</span>
                        <span>DESTINO</span>
                        <span className="text-right">STATUS</span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-amber-200/90 font-bold tabular-nums">
                        <span>03:01</span>
                        <span>00</span>
                        <span>ÉDEN</span>
                        <span className="text-right text-amber-400">EMBARQUE</span>
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              <footer className="mt-auto pt-3 border-t border-amber-800/45 flex flex-wrap items-center justify-between gap-2 text-[9px] uppercase tracking-[0.22em] text-amber-500/55">
                <span className="psi-glitch-hover cursor-default">PSI // REGISTRO 1977 — FORM. B-04</span>
                <span className="flex items-center gap-1.5">
                  <span>ESTAÇÃO ZERO • 03:01</span>
                  <span className="inline-block w-1.5 h-3 bg-amber-400/75 retro-block-cursor" aria-hidden="true" />
                </span>
              </footer>
            </div>
          </div>

          {/* Fast 3301 interference flash on ticket stamp */}
          {show3301Flash && (
            <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/85 pointer-events-none rounded-[2px] md:rounded-[12px]">
              <div
                className="absolute inset-0 opacity-40"
                style={{
                  background:
                    'repeating-linear-gradient(0deg, rgba(255,255,255,0.07) 0px, transparent 2px, rgba(0,255,140,0.08) 4px, transparent 8px)',
                }}
              />
              <div className="psi-3301-flash font-mono text-7xl sm:text-9xl font-black tracking-[0.22em] text-amber-100">
                3301
              </div>
            </div>
          )}

          {/* Full-screen breach sequence when trident seal is pressed repeatedly */}
          {isBreaching && (
            <div className="absolute inset-0 z-[120] bg-black/92 flex flex-col items-center justify-center p-6 pointer-events-auto rounded-[2px] md:rounded-[12px]">
              <div
                className="absolute inset-0 opacity-50 pointer-events-none"
                style={{
                  background:
                    'repeating-linear-gradient(0deg, rgba(34,197,94,0.16) 0px, transparent 3px, rgba(255,24,68,0.14) 5px, transparent 9px)',
                }}
              />
              <div className="relative z-10 flex flex-col items-center gap-6 text-center">
                <PsiTridentIcon className="w-24 h-24 sm:w-32 sm:h-32 text-green-400 psi-glitch-active" />
                <div
                  className="psi-breach-text text-3xl sm:text-6xl font-black tracking-[0.22em] text-white uppercase"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {breachPhrase}
                </div>
                <div className="text-[10px] sm:text-xs font-mono tracking-[0.35em] text-green-400/80 uppercase animate-pulse">
                  REDIRECIONANDO CONEXÃO...
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Physical Monitor Bottom Chin with LEDs */}
        <div className="shrink-0 bg-[#171410] px-3 sm:px-5 py-1 md:py-1.5 flex items-center justify-between border-t border-[#2b241b] text-[8px] sm:text-[9px] text-[#8a7c66] uppercase tracking-[0.22em] select-none">
          <span className="font-bold text-[#a6957b]">PSI // BILHETERIA MK-II</span>
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="hidden xs:inline text-[#6e6250]">P3-AMBER</span>
            <span className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full transition-colors ${
                  isDownloading || verifyStatus === 'checking'
                    ? 'bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.85)]'
                    : 'bg-amber-900/75 retro-hdd-blink'
                }`}
              />
              DISCO
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500/90 shadow-[0_0_6px_rgba(245,158,11,0.65)]" />
              LIG
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
