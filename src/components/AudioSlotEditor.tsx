import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Link2, Music, Play, Square, Trash2, Upload } from 'lucide-react';
import {
  deleteAudioAsset,
  formatFileSize,
  resolveAudioSourceUrl,
  uploadAudioAsset,
  type AudioAssetRef,
} from '../utils/audioAssetStore';
import { playCustomRadioAudio, stopActiveRadio } from '../utils/soundEngine';

interface AudioSlotEditorProps {
  label: string;
  description: string;
  value?: AudioAssetRef | null;
  userId: string;
  onChange: (next: AudioAssetRef | null) => void;
  onPreviewStateChange?: (id: string | null) => void;
  previewId: string;
  activePreviewId: string | null;
}

export const AudioSlotEditor: React.FC<AudioSlotEditorProps> = ({
  label,
  description,
  value,
  userId,
  onChange,
  onPreviewStateChange,
  previewId,
  activePreviewId,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [urlDraft, setUrlDraft] = useState(value?.sourceType === 'url' ? value.url || '' : '');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const previewTokenRef = useRef(0);

  const isPreviewing = activePreviewId === previewId;

  useEffect(() => {
    return () => {
      previewTokenRef.current += 1;
    };
  }, []);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setUploading(true);
    setProgress({ current: 0, total: 1 });
    try {
      // Remove previous uploaded asset if replacing
      if (value?.sourceType === 'upload' && value.assetId) {
        void deleteAudioAsset(value.assetId);
      }
      const uploaded = await uploadAudioAsset(file, userId, (current, total) => {
        setProgress({ current, total });
      });
      setUrlDraft('');
      onChange(uploaded);
    } catch (err: any) {
      setError(err?.message || 'Falha ao enviar arquivo de áudio.');
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      setError('Cole um link direto válido (.mp3, .ogg, .wav, .m4a).');
      return;
    }
    if (!/^https?:\/\//i.test(trimmed)) {
      setError('O link deve começar com https:// ou http://');
      return;
    }
    setError(null);
    if (value?.sourceType === 'upload' && value.assetId) {
      void deleteAudioAsset(value.assetId);
    }
    onChange({
      sourceType: 'url',
      url: trimmed,
      fileName: trimmed.split('/').pop()?.split('?')[0] || 'Link externo',
    });
  };

  const handleRemove = () => {
    previewTokenRef.current += 1;
    if (isPreviewing) {
      stopActiveRadio();
      onPreviewStateChange?.(null);
    }
    if (value?.sourceType === 'upload' && value.assetId) {
      void deleteAudioAsset(value.assetId);
    }
    setUrlDraft('');
    setError(null);
    onChange(null);
  };

  const handleTogglePreview = async () => {
    if (isPreviewing || loadingPreview) {
      previewTokenRef.current += 1;
      stopActiveRadio();
      setLoadingPreview(false);
      onPreviewStateChange?.(null);
      return;
    }
    if (!value) return;
    const token = ++previewTokenRef.current;
    setError(null);
    setLoadingPreview(true);
    try {
      const url = await resolveAudioSourceUrl(value);
      if (previewTokenRef.current !== token) return;
      if (!url) {
        setError('Não foi possível carregar este áudio para prévia.');
        return;
      }
      onPreviewStateChange?.(previewId);
      playCustomRadioAudio(url, {
        onEnded: () => {
          if (previewTokenRef.current === token) onPreviewStateChange?.(null);
        },
        onError: () => {
          if (previewTokenRef.current === token) {
            setError('Navegador não conseguiu reproduzir este arquivo ou link.');
            onPreviewStateChange?.(null);
          }
        },
      });
    } finally {
      if (previewTokenRef.current === token) {
        setLoadingPreview(false);
      }
    }
  };

  const pct =
    progress && progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;

  return (
    <div className="border border-amber-900/45 bg-black/55 p-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[9px] font-bold text-amber-200 uppercase tracking-wider">
            <Music className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">{label}</span>
          </div>
          <p className="text-[8px] text-amber-200/55 mt-0.5">{description}</p>
        </div>

        <span
          className={`px-1.5 py-0.5 border text-[8px] font-bold uppercase tracking-wider shrink-0 ${
            value
              ? 'border-green-600/70 bg-green-950/30 text-green-300'
              : 'border-amber-900/50 text-amber-400/60'
          }`}
        >
          {value
            ? value.sourceType === 'upload'
              ? `ARQUIVO${value.sizeBytes ? ` • ${formatFileSize(value.sizeBytes)}` : ''}`
              : 'LINK EXTERNO'
            : 'SOM PADRÃO'}
        </span>
      </div>

      {value && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-green-900/50 bg-green-950/15 px-2 py-1.5">
          <span className="text-[9px] text-green-300 truncate min-w-0 flex-1">
            {value.fileName || value.url || 'Áudio personalizado'}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={loadingPreview}
              onClick={() => void handleTogglePreview()}
              className="flex items-center gap-1 px-2 py-1 border border-green-700/70 text-green-300 hover:bg-green-900 hover:text-black text-[8px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              {isPreviewing ? <Square className="w-2.5 h-2.5 fill-current" /> : <Play className="w-2.5 h-2.5" />}
              {loadingPreview ? '...' : isPreviewing ? 'Parar' : 'Testar'}
            </button>
            <button
              type="button"
              onClick={handleRemove}
              aria-label="Remover áudio personalizado"
              className="p-1 border border-red-900/60 text-red-400 hover:border-red-400 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Upload + Direct URL controls */}
      <div className="flex flex-col sm:flex-row gap-1.5">
        <input
          ref={inputRef}
          type="file"
          accept="audio/*,.mp3,.ogg,.wav,.m4a,.webm,.aac,.flac"
          className="hidden"
          onChange={handleUploadFile}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 border border-amber-600/70 bg-amber-950/25 text-amber-200 hover:bg-amber-500 hover:text-black disabled:opacity-50 text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
        >
          <Upload className="w-3 h-3" />
          {uploading ? `Enviando ${pct}%` : 'Enviar arquivo'}
        </button>

        <div className="flex flex-1 min-w-0 gap-1">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="Ou cole URL direta (.mp3 / .ogg / .wav)"
            className="flex-1 min-w-0 bg-black border border-amber-900/55 px-2 py-1 text-[9px] text-green-300 placeholder:text-amber-200/35 focus:border-amber-400 outline-none"
          />
          <button
            type="button"
            onClick={handleApplyUrl}
            className="flex items-center gap-1 px-2 py-1 border border-amber-800/70 text-amber-300 hover:border-amber-400 text-[8px] font-bold uppercase cursor-pointer shrink-0"
          >
            <Link2 className="w-2.5 h-2.5" />
            Usar
          </button>
        </div>
      </div>

      {uploading && progress && (
        <div className="w-full h-1.5 bg-amber-950/60 border border-amber-900/50 overflow-hidden">
          <div
            className="h-full bg-amber-400 transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {error && (
        <div className="text-[9px] text-red-400 font-bold">{error}</div>
      )}
    </div>
  );
};
