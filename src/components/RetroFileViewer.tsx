import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FileText,
  GripHorizontal,
  Image as ImageIcon,
  Loader2,
  LockOpen,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useDraggableOffset } from '../hooks/useDraggableOffset';
import { hasRedactedSegments, RedactedText } from './RedactedText';
import {
  formatFileSize,
  resolveAudioSourceUrl,
  type AudioAssetRef,
} from '../utils/audioAssetStore';
import { playCustomRadioAudio } from '../utils/soundEngine';

export type FileStamp = 'none' | 'confidencial' | 'sigiloso' | 'restrito' | 'arquivado';

export const FILE_STAMP_OPTIONS: Array<{ value: FileStamp; label: string }> = [
  { value: 'none', label: 'Sem selo' },
  { value: 'confidencial', label: 'CONFIDENCIAL' },
  { value: 'sigiloso', label: 'SIGILOSO' },
  { value: 'restrito', label: 'RESTRITO' },
  { value: 'arquivado', label: 'ARQUIVADO' },
];

const STAMP_STYLES: Record<Exclude<FileStamp, 'none'>, { label: string; className: string }> = {
  confidencial: {
    label: 'CONFIDENCIAL',
    className: 'border-amber-500/70 text-amber-300/90 bg-amber-950/20',
  },
  sigiloso: {
    label: 'SIGILOSO',
    className: 'border-red-500/70 text-red-300/90 bg-red-950/25',
  },
  restrito: {
    label: 'RESTRITO',
    className: 'border-orange-500/65 text-orange-300/90 bg-orange-950/20',
  },
  arquivado: {
    label: 'ARQUIVADO',
    className: 'border-green-600/65 text-green-300/80 bg-green-950/25',
  },
};

export interface RetroFileViewerItem {
  id: string;
  name: string;
  content?: string;
  parentPath: string;
  isEnigma?: boolean;
  enigmaStage?: number;
  wasUnlocked?: boolean;
  stamp?: FileStamp | null;
  audio?: AudioAssetRef | null;
}

interface RetroFileViewerProps {
  file: RetroFileViewerItem | null;
  onClose: () => void;
  onSolveEnigma?: (fileName: string) => void;
}

