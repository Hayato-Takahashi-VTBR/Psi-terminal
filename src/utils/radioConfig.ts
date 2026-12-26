import {
  MANUAL_PAGES,
  NEWS_BULLETINS,
  RADIO_BROADCASTS,
  SAFE_MUSIC_TRACKS,
  type NewsBulletin,
} from './terminalDocs';
import type { AudioAssetRef, CustomAudioTrack } from './audioAssetStore';

export type SecretBroadcastKey = '0301' | '4719' | '3301' | '1977';

export interface SecretBroadcastConfig {
  label: string;
  morseText: string;
  lines: string[];
  tone: 'normal' | 'error' | 'success';
}

export interface StationAudioSlots {
  chapel?: AudioAssetRef | null;
  news?: AudioAssetRef | null;
  station?: AudioAssetRef | null;
  overload?: AudioAssetRef | null;
  ambient?: AudioAssetRef | null;
}

export type RadioBand = 'FM' | 'AM' | 'MHz' | 'kHz';

export interface CustomRadioStation {
  id: string;
  frequency: string;
  band: RadioBand;
  name: string;
  lines: string[];
  tone: 'normal' | 'error' | 'success';
  morseText?: string;
  showInDial: boolean;
  loopAudio?: boolean;
  audio?: AudioAssetRef | null;
}

export interface LiveBroadcastPayload {
  id: string;
  active: boolean;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  triggerGlitch: boolean;
  audio?: AudioAssetRef | null;
  sentBy?: string;
  sentAtMs: number;
}

export interface StationRadioConfig {
  chapelName: string;
  chapelSubtitle: string;
  chapelQuote: string;
  musicName: string;
  musicTracks: string[];
  musicAudioTracks: CustomAudioTrack[];
  newsName: string;
  newsBulletins: NewsBulletin[];
  stationName: string;
  stationLines: string[];
  overloadEnabled: boolean;
  overloadFreq: string;
  overloadHint: string;
  overloadDurationSec: number;
  overloadPlayUntilEnd: boolean;
  vintageFilterEnabled: boolean;
  customStations: CustomRadioStation[];
  stationAudio: StationAudioSlots;
  secretBroadcasts: Record<SecretBroadcastKey, SecretBroadcastConfig>;
}

export const RADIO_CONFIG_DOC_COLLECTION = 'system_config';
export const RADIO_CONFIG_DOC_ID = 'radio';
export const LIVE_BROADCAST_DOC_ID = 'live_broadcast';

export const DEFAULT_STATION_RADIO_CONFIG: StationRadioConfig = {
  chapelName: 'RÁDIO CAPELA SÃO JUDAS',
  chapelSubtitle: 'Órgão de tubos transmitido ao vivo da capela do pátio.',
  chapelQuote: 'Boa madrugada, ouvintes. Permaneçam em paz durante o plantão...',
  musicName: 'RÁDIO NEBLINA FM — SESSÃO NOTURNA',
  musicTracks: [...SAFE_MUSIC_TRACKS],
  musicAudioTracks: [],
  newsName: 'CORUJÃO NOTÍCIAS — PLANTÃO DA MADRUGADA',
  newsBulletins: NEWS_BULLETINS.map((b) => ({ ...b })),
  stationName: 'BOLETIM DA ESTAÇÃO ZERO',
  stationLines: [...RADIO_BROADCASTS['1037'].lines],
  overloadEnabled: true,
  overloadFreq: '85.2',
  overloadHint:
    MANUAL_PAGES.freq?.technicianNote ||
    'NOTA DO TÉCNICO (04/09/1977): O mostrador às vezes escorrega sozinho para o comecinho da faixa FM, logo depois de 85... o último dígito raspou no painel. Melhor não insistir ali com o terminal aberto.',
  overloadDurationSec: 7,
  overloadPlayUntilEnd: false,
  vintageFilterEnabled: true,
  customStations: [],
  stationAudio: {},
  secretBroadcasts: {
    '0301': {
      label: RADIO_BROADCASTS['0301'].label,
      morseText: RADIO_BROADCASTS['0301'].morseText || 'EDEN',
      lines: [...RADIO_BROADCASTS['0301'].lines],
      tone: RADIO_BROADCASTS['0301'].tone || 'success',
    },
    '4719': {
      label: RADIO_BROADCASTS['4719'].label,
      morseText: RADIO_BROADCASTS['4719'].morseText || 'PSI',
      lines: [...RADIO_BROADCASTS['4719'].lines],
      tone: RADIO_BROADCASTS['4719'].tone || 'success',
    },
    '3301': {
      label: RADIO_BROADCASTS['3301'].label,
      morseText: RADIO_BROADCASTS['3301'].morseText || '0301',
      lines: [...RADIO_BROADCASTS['3301'].lines],
      tone: RADIO_BROADCASTS['3301'].tone || 'error',
    },
    '1977': {
      label: RADIO_BROADCASTS['1977'].label,
      morseText: RADIO_BROADCASTS['1977'].morseText || 'ZERO',
      lines: [...RADIO_BROADCASTS['1977'].lines],
      tone: RADIO_BROADCASTS['1977'].tone || 'success',
    },
  },
};

