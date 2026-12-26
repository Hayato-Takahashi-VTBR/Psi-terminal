import * as React from 'react';
import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Disc,
  FilePlus,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { doc, db, setDoc } from '../firebase';
import {
  DEFAULT_FLOPPY_DISKS_CONFIG,
  FLOPPY_DISKS_COLLECTION,
  FLOPPY_DISKS_DOC_ID,
  normalizeDriverCode,
  type FloppyDiskDef,
  type FloppyDiskFile,
  type FloppyDisksConfig,
} from '../utils/floppyDiskConfig';
import { deleteAudioAsset } from '../utils/audioAssetStore';
import { AudioSlotEditor } from './AudioSlotEditor';
import { FILE_STAMP_OPTIONS, type FileStamp } from './RetroFileViewer';
import type { AdminFileItem } from './AdminFileManager';
import { stopActiveRadio } from '../utils/soundEngine';

interface AdminFloppyPanelProps {
  config: FloppyDisksConfig;
  files: AdminFileItem[];
  userId: string;
  onLog?: (msg: string, type?: 'output' | 'error' | 'success') => void;
}

const makeId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

const cloneConfig = (cfg: FloppyDisksConfig): FloppyDisksConfig => ({
  disks: cfg.disks.map((d) => ({
    ...d,
    requiresDiskIds: [...(d.requiresDiskIds || [])],
    unlockFileIds: [...(d.unlockFileIds || [])],
    files: d.files.map((f) => ({ ...f })),
  })),
});