const formatBytes = (content?: string): string => {
  if (!content) return '0 B';
  const bytes = new Blob([content]).size;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getFileTag = (item: RetroFileViewerItem): string => {
  if (item.content?.startsWith('[IMAGE_DATA]')) return 'IMG';
  if (item.isEnigma) return 'ENIGMA';
  const ext = item.name.includes('.') ? item.name.split('.').pop()?.toUpperCase() : '';
  return ext ? ext.slice(0, 6) : 'TXT';
};

export const RetroFileViewer: React.FC<RetroFileViewerProps> = ({
  file,
  onClose,
  onSolveEnigma,
}) => {
  const [copied, setCopied] = useState(false);
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [revealAllRedacted, setRevealAllRedacted] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [playingAttached, setPlayingAttached] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioPlayTokenRef = useRef(0);
  const stopAttachedRef = useRef<(() => void) | null>(null);
  const { elementRef, offset, isDragging, hasMoved, resetPosition, dragHandleProps } =
    useDraggableOffset<HTMLDivElement>(8);

  const stopAttachedPlayback = () => {
    audioPlayTokenRef.current += 1;
    if (stopAttachedRef.current) {
      const stopFn = stopAttachedRef.current;
      stopAttachedRef.current = null;
      stopFn();
    }
    setLoadingAudio(false);
    setPlayingAttached(false);
  };

  useEffect(() => {
    setCopied(false);
    setRevealAllRedacted(false);
    setAudioError(null);
    resetPosition();
    stopAttachedPlayback();
    return () => {
      stopAttachedPlayback();
    };
  }, [file?.id, resetPosition]);

  useEffect(() => {
    if (!file) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopAttachedPlayback();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, onClose]);

  const handleClose = () => {
    stopAttachedPlayback();
    onClose();
  };

  const handleToggleAttachedAudio = async () => {
    if (!file?.audio) return;
    if (playingAttached || loadingAudio) {
      stopAttachedPlayback();
      return;
    }

    const token = ++audioPlayTokenRef.current;
    setAudioError(null);
    setLoadingAudio(true);

    try {
      const url = await resolveAudioSourceUrl(file.audio);
      if (audioPlayTokenRef.current !== token) return;
      if (!url) {
        setLoadingAudio(false);
        setAudioError('Falha ao localizar a fita anexa.');
        return;
      }

      setLoadingAudio(false);
      setPlayingAttached(true);
      stopAttachedRef.current = playCustomRadioAudio(url, {
        onEnded: () => {
          if (audioPlayTokenRef.current === token) {
            stopAttachedRef.current = null;
            setPlayingAttached(false);
          }
        },
        onError: () => {
          if (audioPlayTokenRef.current === token) {
            stopAttachedRef.current = null;
            setPlayingAttached(false);
            setAudioError('Erro ao reproduzir gravação.');
          }
        },
      });
    } catch {
      if (audioPlayTokenRef.current !== token) return;
      setLoadingAudio(false);
      setPlayingAttached(false);
      setAudioError('Erro ao carregar gravação.');
    }
  };

  const isImage = Boolean(file?.content?.startsWith('[IMAGE_DATA]'));
  const hasRedactions = useMemo(
    () => (!isImage && file?.content ? hasRedactedSegments(file.content) : false),
    [file?.content, isImage]
  );
  const textLines = useMemo(() => {
    if (!file || isImage) return [];
    const raw = file.content || '';
    return raw.length === 0 ? ['(Arquivo vazio)'] : raw.split('\n');
  }, [file, isImage]);

  const stampConfig =
    file?.stamp && file.stamp !== 'none' ? STAMP_STYLES[file.stamp] ?? null : null;

  const handleCopy = async () => {
    if (!file || isImage || !file.content) return;
    try {
      await navigator.clipboard.writeText(file.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <AnimatePresence>
      {file && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-[90] flex items-center justify-center p-2 sm:p-5 bg-black/85 backdrop-blur-[2px]"
          onClick={handleClose}
        >
          <motion.div
            ref={elementRef}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            style={{
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Leitor de arquivo: ${file.name}`}
            className={`w-full max-w-3xl max-h-[88dvh] flex flex-col bg-[#030804] border-2 border-green-500/80 shadow-[0_24px_60px_rgba(0,0,0,0.92)] font-mono text-green-400 overflow-hidden ${
              isDragging ? 'select-none ring-1 ring-green-300/60' : ''
            }`}
          >
            {/* MS-DOS EDIT.COM style draggable top bar */}
            <div
              {...dragHandleProps}
              title="Arraste para mover o visor"
              className="shrink-0 bg-green-900 text-black px-3 py-1.5 flex items-center justify-between gap-2 select-none cursor-grab active:cursor-grabbing touch-none"
            >
              <div className="flex items-center gap-2 min-w-0">
                <GripHorizontal className="w-3.5 h-3.5 shrink-0 opacity-75" />
                {isImage ? (
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest truncate">
                  VISOR.EXE — {file.name}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {hasMoved && (
                  <button
                    type="button"
                    onClick={resetPosition}
                    title="Centralizar visor"
                    aria-label="Centralizar visor"
                    className="p-1 bg-black text-green-300 hover:bg-green-300 hover:text-black transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  className="shrink-0 px-2 py-0.5 bg-black text-green-400 hover:bg-green-300 hover:text-black text-[9px] font-black tracking-widest uppercase transition-colors flex items-center gap-1 cursor-pointer"
                  aria-label="Fechar leitor"
                >
                  <X className="w-3 h-3" />
                  <span className="hidden xs:inline">ESC</span>
                </button>
              </div>
            </div>

            {/* Metadata strip */}
            <div className="shrink-0 bg-green-950/35 border-b border-green-900/70 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[9px] sm:text-[10px] text-green-400/80 uppercase tracking-wider">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="truncate opacity-80">
                  C:{file.parentPath === '/' ? '' : file.parentPath.replace(/\//g, '\\')}\{file.name}
                </span>
                <span className="px-1.5 py-0.5 border border-green-800/80 text-[8px] font-bold">
                  {getFileTag(file)}
                </span>
                {file.wasUnlocked && (
                  <span className="px-1.5 py-0.5 border border-amber-700/80 text-amber-400 text-[8px] font-bold flex items-center gap-1">
                    <LockOpen className="w-2.5 h-2.5" /> DESBLOQUEADO
                  </span>
                )}
                {file.isEnigma && (
                  <span className="px-1.5 py-0.5 border border-cyan-700/80 text-cyan-300 text-[8px] font-bold flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5" />
                    ENIGMA{typeof file.enigmaStage === 'number' ? ` #${file.enigmaStage}` : ''}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!isImage && hasRedactions && (
                  <button
                    type="button"
                    onClick={() => setRevealAllRedacted((prev) => !prev)}
                    className="px-1.5 py-0.5 border border-amber-700/80 text-amber-300 hover:border-amber-400 text-[8px] uppercase tracking-widest flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    {revealAllRedacted ? <EyeOff className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
                    {revealAllRedacted ? 'OCULTAR' : 'REVELAR'}
                  </button>
                )}
                {!isImage && (
                  <button
                    type="button"
                    onClick={() => setShowLineNumbers((prev) => !prev)}
                    className="px-1.5 py-0.5 border border-green-900 hover:border-green-500 text-[8px] uppercase tracking-widest cursor-pointer transition-colors"
                  >
                    {showLineNumbers ? 'LINHAS: ON' : 'LINHAS: OFF'}
                  </button>
                )}
                {!isImage && file.content && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-2 py-0.5 border border-green-800 hover:border-green-400 hover:bg-green-900/40 text-[8px] uppercase tracking-widest flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    {copied ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                    {copied ? 'COPIADO' : 'COPIAR'}
                  </button>
                )}
              </div>
            </div>

            {/* Optional attached recording bar */}
            {file.audio && (
              <div className="shrink-0 bg-[#050e07] border-b border-green-900/75 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[9px] sm:text-[10px]">
                <div className="flex items-center gap-2 min-w-0">
                  <Volume2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      playingAttached ? 'text-amber-300 animate-pulse' : 'text-green-500/80'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 uppercase tracking-widest">
                      <span className="font-bold text-green-300">GRAVAÇÃO ANEXA</span>
                      <span className="text-green-500/75 truncate max-w-[200px] sm:max-w-[300px]">
                        {file.audio.fileName || 'fita_anexa.aud'}
                      </span>
                      {typeof file.audio.sizeBytes === 'number' && file.audio.sizeBytes > 0 && (
                        <span className="text-[8px] text-green-600/90">
                          [{formatFileSize(file.audio.sizeBytes)}]
                        </span>
                      )}
                    </div>
                    {audioError ? (
                      <div className="text-[9px] text-red-400/90 tracking-wide">{audioError}</div>
                    ) : (
                      <div className="text-[8px] text-green-600 uppercase tracking-widest">
                        {loadingAudio
                          ? 'CARREGANDO FITA MAGNÉTICA...'
                          : playingAttached
                          ? 'REPRODUZINDO // SINCRONIZADO COM VOLUME DO RÁDIO'
                          : 'PRONTO PARA REPRODUÇÃO'}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleAttachedAudio}
                  className={`shrink-0 px-2.5 py-1 border text-[9px] font-bold uppercase tracking-widest flex items-center gap-1.5 cursor-pointer transition-colors ${
                    playingAttached
                      ? 'border-amber-600/80 bg-amber-950/40 text-amber-300 hover:bg-amber-900/50'
                      : 'border-green-700/80 bg-green-950/35 text-green-300 hover:border-green-400 hover:bg-green-900/45'
                  }`}
                >
                  {loadingAudio ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : playingAttached ? (
                    <Square className="w-2.5 h-2.5 fill-current" />
                  ) : (
                    <Play className="w-2.5 h-2.5 fill-current" />
                  )}
                  {loadingAudio ? 'LENDO' : playingAttached ? 'PARAR' : 'REPRODUZIR'}
                </button>
              </div>
            )}

            {/* Content body */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto custom-scrollbar bg-black/90 p-3 sm:p-5">
              {stampConfig && (
                <div className="flex justify-end mb-3 select-none">
                  <div
                    className={`inline-flex items-center px-2.5 py-1 border-2 border-double -rotate-2 text-[10px] sm:text-[11px] font-black uppercase tracking-[0.22em] opacity-90 ${stampConfig.className}`}
                  >
                    {stampConfig.label}
                  </div>
                </div>
              )}
              {isImage ? (
                <div className="flex flex-col items-center justify-center gap-3 py-2">
                  <div className="border-2 border-green-800/80 p-2 bg-green-950/15 max-w-full">
                    <img
                      src={file.content!.replace('[IMAGE_DATA]', '')}
                      alt={file.name}
                      className="max-w-full max-h-[58dvh] h-auto grayscale brightness-95 contrast-125"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="text-[9px] text-green-500/60 tracking-widest uppercase">
                    IMAGEM_DECODIFICADA // {formatBytes(file.content)}
                  </div>
                </div>
              ) : (
                <div className="font-mono text-[11px] sm:text-xs leading-relaxed text-green-300 select-text">
                  {textLines.map((line, idx) => (
                    <div key={idx} className="flex items-start gap-3 hover:bg-green-950/25 px-1 rounded-[1px]">
                      {showLineNumbers && (
                        <span className="shrink-0 w-7 sm:w-9 text-right text-green-800 select-none text-[10px] leading-relaxed">
                          {String(idx + 1).padStart(3, '0')}
                        </span>
                      )}
                      <span className="whitespace-pre-wrap break-words flex-1 min-w-0">
                        {line.length === 0 ? (
                          '\u00A0'
                        ) : (
                          <RedactedText text={line} forceReveal={revealAllRedacted} />
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom DOS status bar */}
            <div className="shrink-0 bg-green-950/45 border-t border-green-900/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[9px] uppercase tracking-widest">
              <div className="flex items-center gap-3 text-green-500/70">
                {!isImage && <span>{textLines.length} LINHA(S)</span>}
                <span>{formatBytes(file.content)}</span>
                <span className="hidden sm:inline">COD: ASCII-7</span>
              </div>
              <div className="flex items-center gap-2">
                {file.isEnigma && onSolveEnigma && (
                  <button
                    type="button"
                    onClick={() => {
                      stopAttachedPlayback();
                      onSolveEnigma(file.name);
                      onClose();
                    }}
                    className="px-2.5 py-1 border border-cyan-600/80 text-cyan-300 hover:bg-cyan-500 hover:text-black font-bold transition-colors cursor-pointer"
                  >
                    RESPONDER NO TERMINAL
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3 py-1 bg-green-900/80 text-black hover:bg-green-400 font-black transition-colors cursor-pointer"
                >
                  FECHAR
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
