import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Link2,
  Music,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Send,
  Square,
  Trash2,
  Upload,
  Waves,
  XCircle,
} from 'lucide-react';
import { db, doc, serverTimestamp, setDoc } from '../firebase';
import {
  deleteAudioAsset,
  formatFileSize,
  resolveAudioSourceUrl,
  uploadAudioAsset,
  type AudioAssetRef,
  type CustomAudioTrack,
} from '../utils/audioAssetStore';
import {
  DEFAULT_STATION_RADIO_CONFIG,
  LIVE_BROADCAST_DOC_ID,
  RADIO_CONFIG_DOC_COLLECTION,
  RADIO_CONFIG_DOC_ID,
  type CustomRadioStation,
  type LiveBroadcastPayload,
  type RadioBand,
  type SecretBroadcastKey,
  type StationRadioConfig,
} from '../utils/radioConfig';
import {
  playCustomRadioAudio,
  setVintageRadioFilterEnabled,
  stopActiveRadio,
} from '../utils/soundEngine';
import { AudioSlotEditor } from './AudioSlotEditor';

interface AdminRadioPanelProps {
  config: StationRadioConfig;
  userId: string;
  activeLiveBroadcast?: LiveBroadcastPayload | null;
  onLog?: (msg: string, type?: 'output' | 'error' | 'success') => void;
}

const SECRET_KEYS: SecretBroadcastKey[] = ['0301', '4719', '3301', '1977'];
const RADIO_BANDS: RadioBand[] = ['FM', 'AM', 'MHz', 'kHz'];