export const AdminFloppyPanel: React.FC<AdminFloppyPanelProps> = ({
  config,
  files,
  userId,
  onLog,
}) => {
  const [draft, setDraft] = useState<FloppyDisksConfig>(() => cloneConfig(config));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [expandedDiskId, setExpandedDiskId] = useState<string | null>(
    () => config.disks[0]?.id || null
  );
  const [activeAudioPreviewId, setActiveAudioPreviewId] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) {
      setDraft(cloneConfig(config));
    }
  }, [config, dirty]);

  const updateDisk = (diskId: string, patch: Partial<FloppyDiskDef>) => {
    setDirty(true);
    setDraft((prev) => ({
      disks: prev.disks.map((d) => (d.id === diskId ? { ...d, ...patch } : d)),
    }));
  };

  const addDisk = () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const usedLetters = new Set(draft.disks.map((d) => d.driveLabel.replace(':', '').toUpperCase()));
    const nextLetter =
      Array.from(letters).find((ch) => !usedLetters.has(ch)) || `D${draft.disks.length + 1}`;
    const newDisk: FloppyDiskDef = {
      id: makeId('floppy'),
      driveLabel: `${nextLetter}:`,
      label: `DISK_0${draft.disks.length + 1} // EXTRA`,
      code: '',
      hint: '',
      mountMessage: `SETOR ${nextLetter}:\\ MONTADO — Novo disquete reconhecido.`,
      triggerGlitch: false,
      unlockFileIds: [],
      files: [
        {
          id: makeId('dfile'),
          name: 'LEIA_DISCO.TXT',
          stamp: 'none',
          content: '',
        },
      ],
    };
    setDirty(true);
    setDraft((prev) => ({ disks: [...prev.disks, newDisk] }));
    setExpandedDiskId(newDisk.id);
  };

  const removeDisk = (diskId: string) => {
    const target = draft.disks.find((d) => d.id === diskId);
    if (target) {
      target.files.forEach((f) => {
        if (f.audio?.sourceType === 'upload' && f.audio.assetId) {
          void deleteAudioAsset(f.audio.assetId);
        }
      });
    }
    if (activeAudioPreviewId) {
      stopActiveRadio();
      setActiveAudioPreviewId(null);
    }
    setDirty(true);
    setDraft((prev) => ({ disks: prev.disks.filter((d) => d.id !== diskId) }));
    if (expandedDiskId === diskId) setExpandedDiskId(null);
  };

  const addDiskFile = (diskId: string) => {
    setDirty(true);
    setDraft((prev) => ({
      disks: prev.disks.map((d) =>
        d.id === diskId
          ? {
              ...d,
              files: [
                ...d.files,
                {
                  id: makeId('dfile'),
                  name: `REGISTRO_${d.files.length + 1}.TXT`,
                  stamp: 'none',
                  content: '',
                },
              ],
            }
          : d
      ),
    }));
  };

  const updateDiskFile = (
    diskId: string,
    fileId: string,
    patch: Partial<FloppyDiskFile>
  ) => {
    setDirty(true);
    setDraft((prev) => ({
      disks: prev.disks.map((d) =>
        d.id === diskId
          ? {
              ...d,
              files: d.files.map((f) => (f.id === fileId ? { ...f, ...patch } : f)),
            }
          : d
      ),
    }));
  };

  const removeDiskFile = (diskId: string, fileId: string) => {
    const disk = draft.disks.find((d) => d.id === diskId);
    const target = disk?.files.find((f) => f.id === fileId);
    if (target?.audio?.sourceType === 'upload' && target.audio.assetId) {
      void deleteAudioAsset(target.audio.assetId);
    }
    if (activeAudioPreviewId === `disk_${diskId}_${fileId}`) {
      stopActiveRadio();
      setActiveAudioPreviewId(null);
    }
    setDirty(true);
    setDraft((prev) => ({
      disks: prev.disks.map((d) =>
        d.id === diskId ? { ...d, files: d.files.filter((f) => f.id !== fileId) } : d
      ),
    }));
  };

  const toggleLinkedFile = (diskId: string, fileId: string) => {
    setDirty(true);
    setDraft((prev) => ({
      disks: prev.disks.map((d) => {
        if (d.id !== diskId) return d;
        const current = new Set(d.unlockFileIds || []);
        if (current.has(fileId)) {
          current.delete(fileId);
        } else {
          current.add(fileId);
        }
        return { ...d, unlockFileIds: Array.from(current) };
      }),
    }));
  };

  const toggleRequiredDisk = (diskId: string, reqId: string) => {
    setDirty(true);
    setDraft((prev) => ({
      disks: prev.disks.map((d) => {
        if (d.id !== diskId) return d;
        const current = new Set(d.requiresDiskIds || []);
        if (current.has(reqId)) {
          current.delete(reqId);
        } else {
          current.add(reqId);
        }
        return { ...d, requiresDiskIds: Array.from(current) };
      }),
    }));
  };

  const handleSave = async () => {
    const seenCodes = new Set<string>();
    for (const disk of draft.disks) {
      const normalized = normalizeDriverCode(disk.code);
      if (!normalized) {
        setStatus({
          text: `O disquete "${disk.label || disk.driveLabel}" precisa de um código de driver válido.`,
          type: 'error',
        });
        return;
      }
      if (seenCodes.has(normalized)) {
        setStatus({
          text: `Código de driver duplicado: "${disk.code}". Cada disco precisa de um código único.`,
          type: 'error',
        });
        return;
      }
      seenCodes.add(normalized);
    }

    setSaving(true);
    setStatus(null);
    try {
      const cleaned: FloppyDisksConfig = {
        disks: draft.disks.map((d) => ({
          id: d.id,
          driveLabel: (d.driveLabel.trim().toUpperCase().endsWith(':')
            ? d.driveLabel.trim().toUpperCase()
            : `${d.driveLabel.trim().toUpperCase()}:`
          ).slice(0, 6),
          label: d.label.trim().slice(0, 60) || 'DISQUETE',
          code: d.code.trim(),
          hint: d.hint.trim().slice(0, 220),
          mountMessage:
            d.mountMessage.trim().slice(0, 240) ||
            `${d.driveLabel.trim().toUpperCase()} montado com sucesso.`,
          triggerGlitch: Boolean(d.triggerGlitch),
          requiresDiskIds: d.requiresDiskIds || [],
          unlockFileIds: d.unlockFileIds || [],
          files: d.files.map((f) => ({
            id: f.id,
            name: f.name.trim().slice(0, 80) || 'ARQUIVO.TXT',
            content: f.content,
            stamp: f.stamp && f.stamp !== 'none' ? f.stamp : null,
            audio: f.audio || null,
          })),
        })),
      };
      await setDoc(doc(db, FLOPPY_DISKS_COLLECTION, FLOPPY_DISKS_DOC_ID), cleaned);
      setDirty(false);
      setStatus({ text: 'Configuração de disquetes salva e publicada.', type: 'success' });
      onLog?.(`SISTEMA: ${cleaned.disks.length} disquete(s) sincronizado(s).`, 'success');
    } catch (err: any) {
      setStatus({ text: err?.message || 'Falha ao salvar disquetes.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreDefaults = () => {
    setDirty(true);
    setDraft(cloneConfig(DEFAULT_FLOPPY_DISKS_CONFIG));
    setExpandedDiskId(DEFAULT_FLOPPY_DISKS_CONFIG.disks[0]?.id || null);
    setStatus({
      text: 'Padrões (A: 47 19 / B: 83 05 / C: 47 19 83 05) restaurados no rascunho. Clique em Salvar para publicar.',
      type: 'success',
    });
  };

  const linkableFiles = files.filter((f) => f.password || f.name.startsWith('.'));

  return (
    <section className="border border-amber-700/70 bg-[#0b0702] overflow-hidden">
      {/* Header */}
      <div className="bg-amber-950/35 border-b border-amber-800/60 px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <Disc className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-amber-300 truncate">
              Disquetes &amp; Códigos de Driver
            </h3>
            <p className="text-[9px] text-amber-500/75 uppercase tracking-wider truncate">
              Gerencie os floppy discs inseríveis na aba ARQUIVOS dos jogadores
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dirty && (
            <span className="text-[8px] font-bold uppercase tracking-widest px-2 py-0.5 border border-amber-500 text-amber-300 bg-amber-950/40">
              Não salvo
            </span>
          )}
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="px-2.5 py-1 border border-amber-900 hover:border-amber-600 text-amber-400/90 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Padrões
          </button>
          <button
            type="button"
            onClick={addDisk}
            className="px-2.5 py-1 border border-amber-600/80 hover:bg-amber-500 hover:text-black text-amber-300 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Plus className="w-3 h-3" /> Novo Disquete
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-3 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-[9px] font-black uppercase tracking-widest flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Check className="w-3 h-3" /> {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>

      <div className="p-3 sm:p-4 space-y-3">
        {status && (
          <div
            className={`px-3 py-2 border text-[10px] ${
              status.type === 'success'
                ? 'border-green-700/70 bg-green-950/25 text-green-300'
                : 'border-red-700/70 bg-red-950/25 text-red-300'
            }`}
          >
            {status.text}
          </div>
        )}

        {draft.disks.length === 0 ? (
          <div className="border border-dashed border-amber-900/50 py-8 text-center text-[10px] text-amber-500/70 uppercase tracking-widest">
            Nenhum disquete configurado. Clique em &ldquo;Novo Disquete&rdquo; ou &ldquo;Padrões&rdquo;.
          </div>
        ) : (
          <div className="space-y-2.5">
            {draft.disks.map((disk) => {
              const isOpen = expandedDiskId === disk.id;
              return (
                <div key={disk.id} className="border border-amber-900/60 bg-black/55">
                  <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-amber-950/20">
                    <button
                      type="button"
                      onClick={() => setExpandedDiskId(isOpen ? null : disk.id)}
                      className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <Disc className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-[10px] font-black text-amber-300 uppercase">
                        {disk.driveLabel}
                      </span>
                      <span className="text-xs font-bold text-amber-100 truncate">
                        {disk.label}
                      </span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 border border-amber-800/80 bg-black text-amber-300">
                        {disk.code || 'SEM CÓDIGO'}
                      </span>
                      <span className="text-[8px] text-amber-500/70 uppercase">
                        {disk.files.length} arq.
                      </span>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => removeDisk(disk.id)}
                        className="p-1 border border-red-900/70 text-red-400 hover:bg-red-950/50 cursor-pointer"
                        title="Remover disquete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedDiskId(isOpen ? null : disk.id)}
                        className="p-1 border border-amber-900 text-amber-400 hover:border-amber-500 cursor-pointer"
                        title={isOpen ? 'Recolher' : 'Expandir'}
                      >
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="p-3 space-y-3 border-t border-amber-900/40">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[8px] uppercase text-amber-400/75">
                            Baia / Unidade
                          </label>
                          <input
                            type="text"
                            value={disk.driveLabel}
                            onChange={(e) => updateDisk(disk.id, { driveLabel: e.target.value })}
                            placeholder="A:"
                            className="w-full bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 uppercase outline-none focus:border-amber-400"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[8px] uppercase text-amber-400/75">
                            Nome do disquete
                          </label>
                          <input
                            type="text"
                            value={disk.label}
                            onChange={(e) => updateDisk(disk.id, { label: e.target.value })}
                            className="w-full bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[8px] uppercase text-amber-400/75">
                            Código do driver (espaços ignorados)
                          </label>
                          <input
                            type="text"
                            value={disk.code}
                            onChange={(e) => updateDisk(disk.id, { code: e.target.value })}
                            placeholder="Ex.: 47 19"
                            className="w-full bg-black border border-amber-600 px-2 py-1 text-[10px] font-mono text-amber-200 uppercase outline-none focus:border-amber-300"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[8px] uppercase text-amber-400/75">
                            Dica exibida na baia (não entregue o código)
                          </label>
                          <input
                            type="text"
                            value={disk.hint}
                            onChange={(e) => updateDisk(disk.id, { hint: e.target.value })}
                            className="w-full bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[8px] uppercase text-amber-400/75">
                            Mensagem ao inserir o disco
                          </label>
                          <input
                            type="text"
                            value={disk.mountMessage}
                            onChange={(e) => updateDisk(disk.id, { mountMessage: e.target.value })}
                            className="w-full bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-[9px] uppercase tracking-wider text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(disk.triggerGlitch)}
                          onChange={(e) =>
                            updateDisk(disk.id, { triggerGlitch: e.target.checked })
                          }
                          className="accent-amber-500"
                        />
                        Ativar pulso rápido de interferência ao montar este disquete
                      </label>

                      {draft.disks.length > 1 && (
                        <div className="border border-amber-900/50 bg-amber-950/10 p-2.5 space-y-1.5">
                          <div className="text-[8px] uppercase tracking-wider text-amber-400/80">
                            Exigir outros disquetes antes de aceitar este código (opcional)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {draft.disks
                              .filter((other) => other.id !== disk.id)
                              .map((other) => {
                                const checked = (disk.requiresDiskIds || []).includes(other.id);
                                return (
                                  <button
                                    key={other.id}
                                    type="button"
                                    onClick={() => toggleRequiredDisk(disk.id, other.id)}
                                    className={`px-2 py-0.5 border text-[9px] cursor-pointer transition-colors ${
                                      checked
                                        ? 'border-amber-400 bg-amber-900/40 text-amber-200 font-bold'
                                        : 'border-amber-900/70 text-amber-400/80 hover:border-amber-600'
                                    }`}
                                  >
                                    {other.driveLabel} {other.label}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      {/* Optional linked real files */}
                      {linkableFiles.length > 0 && (
                        <div className="border border-amber-900/50 bg-amber-950/10 p-2.5 space-y-1.5">
                          <div className="text-[8px] uppercase tracking-wider text-amber-400/80">
                            Liberar automaticamente estes arquivos/pastas em C:\PSI (opcional)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {linkableFiles.map((lf) => {
                              const checked = (disk.unlockFileIds || []).includes(lf.id);
                              return (
                                <button
                                  key={lf.id}
                                  type="button"
                                  onClick={() => toggleLinkedFile(disk.id, lf.id)}
                                  className={`px-2 py-0.5 border text-[9px] cursor-pointer transition-colors ${
                                    checked
                                      ? 'border-cyan-400 bg-cyan-950/40 text-cyan-200 font-bold'
                                      : 'border-amber-900/70 text-amber-400/80 hover:border-amber-600'
                                  }`}
                                >
                                  {lf.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Embedded files inside the floppy disk */}
                      <div className="border-t border-amber-900/40 pt-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[9px] font-bold uppercase tracking-widest text-amber-300">
                            Arquivos gravados neste disquete
                          </span>
                          <button
                            type="button"
                            onClick={() => addDiskFile(disk.id)}
                            className="px-2 py-1 border border-amber-700 hover:border-amber-400 text-amber-300 text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                          >
                            <FilePlus className="w-3 h-3" /> Adicionar arquivo
                          </button>
                        </div>

                        {disk.files.map((df) => (
                          <div
                            key={df.id}
                            className="border border-amber-900/50 bg-black/70 p-2.5 space-y-2"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                              <div className="space-y-1 sm:col-span-1">
                                <label className="text-[8px] uppercase text-amber-500/80">
                                  Nome do arquivo
                                </label>
                                <input
                                  type="text"
                                  value={df.name}
                                  onChange={(e) =>
                                    updateDiskFile(disk.id, df.id, { name: e.target.value })
                                  }
                                  className="w-full bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] uppercase text-amber-500/80">
                                  Selo (VISOR.EXE)
                                </label>
                                <select
                                  value={df.stamp || 'none'}
                                  onChange={(e) =>
                                    updateDiskFile(disk.id, df.id, {
                                      stamp: e.target.value as FileStamp,
                                    })
                                  }
                                  className="w-full bg-black border border-amber-800 p-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                                >
                                  {FILE_STAMP_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => removeDiskFile(disk.id, df.id)}
                                  className="px-2 py-1 border border-red-900/70 text-red-400 hover:bg-red-950/40 text-[9px] uppercase flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" /> Remover
                                </button>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="text-[8px] uppercase text-amber-500/80">
                                Conteúdo (aceita trechos ||censurados||)
                              </label>
                              <textarea
                                value={df.content}
                                onChange={(e) =>
                                  updateDiskFile(disk.id, df.id, { content: e.target.value })
                                }
                                rows={4}
                                className="w-full bg-black border border-amber-900 p-2 text-[10px] font-mono text-green-300 outline-none focus:border-amber-400 resize-y"
                              />
                            </div>

                            <AudioSlotEditor
                              label="Gravação anexa (opcional)"
                              description="Toca na barra GRAVAÇÃO ANEXA ao abrir este arquivo no VISOR.EXE."
                              value={df.audio}
                              userId={userId}
                              onChange={(next) =>
                                updateDiskFile(disk.id, df.id, { audio: next })
                              }
                              previewId={`disk_${disk.id}_${df.id}`}
                              activePreviewId={activeAudioPreviewId}
                              onPreviewStateChange={setActiveAudioPreviewId}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
