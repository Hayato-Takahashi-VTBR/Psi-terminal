import * as React from 'react';
import { GripHorizontal, Radio, RotateCcw, Square, Volume2, X, SlidersHorizontal } from 'lucide-react';
import { useAmbientDucked, useAmbientVolume, useRadioVolume, useVintageRadioFilter } from '../utils/soundEngine';
import { RadioTapeVisualizer } from './RadioTapeVisualizer';
import { useDraggableOffset } from '../hooks/useDraggableOffset';

export interface ActiveRadioState {
  freqLabel: string; // e.g. '91.5 FM', '85.2 MHz', 'STANDBY'
  numericFreq: number | null; // e.g. 91.5, 98.4, 101.9, 103.7, 85.2
  stationName: string;
  playing: boolean;
  overload?: boolean;
  staticOnly?: boolean;
}

interface RadioControlStripProps {
  open: boolean;
  onClose: () => void;
  radioState: ActiveRadioState;
  isMuted: boolean;
  onToggleMute: () => void;
  onTunePreset: (freq: string) => void;
  onStopRadio: () => void;
  stationLabels?: {
    chapel: string;
    music: string;
    news: string;
    station: string;
  };
  extraPresets?: Array<{
    freq: string;
    short: string;
    title: string;
  }>;
  zIndex?: number;
  onFocus?: () => void;
}

/**
 * Maps a frequency onto the 1977 analog glass dial (0%–100%).
 * The scale visibly runs 88–108 MHz with unmarked edge margin below 88
 * so the anomalous carrier sits mysteriously off the painted scale.
 */
const getNeedlePositionPct = (freq: number | null): number => {
  if (freq === null || !Number.isFinite(freq)) return 14;
  if (freq < 80) return 10; // shortwave/internal repeaters park at far left
  const min = 84;
  const max = 108;
  const clamped = Math.max(min, Math.min(max, freq));
  return ((clamped - min) / (max - min)) * 100;
};

const DIAL_TICKS = [
  { pos: ((88 - 84) / 24) * 100, label: '88' },
  { pos: ((91.5 - 84) / 24) * 100, label: '91.5' },
  { pos: ((95 - 84) / 24) * 100, label: '95' },
  { pos: ((98.4 - 84) / 24) * 100, label: '98.4' },
  { pos: ((101.9 - 84) / 24) * 100, label: '101.9' },
  { pos: ((104 - 84) / 24) * 100, label: '104' },
  { pos: ((108 - 84) / 24) * 100, label: '108' },
];