const safeString = (val: unknown, fallback: string): string =>
  typeof val === 'string' && val.trim().length > 0 ? val : fallback;

const safeStringArray = (val: unknown, fallback: string[]): string[] => {
  if (!Array.isArray(val)) return fallback;
  const cleaned = val
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim())
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned : fallback;
};

const safeAudioRef = (val: unknown): AudioAssetRef | null => {
  if (!val || typeof val !== 'object') return null;
  const rec = val as Partial<AudioAssetRef>;
  if (rec.sourceType === 'url' && typeof rec.url === 'string' && rec.url.trim()) {
    return {
      sourceType: 'url',
      url: rec.url.trim(),
      fileName: typeof rec.fileName === 'string' ? rec.fileName : undefined,
      mimeType: typeof rec.mimeType === 'string' ? rec.mimeType : undefined,
    };
  }
  if (rec.sourceType === 'upload' && typeof rec.assetId === 'string' && rec.assetId.trim()) {
    return {
      sourceType: 'upload',
      assetId: rec.assetId.trim(),
      fileName: typeof rec.fileName === 'string' ? rec.fileName : undefined,
      mimeType: typeof rec.mimeType === 'string' ? rec.mimeType : undefined,
      sizeBytes: typeof rec.sizeBytes === 'number' ? rec.sizeBytes : undefined,
    };
  }
  return null;
};

const safeCustomTracks = (val: unknown): CustomAudioTrack[] => {
  if (!Array.isArray(val)) return [];
  const result: CustomAudioTrack[] = [];
  for (const item of val) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<CustomAudioTrack>;
    const ref = safeAudioRef(rec);
    if (!ref) continue;
    const title = typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : (ref.fileName || 'Faixa sem título');
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `trk_${result.length}`;
    result.push({ ...ref, id, title });
  }
  return result;
};

const safeBulletins = (val: unknown, fallback: NewsBulletin[]): NewsBulletin[] => {
  if (!Array.isArray(val)) return fallback;
  const cleaned = val
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Partial<NewsBulletin>;
      const headline = typeof rec.headline === 'string' ? rec.headline.trim() : '';
      const body = typeof rec.body === 'string' ? rec.body.trim() : '';
      const time = typeof rec.time === 'string' && rec.time.trim() ? rec.time.trim() : '02:00';
      if (!headline || !body) return null;
      return { time, headline, body };
    })
    .filter((x): x is NewsBulletin => x !== null);
  return cleaned.length > 0 ? cleaned : fallback;
};

const safeTone = (val: unknown, fallback: 'normal' | 'error' | 'success') =>
  val === 'normal' || val === 'error' || val === 'success' ? val : fallback;