export const AdminRadioPanel: React.FC<AdminRadioPanelProps> = ({
  config,
  userId,
  activeLiveBroadcast,
  onLog,
}) => {
  const [draft, setDraft] = useState<StationRadioConfig>(config);
  const [activeTab, setActiveTab] = useState<'local' | 'extras' | 'ambient' | 'overload' | 'secret' | 'live'>('local');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);

  // Playlist upload controls for 98.4 FM
  const trackUploadInputRef = useRef<HTMLInputElement>(null);
  const [trackUploading, setTrackUploading] = useState(false);
  const [trackProgress, setTrackProgress] = useState<{ current: number; total: number } | null>(null);
  const [trackUrlDraft, setTrackUrlDraft] = useState('');
  const [trackTitleDraft, setTrackTitleDraft] = useState('');
  const [trackError, setTrackError] = useState<string | null>(null);

  // Live broadcast composer state
  const [liveTitle, setLiveTitle] = useState('TRANSMISSÃO INTERROMPIDA // ESTAÇÃO ZERO');
  const [liveMessage, setLiveMessage] = useState('');
  const [liveSeverity, setLiveSeverity] = useState<'info' | 'warning' | 'critical'>('warning');
  const [liveGlitch, setLiveGlitch] = useState(true);
  const [liveAudio, setLiveAudio] = useState<AudioAssetRef | null>(null);
  const [liveSending, setLiveSending] = useState(false);

  const previewTokenRef = useRef(0);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  useEffect(() => {
    return () => {
      previewTokenRef.current += 1;
      stopActiveRadio();
    };
  }, []);

  const persistDraft = async (nextDraft: StationRadioConfig, message?: string) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      await setDoc(doc(db, RADIO_CONFIG_DOC_COLLECTION, RADIO_CONFIG_DOC_ID), {
        ...nextDraft,
        updatedBy: userId,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(message || 'Configurações salvas e sincronizadas ao vivo.');
      onLog?.('ADM: Configurações de áudio/rádio atualizadas.', 'success');
    } catch (err: any) {
      const msg = err?.message || 'Falha ao salvar configurações.';
      setStatusMsg(`Erro: ${msg}`);
      onLog?.(`ERRO ADM: ${msg}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    await persistDraft(draft);
  };

  const handleUploadPlaylistTrack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setTrackError(null);
    setTrackUploading(true);
    setTrackProgress({ current: 0, total: 1 });
    try {
      const asset = await uploadAudioAsset(file, userId, (current, total) => {
        setTrackProgress({ current, total });
      });
      const fallbackTitle = file.name.replace(/\.[^.]+$/, '');
      const newTrack: CustomAudioTrack = {
        ...asset,
        id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: trackTitleDraft.trim() || fallbackTitle,
      };
      const nextDraft: StationRadioConfig = {
        ...draft,
        musicAudioTracks: [...draft.musicAudioTracks, newTrack],
      };
      setDraft(nextDraft);
      setTrackTitleDraft('');
      await persistDraft(nextDraft, `Música "${newTrack.title}" enviada e publicada na 98.4 FM!`);
    } catch (err: any) {
      setTrackError(err?.message || 'Falha ao enviar música.');
    } finally {
      setTrackUploading(false);
      setTrackProgress(null);
    }
  };

  const handleAddPlaylistUrl = async () => {
    const url = trackUrlDraft.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      setTrackError('Cole um link direto válido começando com https:// ou http://');
      return;
    }
    setTrackError(null);
    const derived = url.split('/').pop()?.split('?')[0]?.replace(/\.[^.]+$/, '') || 'Faixa externa';
    const newTrack: CustomAudioTrack = {
      id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: trackTitleDraft.trim() || derived,
      sourceType: 'url',
      url,
      fileName: url.split('/').pop()?.split('?')[0] || 'Link externo',
    };
    const nextDraft: StationRadioConfig = {
      ...draft,
      musicAudioTracks: [...draft.musicAudioTracks, newTrack],
    };
    setDraft(nextDraft);
    setTrackUrlDraft('');
    setTrackTitleDraft('');
    await persistDraft(nextDraft, `Faixa "${newTrack.title}" adicionada à 98.4 FM.`);
  };

  const handleRemovePlaylistTrack = async (track: CustomAudioTrack) => {
    if (activePreviewId === track.id) {
      previewTokenRef.current += 1;
      stopActiveRadio();
      setActivePreviewId(null);
    }
    if (track.sourceType === 'upload' && track.assetId) {
      void deleteAudioAsset(track.assetId);
    }
    const nextDraft: StationRadioConfig = {
      ...draft,
      musicAudioTracks: draft.musicAudioTracks.filter((t) => t.id !== track.id),
    };
    setDraft(nextDraft);
    await persistDraft(nextDraft, `Faixa "${track.title}" removida.`);
  };

  const handlePreviewPlaylistTrack = async (track: CustomAudioTrack) => {
    if (activePreviewId === track.id) {
      previewTokenRef.current += 1;
      stopActiveRadio();
      setActivePreviewId(null);
      return;
    }
    const token = ++previewTokenRef.current;
    setTrackError(null);
    const url = await resolveAudioSourceUrl(track);
    if (previewTokenRef.current !== token) return;
    if (!url) {
      setTrackError('Não foi possível carregar este áudio.');
      return;
    }
    setActivePreviewId(track.id);
    playCustomRadioAudio(url, {
      onEnded: () => {
        if (previewTokenRef.current === token) setActivePreviewId(null);
      },
      onError: () => {
        if (previewTokenRef.current === token) {
          setTrackError('Navegador não conseguiu reproduzir este arquivo ou link.');
          setActivePreviewId(null);
        }
      },
    });
  };

  const handleResetDefaults = () => {
    previewTokenRef.current += 1;
    stopActiveRadio();
    setActivePreviewId(null);
    setDraft({
      ...DEFAULT_STATION_RADIO_CONFIG,
      musicTracks: [...DEFAULT_STATION_RADIO_CONFIG.musicTracks],
      musicAudioTracks: [...draft.musicAudioTracks], // preserve uploaded songs unless deleted individually
      customStations: [...draft.customStations], // preserve extra stations
      stationAudio: { ...draft.stationAudio },
      stationLines: [...DEFAULT_STATION_RADIO_CONFIG.stationLines],
      newsBulletins: DEFAULT_STATION_RADIO_CONFIG.newsBulletins.map((b) => ({ ...b })),
      secretBroadcasts: {
        '0301': { ...DEFAULT_STATION_RADIO_CONFIG.secretBroadcasts['0301'], lines: [...DEFAULT_STATION_RADIO_CONFIG.secretBroadcasts['0301'].lines] },
        '4719': { ...DEFAULT_STATION_RADIO_CONFIG.secretBroadcasts['4719'], lines: [...DEFAULT_STATION_RADIO_CONFIG.secretBroadcasts['4719'].lines] },
        '3301': { ...DEFAULT_STATION_RADIO_CONFIG.secretBroadcasts['3301'], lines: [...DEFAULT_STATION_RADIO_CONFIG.secretBroadcasts['3301'].lines] },
        '1977': { ...DEFAULT_STATION_RADIO_CONFIG.secretBroadcasts['1977'], lines: [...DEFAULT_STATION_RADIO_CONFIG.secretBroadcasts['1977'].lines] },
      },
    });
    setStatusMsg('Textos padrão restaurados (áudios enviados e rádios extras preservados). Clique em Salvar para aplicar.');
  };

  const handleAddCustomStation = () => {
    const newStation: CustomRadioStation = {
      id: `sta_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      frequency: '105.3',
      band: 'FM',
      name: 'NOVA TRANSMISSÃO',
      lines: ['Portadora identificada na região do pátio.', 'Sinal intermitente gravado em fita.'],
      tone: 'normal',
      morseText: '',
      showInDial: true,
      loopAudio: false,
      audio: null,
    };
    setDraft({
      ...draft,
      customStations: [...draft.customStations, newStation],
    });
    setStatusMsg('Nova frequência adicionada ao rascunho. Ajuste os campos e clique em Salvar.');
  };

  const handleUpdateCustomStation = (id: string, patch: Partial<CustomRadioStation>) => {
    setDraft((prev) => ({
      ...prev,
      customStations: prev.customStations.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const handleRemoveCustomStation = async (station: CustomRadioStation) => {
    if (activePreviewId === `custom_${station.id}`) {
      stopActiveRadio();
      setActivePreviewId(null);
    }
    if (station.audio?.sourceType === 'upload' && station.audio.assetId) {
      void deleteAudioAsset(station.audio.assetId);
    }
    const nextDraft: StationRadioConfig = {
      ...draft,
      customStations: draft.customStations.filter((s) => s.id !== station.id),
    };
    setDraft(nextDraft);
    await persistDraft(nextDraft, `Frequência ${station.frequency} ${station.band} removida.`);
  };

  const handleSendLiveBroadcast = async () => {
    if (!liveTitle.trim() && !liveMessage.trim()) {
      setStatusMsg('Erro: Digite um título ou mensagem antes de disparar.');
      return;
    }
    setLiveSending(true);
    setStatusMsg(null);
    try {
      const payload: LiveBroadcastPayload = {
        id: `live_${Date.now()}`,
        active: true,
        title: liveTitle.trim() || 'TRANSMISSÃO DA ESTAÇÃO',
        message: liveMessage.trim(),
        severity: liveSeverity,
        triggerGlitch: liveGlitch,
        audio: liveAudio || null,
        sentBy: userId,
        sentAtMs: Date.now(),
      };
      await setDoc(doc(db, RADIO_CONFIG_DOC_COLLECTION, LIVE_BROADCAST_DOC_ID), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg('Transmissão ao vivo enviada para todos os terminais online!');
      onLog?.(`ADM: Transmissão ao vivo disparada (${payload.title}).`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Falha ao enviar transmissão ao vivo.';
      setStatusMsg(`Erro: ${msg}`);
      onLog?.(`ERRO ADM: ${msg}`, 'error');
    } finally {
      setLiveSending(false);
    }
  };

  const handleStopLiveBroadcast = async () => {
    setLiveSending(true);
    setStatusMsg(null);
    try {
      await setDoc(doc(db, RADIO_CONFIG_DOC_COLLECTION, LIVE_BROADCAST_DOC_ID), {
        id: activeLiveBroadcast?.id || `live_${Date.now()}`,
        active: false,
        title: activeLiveBroadcast?.title || '',
        message: '',
        severity: activeLiveBroadcast?.severity || 'info',
        triggerGlitch: false,
        audio: null,
        sentBy: userId,
        sentAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
      setStatusMsg('Aviso ao vivo encerrado para todos os terminais.');
      onLog?.('ADM: Transmissão ao vivo encerrada.', 'output');
    } catch (err: any) {
      const msg = err?.message || 'Falha ao encerrar transmissão ao vivo.';
      setStatusMsg(`Erro: ${msg}`);
    } finally {
      setLiveSending(false);
    }
  };

  const trackPct =
    trackProgress && trackProgress.total > 0
      ? Math.round((trackProgress.current / trackProgress.total) * 100)
      : 0;

  return (
    <section className="border border-amber-700/50 bg-black/50 p-3.5 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-900/50 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 border border-amber-500/70 bg-amber-950/30 flex items-center justify-center shrink-0">
            <Radio className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold tracking-[0.16em] uppercase text-amber-300">
              Rádios, Músicas &amp; Ambientações
            </h3>
            <p className="text-[9px] text-amber-200/60 uppercase tracking-wider">
              Envie seus próprios arquivos (.mp3, .ogg, .wav, .m4a até 12 MB) ou cole links diretos
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 px-2.5 py-1.5 border border-amber-800/70 text-amber-400 hover:border-amber-400 text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            Padrões
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-50 text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
          >
            <Save className="w-3 h-3" />
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-3 py-1.5 border text-[10px] font-bold ${
            statusMsg.startsWith('Erro:')
              ? 'border-red-500/60 bg-red-950/20 text-red-300'
              : 'border-green-600/60 bg-green-950/20 text-green-300'
          }`}
        >
          {statusMsg}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'local' as const, label: 'Emissoras & Músicas' },
          { id: 'extras' as const, label: `Rádios Extras (${draft.customStations.length})` },
          { id: 'ambient' as const, label: 'Som Ambiente' },
          { id: 'overload' as const, label: `Sobrecarga (${draft.overloadFreq || '85.2'})` },
          { id: 'secret' as const, label: 'Transmissões CW' },
          { id: 'live' as const, label: activeLiveBroadcast?.active ? 'Ao Vivo ●' : 'Ao Vivo' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-2.5 py-1 border text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
              activeTab === t.id
                ? t.id === 'live'
                  ? 'bg-red-500 text-black border-red-300'
                  : 'bg-amber-500 text-black border-amber-300'
                : t.id === 'live' && activeLiveBroadcast?.active
                ? 'border-red-500/80 text-red-300 animate-pulse'
                : 'border-amber-900/60 text-amber-400/80 hover:border-amber-500'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'local' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-amber-800/45 bg-black/50 px-3 py-2">
            <label className="flex items-center gap-2 text-[10px] text-amber-200/90 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.vintageFilterEnabled}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  const updated = { ...draft, vintageFilterEnabled: enabled };
                  setDraft(updated);
                  setVintageRadioFilterEnabled(enabled);
                  void persistDraft(
                    updated,
                    enabled
                      ? 'Filtro sutil de rádio antigo (AM/FM) ativado.'
                      : 'Filtro de rádio antigo desligado (áudio original).'
                  );
                }}
                className="accent-amber-500"
              />
              <span>
                <strong>Efeito sutil de rádio antigo (AM/FM)</strong> nos áudios enviados
              </span>
            </label>
            <span className="text-[8px] text-amber-200/55 uppercase">
              Cada jogador também pode alternar no mostrador
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border border-red-900/50 bg-red-950/15 px-3 py-2 text-[9px]">
            <span className="text-red-200/85">
              Quer trocar também a música da rádio que reinicia o painel ({draft.overloadFreq || '85.2'} MHz)?
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('overload')}
              className="px-2 py-1 border border-red-500/70 text-red-200 hover:bg-red-500 hover:text-black font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
            >
              Alterar música da sobrecarga
            </button>
          </div>
          {/* 98.4 Safe Music Playlist (REAL AUDIO FILES!) */}
          <div className="border border-amber-700/45 bg-black/40 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[10px] font-bold text-amber-300 uppercase tracking-widest flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5" />
                98.4 FM — Playlist de Músicas Reais ({draft.musicAudioTracks.length})
              </div>
              <span className="text-[8px] text-green-400/80 uppercase">
                {draft.musicAudioTracks.length > 0
                  ? 'Usando seus arquivos reais'
                  : 'Usando áudio padrão (adicione acima)'}
              </span>
            </div>

            <input
              value={draft.musicName}
              onChange={(e) => setDraft({ ...draft, musicName: e.target.value })}
              className="w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none"
              placeholder="Nome da emissora"
            />

            {/* Upload / URL bar to add a new real song */}
            <div className="border border-amber-900/45 bg-black/60 p-2.5 space-y-2">
              <div className="text-[9px] font-bold text-amber-200/80 uppercase tracking-wider">
                Adicionar nova música à 98.4 FM
              </div>
              <input
                value={trackTitleDraft}
                onChange={(e) => setTrackTitleDraft(e.target.value)}
                placeholder="Nome exibido no terminal (ex.: Fita 04 — Noite Chuvosa)"
                className="w-full bg-black border border-amber-900/55 px-2 py-1 text-[10px] text-green-300 placeholder:text-amber-200/35 focus:border-amber-400 outline-none"
              />
              <div className="flex flex-col sm:flex-row gap-1.5">
                <input
                  ref={trackUploadInputRef}
                  type="file"
                  accept="audio/*,.mp3,.ogg,.wav,.m4a,.webm,.aac,.flac"
                  className="hidden"
                  onChange={handleUploadPlaylistTrack}
                />
                <button
                  type="button"
                  disabled={trackUploading}
                  onClick={() => trackUploadInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-amber-600/25 border border-amber-500/70 text-amber-200 hover:bg-amber-500 hover:text-black disabled:opacity-50 text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
                >
                  <Upload className="w-3 h-3" />
                  {trackUploading ? `Enviando ${trackPct}%` : 'Enviar música (.mp3/.ogg/.wav)'}
                </button>
                <div className="flex flex-1 min-w-0 gap-1">
                  <input
                    type="url"
                    value={trackUrlDraft}
                    onChange={(e) => setTrackUrlDraft(e.target.value)}
                    placeholder="Ou cole URL direta do áudio"
                    className="flex-1 min-w-0 bg-black border border-amber-900/55 px-2 py-1 text-[9px] text-green-300 placeholder:text-amber-200/35 focus:border-amber-400 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddPlaylistUrl()}
                    className="flex items-center gap-1 px-2.5 py-1 border border-amber-700/70 text-amber-300 hover:border-amber-400 text-[9px] font-bold uppercase cursor-pointer shrink-0"
                  >
                    <Link2 className="w-3 h-3" />
                    Add
                  </button>
                </div>
              </div>
              {trackUploading && trackProgress && (
                <div className="w-full h-1.5 bg-amber-950/60 border border-amber-900/50 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-200"
                    style={{ width: `${trackPct}%` }}
                  />
                </div>
              )}
              {trackError && <div className="text-[9px] font-bold text-red-400">{trackError}</div>}
            </div>

            {draft.musicAudioTracks.length > 0 && (
              <div className="space-y-1.5">
                {draft.musicAudioTracks.map((track) => {
                  const playingThis = activePreviewId === track.id;
                  return (
                    <div
                      key={track.id}
                      className="flex flex-wrap items-center gap-2 border border-green-900/50 bg-green-950/15 px-2 py-1.5"
                    >
                      <input
                        value={track.title}
                        onChange={(e) => {
                          const next = draft.musicAudioTracks.map((item) =>
                            item.id === track.id ? { ...item, title: e.target.value } : item
                          );
                          setDraft({ ...draft, musicAudioTracks: next });
                        }}
                        className="flex-1 min-w-[140px] bg-black/70 border border-green-900/60 px-2 py-0.5 text-[10px] text-green-300 outline-none focus:border-amber-400"
                      />
                      <span className="text-[8px] text-green-500 uppercase shrink-0">
                        {track.sourceType === 'upload'
                          ? `ARQUIVO${track.sizeBytes ? ` • ${formatFileSize(track.sizeBytes)}` : ''}`
                          : 'LINK'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handlePreviewPlaylistTrack(track)}
                        className="flex items-center gap-1 px-2 py-1 border border-green-700/70 text-green-300 hover:bg-green-900 hover:text-black text-[8px] font-bold uppercase cursor-pointer"
                      >
                        {playingThis ? <Square className="w-2.5 h-2.5 fill-current" /> : <Play className="w-2.5 h-2.5" />}
                        {playingThis ? 'Parar' : 'Testar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemovePlaylistTrack(track)}
                        aria-label="Remover música"
                        className="p-1 border border-red-900/60 text-red-400 hover:border-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 91.5 Chapel */}
          <div className="border border-amber-900/40 bg-black/40 p-3 space-y-2.5">
            <div className="text-[10px] font-bold text-amber-300 uppercase tracking-widest">
              91.5 FM — Rádio de Capela
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <label className="block text-[9px] text-amber-200/70">
                Nome da emissora
                <input
                  value={draft.chapelName}
                  onChange={(e) => setDraft({ ...draft, chapelName: e.target.value })}
                  className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none"
                />
              </label>
              <label className="block text-[9px] text-amber-200/70">
                Subtítulo
                <input
                  value={draft.chapelSubtitle}
                  onChange={(e) => setDraft({ ...draft, chapelSubtitle: e.target.value })}
                  className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none"
                />
              </label>
            </div>
            <label className="block text-[9px] text-amber-200/70">
              Fala / Mensagem da capela
              <input
                value={draft.chapelQuote}
                onChange={(e) => setDraft({ ...draft, chapelQuote: e.target.value })}
                className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none"
              />
            </label>
            <AudioSlotEditor
              label="Áudio da Capela (91.5 FM)"
              description="Substitui o órgão sintetizado por uma gravação real de capela, coral ou órgão."
              value={draft.stationAudio.chapel}
              userId={userId}
              previewId="slot_chapel"
              activePreviewId={activePreviewId}
              onPreviewStateChange={setActivePreviewId}
              onChange={(next) => {
                const updated = {
                  ...draft,
                  stationAudio: { ...draft.stationAudio, chapel: next },
                };
                setDraft(updated);
                void persistDraft(updated, next ? 'Áudio da Capela atualizado ao vivo!' : 'Capela voltou para o áudio padrão.');
              }}
            />
          </div>

          {/* 101.9 News Bulletins */}
          <div className="border border-amber-900/40 bg-black/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-amber-300 uppercase tracking-widest">
                101.9 AM — Boletins da Madrugada
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    newsBulletins: [
                      ...draft.newsBulletins,
                      {
                        time: '02:59',
                        headline: 'BOLETIM EXTRA // NOVO AVISO',
                        body: 'Texto do boletim exibido no terminal.',
                      },
                    ],
                  })
                }
                className="flex items-center gap-1 px-2 py-0.5 border border-amber-800/70 text-amber-300 text-[8px] font-bold uppercase cursor-pointer hover:border-amber-400"
              >
                <Plus className="w-2.5 h-2.5" /> Boletim
              </button>
            </div>
            <input
              value={draft.newsName}
              onChange={(e) => setDraft({ ...draft, newsName: e.target.value })}
              className="w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none"
              placeholder="Nome da emissora"
            />
            <AudioSlotEditor
              label="Áudio da Rádio de Notícias (101.9 AM)"
              description="Opcional: substitui o som de teletipo por uma locução real ou chiado de rádio AM."
              value={draft.stationAudio.news}
              userId={userId}
              previewId="slot_news"
              activePreviewId={activePreviewId}
              onPreviewStateChange={setActivePreviewId}
              onChange={(next) => {
                const updated = {
                  ...draft,
                  stationAudio: { ...draft.stationAudio, news: next },
                };
                setDraft(updated);
                void persistDraft(updated, next ? 'Áudio de Notícias atualizado ao vivo!' : 'Notícias voltou para o áudio padrão.');
              }}
            />
            <div className="space-y-2">
              {draft.newsBulletins.map((item, idx) => (
                <div key={idx} className="border border-amber-900/35 p-2 space-y-1.5 bg-black/50">
                  <div className="flex gap-1.5">
                    <input
                      value={item.time}
                      onChange={(e) => {
                        const next = [...draft.newsBulletins];
                        next[idx] = { ...next[idx], time: e.target.value };
                        setDraft({ ...draft, newsBulletins: next });
                      }}
                      className="w-20 bg-black border border-amber-900/50 px-2 py-1 text-[10px] text-amber-300 outline-none"
                      placeholder="02:14"
                    />
                    <input
                      value={item.headline}
                      onChange={(e) => {
                        const next = [...draft.newsBulletins];
                        next[idx] = { ...next[idx], headline: e.target.value };
                        setDraft({ ...draft, newsBulletins: next });
                      }}
                      className="flex-1 bg-black border border-amber-900/50 px-2 py-1 text-[10px] text-green-300 outline-none"
                      placeholder="Manchete"
                    />
                    {draft.newsBulletins.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            newsBulletins: draft.newsBulletins.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label="Remover boletim"
                        className="p-1 border border-red-900/60 text-red-400 hover:border-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <textarea
                    value={item.body}
                    rows={2}
                    onChange={(e) => {
                      const next = [...draft.newsBulletins];
                      next[idx] = { ...next[idx], body: e.target.value };
                      setDraft({ ...draft, newsBulletins: next });
                    }}
                    className="w-full bg-black border border-amber-900/50 px-2 py-1 text-[10px] text-green-300 outline-none resize-y"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 103.7 Station bulletin */}
          <div className="border border-amber-900/40 bg-black/40 p-3 space-y-2.5">
            <div className="text-[10px] font-bold text-amber-300 uppercase tracking-widest">
              103.7 MHz — Boletim da Estação
            </div>
            <input
              value={draft.stationName}
              onChange={(e) => setDraft({ ...draft, stationName: e.target.value })}
              className="w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none"
            />
            <textarea
              rows={2}
              value={draft.stationLines.join('\n')}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  stationLines: e.target.value.split('\n'),
                })
              }
              className="w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none resize-y"
              placeholder="Uma linha por parágrafo"
            />
            <AudioSlotEditor
              label="Áudio da Estação (103.7 MHz)"
              description="Opcional: substitui o sino da plataforma por uma gravação real."
              value={draft.stationAudio.station}
              userId={userId}
              previewId="slot_station"
              activePreviewId={activePreviewId}
              onPreviewStateChange={setActivePreviewId}
              onChange={(next) => {
                const updated = {
                  ...draft,
                  stationAudio: { ...draft.stationAudio, station: next },
                };
                setDraft(updated);
                void persistDraft(updated, next ? 'Áudio da Estação 103.7 atualizado!' : 'Estação 103.7 voltou para o som padrão.');
              }}
            />
          </div>
        </div>
      )}

      {activeTab === 'ambient' && (
        <div className="border border-amber-900/45 bg-black/40 p-3 space-y-3">
          <div className="flex items-center gap-2 text-[10px] font-bold text-amber-300 uppercase tracking-widest">
            <Waves className="w-3.5 h-3.5" />
            Som Ambiente do Terminal (Botão AMB)
          </div>
          <p className="text-[9px] text-amber-200/65 leading-relaxed">
            Envie uma gravação real de ventoinha, sala antiga, chuva ou fita rodando em loop. Quando configurado, ele substitui o zumbido sintetizado e continua obedecendo o controle de volume <strong className="text-amber-300">AMB</strong> no mostrador.
          </p>
          <AudioSlotEditor
            label="Loop Ambiente Principal"
            description="Recomenda-se arquivos .mp3 ou .ogg leves em loop contínuo."
            value={draft.stationAudio.ambient}
            userId={userId}
            previewId="slot_ambient"
            activePreviewId={activePreviewId}
            onPreviewStateChange={setActivePreviewId}
            onChange={(next) => {
              const updated = {
                ...draft,
                stationAudio: { ...draft.stationAudio, ambient: next },
              };
              setDraft(updated);
              void persistDraft(
                updated,
                next ? 'Som ambiente real aplicado ao vivo!' : 'Som ambiente voltou para o padrão.'
              );
            }}
          />
        </div>
      )}

      {activeTab === 'overload' && (
        <div className="border border-red-900/50 bg-red-950/10 p-3 space-y-3">
          <div className="flex items-center gap-2 text-[10px] font-bold text-red-300 uppercase tracking-widest">
            <AlertTriangle className="w-3.5 h-3.5" />
            Frequência de Sobrecarga (Reinicio Forçado)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-[9px] text-amber-200/75">
              Frequência gatilho (ex.: 85.2)
              <input
                value={draft.overloadFreq}
                onChange={(e) => setDraft({ ...draft, overloadFreq: e.target.value })}
                className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-red-300 focus:border-red-400 outline-none"
              />
            </label>
            <label className="flex items-center gap-2 text-[10px] text-amber-200/80 pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.overloadEnabled}
                onChange={(e) => setDraft({ ...draft, overloadEnabled: e.target.checked })}
                className="accent-amber-500"
              />
              Ativar reinício forçado e gravação do ERRO_02.LOG
            </label>
          </div>
          <label className="block text-[9px] text-amber-200/75">
            Nota do técnico exibida em &quot;man freq&quot;
            <textarea
              rows={3}
              value={draft.overloadHint}
              onChange={(e) => setDraft({ ...draft, overloadHint: e.target.value })}
              className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none resize-y"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-red-900/40 bg-black/45 p-2.5">
            <label className="block text-[9px] text-amber-200/75">
              Tempo antes do reinício (segundos)
              <input
                type="number"
                min={4}
                max={180}
                disabled={draft.overloadPlayUntilEnd}
                value={draft.overloadDurationSec}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    overloadDurationSec: Math.max(4, Math.min(180, Number(e.target.value) || 7)),
                  })
                }
                className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-red-200 focus:border-red-400 outline-none disabled:opacity-40"
              />
            </label>
            <label className="flex items-center gap-2 text-[10px] text-amber-200/80 pt-3 sm:pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.overloadPlayUntilEnd}
                onChange={(e) => setDraft({ ...draft, overloadPlayUntilEnd: e.target.checked })}
                className="accent-red-500"
              />
              Tocar a música inteira até o fim antes de reiniciar
            </label>
          </div>
          <AudioSlotEditor
            label="Música da Frequência de Sobrecarga"
            description={
              draft.overloadPlayUntilEnd
                ? 'Toca seu arquivo inteiro até o fim e dispara a queda/reinício automático.'
                : `Toca seu arquivo por ${draft.overloadDurationSec}s antes da queda e reinício automático.`
            }
            value={draft.stationAudio.overload}
            userId={userId}
            previewId="slot_overload"
            activePreviewId={activePreviewId}
            onPreviewStateChange={setActivePreviewId}
            onChange={(next) => {
              const updated = {
                ...draft,
                stationAudio: { ...draft.stationAudio, overload: next },
              };
              setDraft(updated);
              void persistDraft(
                updated,
                next ? 'Música de sobrecarga atualizada!' : 'Sobrecarga voltou para o áudio padrão.'
              );
            }}
          />
        </div>
      )}

      {activeTab === 'secret' && (
        <div className="space-y-3">
          {SECRET_KEYS.map((sKey) => {
            const entry = draft.secretBroadcasts[sKey];
            const displayFreq = `${sKey.slice(0, 2)}.${sKey.slice(2)}`;
            return (
              <div key={sKey} className="border border-amber-900/40 bg-black/40 p-3 space-y-2">
                <div className="text-[10px] font-bold text-amber-300 uppercase tracking-widest">
                  Frequência {displayFreq}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <input
                    value={entry.label}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        secretBroadcasts: {
                          ...draft.secretBroadcasts,
                          [sKey]: { ...entry, label: e.target.value },
                        },
                      })
                    }
                    className="md:col-span-2 bg-black border border-amber-900/50 px-2 py-1 text-[10px] text-green-300 outline-none"
                    placeholder="Rótulo da portadora"
                  />
                  <input
                    value={entry.morseText}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        secretBroadcasts: {
                          ...draft.secretBroadcasts,
                          [sKey]: { ...entry, morseText: e.target.value.toUpperCase() },
                        },
                      })
                    }
                    className="bg-black border border-amber-900/50 px-2 py-1 text-[10px] text-amber-300 outline-none uppercase"
                    placeholder="Morse (ex.: EDEN)"
                  />
                </div>
                <textarea
                  rows={2}
                  value={entry.lines.join('\n')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      secretBroadcasts: {
                        ...draft.secretBroadcasts,
                        [sKey]: { ...entry, lines: e.target.value.split('\n') },
                      },
                    })
                  }
                  className="w-full bg-black border border-amber-900/50 px-2 py-1 text-[10px] text-green-300 outline-none resize-y"
                />
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'extras' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-amber-900/45 bg-black/45 p-3">
            <div>
              <div className="text-[10px] font-bold text-amber-300 uppercase tracking-widest">
                Frequências Personalizadas ({draft.customStations.length})
              </div>
              <p className="text-[9px] text-amber-200/65 mt-0.5">
                Crie rádios públicas (que aparecem no mostrador e no comando <code className="text-amber-300">freq</code>) ou frequências secretas descobertas apenas digitando o número.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddCustomStation}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600/25 border border-amber-500/70 text-amber-200 hover:bg-amber-500 hover:text-black text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
            >
              <Plus className="w-3 h-3" />
              Nova Frequência
            </button>
          </div>

          {draft.customStations.length === 0 ? (
            <div className="border border-dashed border-amber-900/50 bg-black/30 p-6 text-center text-[10px] text-amber-200/55">
              Nenhuma rádio extra cadastrada ainda. Clique em <strong className="text-amber-300">Nova Frequência</strong> para criar uma emissora ou portadora secreta.
            </div>
          ) : (
            draft.customStations.map((station) => (
              <div key={station.id} className="border border-amber-800/45 bg-black/45 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-900/40 pb-2">
                  <div className="text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                    {station.frequency || '--'} {station.band} — {station.name || 'Sem nome'}
                    {!station.showInDial && (
                      <span className="ml-2 px-1.5 py-0.5 border border-red-800/70 text-red-300 text-[8px]">
                        OCULTA
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemoveCustomStation(station)}
                    className="flex items-center gap-1 px-2 py-1 border border-red-900/60 text-red-400 hover:border-red-400 text-[8px] font-bold uppercase cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                    Remover
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <label className="sm:col-span-3 block text-[9px] text-amber-200/75">
                    Frequência (ex.: 105.3)
                    <input
                      value={station.frequency}
                      onChange={(e) => handleUpdateCustomStation(station.id, { frequency: e.target.value })}
                      className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none"
                    />
                  </label>
                  <label className="sm:col-span-2 block text-[9px] text-amber-200/75">
                    Faixa
                    <select
                      value={station.band}
                      onChange={(e) =>
                        handleUpdateCustomStation(station.id, { band: e.target.value as RadioBand })
                      }
                      className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-amber-300 focus:border-amber-400 outline-none"
                    >
                      {RADIO_BANDS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sm:col-span-5 block text-[9px] text-amber-200/75">
                    Nome da rádio
                    <input
                      value={station.name}
                      onChange={(e) => handleUpdateCustomStation(station.id, { name: e.target.value })}
                      className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none"
                    />
                  </label>
                  <label className="sm:col-span-2 block text-[9px] text-amber-200/75">
                    Tom
                    <select
                      value={station.tone}
                      onChange={(e) =>
                        handleUpdateCustomStation(station.id, {
                          tone: e.target.value as 'normal' | 'success' | 'error',
                        })
                      }
                      className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none"
                    >
                      <option value="normal">Normal</option>
                      <option value="success">Destaque</option>
                      <option value="error">Alerta</option>
                    </select>
                  </label>
                </div>

                <label className="block text-[9px] text-amber-200/75">
                  Linhas exibidas no terminal (uma por linha)
                  <textarea
                    rows={2}
                    value={station.lines.join('\n')}
                    onChange={(e) =>
                      handleUpdateCustomStation(station.id, { lines: e.target.value.split('\n') })
                    }
                    className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-amber-400 outline-none resize-y"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="block text-[9px] text-amber-200/75">
                    Código Morse opcional (CW)
                    <input
                      value={station.morseText || ''}
                      onChange={(e) =>
                        handleUpdateCustomStation(station.id, { morseText: e.target.value.toUpperCase() })
                      }
                      placeholder="Ex.: TUNEL"
                      className="mt-1 w-full bg-black border border-amber-900/60 px-2 py-1 text-[10px] text-amber-300 uppercase focus:border-amber-400 outline-none"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-[9px] text-amber-200/85 pt-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={station.showInDial}
                      onChange={(e) =>
                        handleUpdateCustomStation(station.id, { showInDial: e.target.checked })
                      }
                      className="accent-amber-500"
                    />
                    Mostrar no mostrador e em &quot;freq&quot;
                  </label>
                  <label className="flex items-center gap-2 text-[9px] text-amber-200/85 pt-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(station.loopAudio)}
                      onChange={(e) =>
                        handleUpdateCustomStation(station.id, { loopAudio: e.target.checked })
                      }
                      className="accent-amber-500"
                    />
                    Repetir áudio em loop
                  </label>
                </div>

                <AudioSlotEditor
                  label={`Áudio de ${station.frequency} ${station.band}`}
                  description="Envie arquivo real (.mp3, .ogg, .wav) ou link direto. Se deixar vazio e preencher Morse, o CW toca automaticamente."
                  value={station.audio}
                  userId={userId}
                  previewId={`custom_${station.id}`}
                  activePreviewId={activePreviewId}
                  onPreviewStateChange={setActivePreviewId}
                  onChange={(next) => {
                    const updated: StationRadioConfig = {
                      ...draft,
                      customStations: draft.customStations.map((s) =>
                        s.id === station.id ? { ...s, audio: next } : s
                      ),
                    };
                    setDraft(updated);
                    void persistDraft(
                      updated,
                      next
                        ? `Áudio aplicado em ${station.frequency} ${station.band}!`
                        : `Áudio removido de ${station.frequency} ${station.band}.`
                    );
                  }}
                />
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'live' && (
        <div className="border border-red-900/55 bg-red-950/10 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold text-red-300 uppercase tracking-widest flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" />
                Transmissão Ao Vivo para Jogadores Online
              </div>
              <p className="text-[9px] text-amber-200/65 mt-0.5">
                Envia um aviso instantâneo na tela de todos os terminais conectados agora, com efeito glitch e áudio opcional. Não dispara alertas antigos para quem abrir o site depois.
              </p>
            </div>
            {activeLiveBroadcast?.active && (
              <span className="px-2 py-0.5 border border-red-400 bg-red-950/50 text-red-200 text-[8px] font-bold uppercase animate-pulse">
                No ar: {activeLiveBroadcast.title}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="sm:col-span-2 block text-[9px] text-amber-200/75">
              Título do aviso
              <input
                value={liveTitle}
                onChange={(e) => setLiveTitle(e.target.value)}
                placeholder="Ex.: INTERCEPTAÇÃO NO TÚNEL SUL"
                className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-red-400 outline-none"
              />
            </label>
            <label className="block text-[9px] text-amber-200/75">
              Severidade visual
              <select
                value={liveSeverity}
                onChange={(e) => setLiveSeverity(e.target.value as 'info' | 'warning' | 'critical')}
                className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-amber-300 focus:border-red-400 outline-none"
              >
                <option value="info">Informativo (Verde)</option>
                <option value="warning">Alerta (Âmbar)</option>
                <option value="critical">Crítico (Vermelho)</option>
              </select>
            </label>
          </div>

          <label className="block text-[9px] text-amber-200/75">
            Mensagem da transmissão
            <textarea
              rows={3}
              value={liveMessage}
              onChange={(e) => setLiveMessage(e.target.value)}
              placeholder="Escreva a mensagem que aparecerá no aviso e no histórico do terminal..."
              className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-red-400 outline-none resize-y"
            />
          </label>

          <label className="flex items-center gap-2 text-[10px] text-amber-200/85 cursor-pointer">
            <input
              type="checkbox"
              checked={liveGlitch}
              onChange={(e) => setLiveGlitch(e.target.checked)}
              className="accent-red-500"
            />
            Acionar pulso visual de glitch + som de interferência na tela ao receber
          </label>

          <AudioSlotEditor
            label="Áudio opcional da transmissão ao vivo"
            description="Se anexado, tocará automaticamente nos terminais que estiverem online no momento do disparo."
            value={liveAudio}
            userId={userId}
            previewId="slot_live_broadcast"
            activePreviewId={activePreviewId}
            onPreviewStateChange={setActivePreviewId}
            onChange={(next) => setLiveAudio(next)}
          />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={liveSending}
              onClick={() => void handleSendLiveBroadcast()}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-red-600 text-black hover:bg-red-500 disabled:opacity-50 text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              <Send className="w-3 h-3" />
              {liveSending ? 'Transmitindo...' : 'Disparar Transmissão Agora'}
            </button>
            <button
              type="button"
              disabled={liveSending}
              onClick={() => void handleStopLiveBroadcast()}
              className="flex items-center gap-1.5 px-3 py-2 border border-amber-700/70 text-amber-300 hover:border-amber-400 disabled:opacity-50 text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              <XCircle className="w-3 h-3" />
              Encerrar Aviso Ativo
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