export const RadioControlStrip: React.FC<RadioControlStripProps> = ({
  open,
  onClose,
  radioState,
  isMuted,
  onToggleMute,
  onTunePreset,
  onStopRadio,
  stationLabels,
  extraPresets,
  zIndex = 75,
  onFocus,
}) => {
  const [ambientVolume, setAmbientVolume] = useAmbientVolume();
  const [radioVolume, setRadioVolume] = useRadioVolume();
  const [vintageFilter, setVintageFilter] = useVintageRadioFilter();
  const ambientDucked = useAmbientDucked();
  const { elementRef, offset, isDragging, hasMoved, resetPosition, dragHandleProps } =
    useDraggableOffset<HTMLElement>(8);

  if (!open) return null;

  const needlePct = getNeedlePositionPct(radioState.numericFreq);
  const presets = [
    { freq: '91.5', short: '91.5 FM', title: stationLabels?.chapel || 'Capela' },
    { freq: '98.4', short: '98.4 FM', title: stationLabels?.music || 'Neblina' },
    { freq: '101.9', short: '101.9 AM', title: stationLabels?.news || 'Notícias' },
    { freq: '103.7', short: '103.7 MHz', title: stationLabels?.station || 'Estação' },
    ...(extraPresets || []),
  ];

  const signalBars = radioState.overload
    ? 6
    : radioState.playing
    ? radioState.staticOnly
      ? 1
      : 5
    : 0;

  return (
    <section
      ref={elementRef}
      onPointerDown={() => onFocus?.()}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        zIndex,
      }}
      aria-label="Receptor auxiliar e controle de volume"
      className={`fixed top-16 inset-x-2 sm:inset-x-auto sm:top-24 sm:right-6 sm:w-[min(94vw,470px)] max-h-[72dvh] overflow-y-auto custom-scrollbar border-2 px-2.5 sm:px-3.5 py-2 sm:py-2.5 bg-[#040905]/96 shadow-[0_20px_50px_rgba(0,0,0,0.9)] ${
        radioState.overload
          ? 'border-red-500/85 shadow-[0_0_24px_rgba(239,68,68,0.32)]'
          : 'border-green-600/80'
      } ${isDragging ? 'select-none ring-1 ring-green-300/60' : ''}`}
    >
      {/* Draggable Header row */}
      <div
        {...dragHandleProps}
        title="Arraste para mover o receptor de rádio"
        className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-1.5 border-b border-green-900/60 cursor-grab active:cursor-grabbing touch-none select-none"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-green-600 shrink-0" />
          <Radio
            className={`w-3.5 h-3.5 shrink-0 ${
              radioState.overload
                ? 'text-red-400 animate-pulse'
                : radioState.playing
                ? 'text-green-300 animate-pulse'
                : 'text-green-600'
            }`}
          />
          <span className="text-[9px] sm:text-[10px] font-bold tracking-[0.18em] uppercase text-green-300 truncate">
            {radioState.playing ? radioState.freqLabel : 'RECEPTOR AUXILIAR'}
          </span>
          <span className="text-[9px] text-green-600 hidden sm:inline truncate">
            — {radioState.playing ? radioState.stationName : 'EM ESPERA'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Signal meter */}
          <div className="hidden xs:flex items-end gap-[2px] h-3 mr-1" aria-label={`Sinal ${signalBars} de 6`}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <span
                key={n}
                style={{ height: `${3 + n * 1.4}px` }}
                className={`w-[3px] transition-colors ${
                  n <= signalBars
                    ? radioState.overload
                      ? 'bg-red-400'
                      : 'bg-green-400'
                    : 'bg-green-950'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setVintageFilter(!vintageFilter)}
            aria-pressed={vintageFilter}
            data-testid="radio-vintage-filter-btn"
            title={
              vintageFilter
                ? 'Filtro de rádio antigo ligado (aplica timbre AM/FM sutil aos áudios enviados). Clique para ouvir limpo.'
                : 'Filtro de rádio antigo desligado (áudio limpo). Clique para aplicar timbre AM/FM sutil.'
            }
            className={`px-1.5 py-0.5 border text-[8px] font-bold tracking-wider uppercase cursor-pointer transition-colors ${
              vintageFilter
                ? 'border-green-500/80 bg-green-900/45 text-green-200'
                : 'border-green-900/70 text-green-600 hover:border-green-500 hover:text-green-300'
            }`}
          >
            AM/FM
          </button>

          {radioState.playing && (
            <button
              type="button"
              onClick={onStopRadio}
              data-testid="radio-stop-btn"
              className="flex items-center gap-1 px-2 py-1 border border-green-700/70 text-green-300 hover:bg-green-900 hover:text-black text-[9px] font-bold tracking-wider uppercase cursor-pointer transition-colors"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              PARAR
            </button>
          )}
          {hasMoved && (
            <button
              type="button"
              onClick={resetPosition}
              title="Restaurar posição padrão"
              aria-label="Restaurar posição do rádio"
              className="p-1 border border-green-900/60 text-green-500 hover:text-green-200 hover:border-green-400 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Recolher mostrador do rádio"
            className="p-1 border border-green-900/60 text-green-600 hover:text-green-300 hover:border-green-500 cursor-pointer transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Physical analog dial */}
      <div className="relative bg-black border border-green-900/80 px-2.5 pt-2 pb-3 mb-2 select-none">
        <div className="absolute inset-x-0 top-0 h-[1px] bg-green-400/20 pointer-events-none" />
        {/* Scale tick marks */}
        <div className="relative h-5 border-b border-green-900/70">
          {/* Minor ticks */}
          {Array.from({ length: 25 }).map((_, i) => {
            const pct = (i / 24) * 100;
            const isMajor = i % 2 === 0;
            return (
              <span
                key={i}
                style={{ left: `${pct}%` }}
                className={`absolute bottom-0 -translate-x-1/2 ${
                  isMajor ? 'h-2.5 w-[1px] bg-green-600/80' : 'h-1.5 w-[1px] bg-green-900/80'
                }`}
              />
            );
          })}

          {/* Major labels */}
          {DIAL_TICKS.map((tick) => (
            <span
              key={tick.label}
              style={{ left: `${tick.pos}%` }}
              className="absolute top-0 -translate-x-1/2 text-[7px] sm:text-[8px] font-bold tracking-tighter text-green-500/80"
            >
              {tick.label}
            </span>
          ))}

          {/* Glowing analog tuning needle */}
          <div
            style={{ left: `${needlePct}%` }}
            className={`absolute -top-1 -bottom-2 w-[2px] -translate-x-1/2 transition-all duration-500 ease-out pointer-events-none ${
              radioState.overload
                ? 'bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.95)] animate-pulse'
                : radioState.playing
                ? 'bg-green-200 shadow-[0_0_8px_rgba(74,222,128,0.85)]'
                : 'bg-green-700/70'
            }`}
          >
            <div
              className={`absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rotate-45 ${
                radioState.overload ? 'bg-red-400' : radioState.playing ? 'bg-green-300' : 'bg-green-800'
              }`}
            />
          </div>
        </div>

        {/* Tape reels & oscilloscope waveform */}
        <div className="mt-2.5">
          <RadioTapeVisualizer
            playing={radioState.playing}
            overload={radioState.overload}
            staticOnly={radioState.staticOnly}
            numericFreq={radioState.numericFreq}
          />
        </div>

        {/* Preset station buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-1.5">
          {presets.map((preset) => {
            const presetNum = Number(preset.freq.replace(',', '.').replace(/[^0-9.]/g, ''));
            const isActive =
              radioState.playing &&
              radioState.numericFreq !== null &&
              Number.isFinite(presetNum) &&
              Math.abs(radioState.numericFreq - presetNum) < 0.05;
            return (
              <button
                key={`${preset.freq}-${preset.short}`}
                type="button"
                onClick={() => onTunePreset(preset.freq)}
                className={`px-2 py-1.5 border text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'border-green-300 bg-green-900/60 text-green-100'
                    : 'border-green-900/70 bg-black/60 text-green-500 hover:border-green-500 hover:text-green-200'
                }`}
              >
                <div className="text-[9px] font-bold tracking-wider leading-none">{preset.short}</div>
                <div className="text-[8px] opacity-70 truncate mt-0.5">{preset.title}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Independent volume mixer */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4 items-center">
        {/* Ambient volume (always on, auto-ducked during radio/audio playback) */}
        <div className="flex items-center gap-2 min-w-0">
          <span
            title={
              ambientDucked
                ? 'Som ambiente do computador reduzido automaticamente durante áudio'
                : 'Som ambiente do computador sempre ativo'
            }
            className={`px-1.5 py-0.5 border text-[8px] font-bold tracking-wider uppercase shrink-0 select-none ${
              ambientDucked
                ? 'border-amber-600/80 bg-amber-950/35 text-amber-300'
                : 'border-green-500/80 bg-green-900/40 text-green-200'
            }`}
          >
            <SlidersHorizontal className="w-2.5 h-2.5 inline mr-1" />
            {ambientDucked ? 'AMB↓' : 'AMB'}
          </span>
          <input
            type="range"
            min={45}
            max={100}
            value={ambientVolume}
            onChange={(e) => setAmbientVolume(Number(e.target.value))}
            aria-label="Volume do som ambiente (mínimo 45%)"
            className="psi-range-slider flex-1 min-w-0 cursor-pointer"
          />
          <span className="text-[9px] font-bold tabular-nums text-green-400 w-8 text-right shrink-0">
            {ambientVolume}%
          </span>
        </div>

        {/* Radio volume */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted ? 'Ativar áudio geral' : 'Silenciar áudio geral'}
            className={`px-1.5 py-0.5 border text-[8px] font-bold tracking-wider uppercase shrink-0 cursor-pointer transition-colors ${
              !isMuted
                ? 'border-green-700/80 text-green-300 hover:border-green-400'
                : 'border-red-900/80 text-red-400'
            }`}
          >
            <Volume2 className="w-2.5 h-2.5 inline mr-1" />
            RÁDIO
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={radioVolume}
            onChange={(e) => setRadioVolume(Number(e.target.value))}
            aria-label="Volume do rádio"
            className="psi-range-slider flex-1 min-w-0 cursor-pointer"
          />
          <span className="text-[9px] font-bold tabular-nums text-green-400 w-8 text-right shrink-0">
            {radioVolume}%
          </span>
        </div>
      </div>
    </section>
  );
};