export const mergeStationRadioConfig = (raw: unknown): StationRadioConfig => {
  const base = DEFAULT_STATION_RADIO_CONFIG;
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<StationRadioConfig> & {
    secretBroadcasts?: Partial<Record<SecretBroadcastKey, Partial<SecretBroadcastConfig>>>;
  };

  const mergeSecret = (key: SecretBroadcastKey): SecretBroadcastConfig => {
    const def = base.secretBroadcasts[key];
    const incoming = data.secretBroadcasts?.[key];
    if (!incoming || typeof incoming !== 'object') return def;
    return {
      label: safeString(incoming.label, def.label),
      morseText: typeof incoming.morseText === 'string' ? incoming.morseText.trim() : def.morseText,
      lines: safeStringArray(incoming.lines, def.lines),
      tone: safeTone(incoming.tone, def.tone),
    };
  };

  const incomingAudio = (data.stationAudio && typeof data.stationAudio === 'object'
    ? data.stationAudio
    : {}) as Partial<StationAudioSlots>;

  return {
    chapelName: safeString(data.chapelName, base.chapelName),
    chapelSubtitle: safeString(data.chapelSubtitle, base.chapelSubtitle),
    chapelQuote: safeString(data.chapelQuote, base.chapelQuote),
    musicName: safeString(data.musicName, base.musicName),
    musicTracks: safeStringArray(data.musicTracks, base.musicTracks),
    musicAudioTracks: safeCustomTracks(data.musicAudioTracks),
    newsName: safeString(data.newsName, base.newsName),
    newsBulletins: safeBulletins(data.newsBulletins, base.newsBulletins),
    stationName: safeString(data.stationName, base.stationName),
    stationLines: safeStringArray(data.stationLines, base.stationLines),
    overloadEnabled: typeof data.overloadEnabled === 'boolean' ? data.overloadEnabled : base.overloadEnabled,
    overloadFreq: safeString(data.overloadFreq, base.overloadFreq),
    overloadHint:
      typeof data.overloadHint === 'string' ? data.overloadHint.trim() : base.overloadHint,
    overloadDurationSec:
      typeof data.overloadDurationSec === 'number' && Number.isFinite(data.overloadDurationSec)
        ? Math.max(4, Math.min(180, Math.round(data.overloadDurationSec)))
        : base.overloadDurationSec,
    overloadPlayUntilEnd:
      typeof data.overloadPlayUntilEnd === 'boolean'
        ? data.overloadPlayUntilEnd
        : base.overloadPlayUntilEnd,
    vintageFilterEnabled:
      typeof data.vintageFilterEnabled === 'boolean'
        ? data.vintageFilterEnabled
        : base.vintageFilterEnabled,
    customStations: safeCustomStations(data.customStations),
    stationAudio: {
      chapel: safeAudioRef(incomingAudio.chapel),
      news: safeAudioRef(incomingAudio.news),
      station: safeAudioRef(incomingAudio.station),
      overload: safeAudioRef(incomingAudio.overload),
      ambient: safeAudioRef(incomingAudio.ambient),
    },
    secretBroadcasts: {
      '0301': mergeSecret('0301'),
      '4719': mergeSecret('4719'),
      '3301': mergeSecret('3301'),
      '1977': mergeSecret('1977'),
    },
  };
};

const safeBand = (val: unknown): RadioBand =>
  val === 'FM' || val === 'AM' || val === 'MHz' || val === 'kHz' ? val : 'FM';

const safeCustomStations = (val: unknown): CustomRadioStation[] => {
  if (!Array.isArray(val)) return [];
  const out: CustomRadioStation[] = [];
  for (const item of val) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<CustomRadioStation>;
    const frequency = typeof rec.frequency === 'string' ? rec.frequency.trim() : '';
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (!frequency || !name) continue;
    const lines = Array.isArray(rec.lines)
      ? rec.lines.filter((s): s is string => typeof s === 'string').map((s) => s.trim()).filter(Boolean)
      : [];
    out.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `sta_${out.length}`,
      frequency,
      band: safeBand(rec.band),
      name,
      lines: lines.length > 0 ? lines : ['Sinal detectado.'],
      tone: safeTone(rec.tone, 'normal'),
      morseText: typeof rec.morseText === 'string' ? rec.morseText.trim().toUpperCase() : '',
      showInDial: typeof rec.showInDial === 'boolean' ? rec.showInDial : true,
      loopAudio: Boolean(rec.loopAudio),
      audio: safeAudioRef(rec.audio),
    });
  }
  return out;
};

export const parseLiveBroadcast = (raw: unknown): LiveBroadcastPayload | null => {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<LiveBroadcastPayload>;
  const id = typeof data.id === 'string' ? data.id.trim() : '';
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const message = typeof data.message === 'string' ? data.message.trim() : '';
  if (!id || (!title && !message)) return null;
  const sev = data.severity === 'warning' || data.severity === 'critical' ? data.severity : 'info';
  return {
    id,
    active: Boolean(data.active),
    title: title || 'TRANSMISSÃO DA ESTAÇÃO',
    message,
    severity: sev,
    triggerGlitch: Boolean(data.triggerGlitch),
    audio: safeAudioRef(data.audio),
    sentBy: typeof data.sentBy === 'string' ? data.sentBy : undefined,
    sentAtMs: typeof data.sentAtMs === 'number' && Number.isFinite(data.sentAtMs) ? data.sentAtMs : 0,
  };
};
