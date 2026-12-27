import * as React from 'react';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Disc,
  FileText,
  Folder,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LockOpen,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { AdminFileItem } from './AdminFileManager';
import type { FloppyDiskDef, FloppyDiskFile } from '../utils/floppyDiskConfig';
import {
  playClick,
  playError,
  playFloppyEject,
  playFloppyInsert,
  playSuccess,
} from '../utils/soundEngine';

interface PlayerFilesPanelProps {
  files: AdminFileItem[];
  disks: FloppyDiskDef[];
  unlockedDiskIds: string[];
  ejectedDiskIds: string[];
  seenDiskFileIds: string[];
  unlockedFileIds: string[];
  onInsertDriverCode: (rawCode: string) => {
    ok: boolean;
    alreadyMounted?: boolean;
    reinserted?: boolean;
    disk?: FloppyDiskDef;
    message: string;
  };
  onEjectDisk: (disk: FloppyDiskDef) => void;
  onReinsertDisk: (disk: FloppyDiskDef) => void;
  onOpenFile: (item: AdminFileItem, wasUnlocked?: boolean) => void;
  onOpenDiskFile: (disk: FloppyDiskDef, diskFile: FloppyDiskFile) => void;
  onUnlockFile: (fileId: string) => void;
  onSolveEnigmaInTerminal?: (fileName: string) => void;
}

type FilterMode = 'all' | 'folders' | 'enigmas' | 'locked';

const getFileTag = (item: AdminFileItem): string => {
  if (item.type === 'folder') return '<DIR>';
  if (item.isEnigma) return 'ENIGMA';
  if (item.content?.startsWith('[IMAGE_DATA]')) return 'IMG';
  const ext = item.name.includes('.') ? item.name.split('.').pop()?.toUpperCase() : '';
  return ext ? ext.slice(0, 6) : 'TXT';
};

export const PlayerFilesPanel: React.FC<PlayerFilesPanelProps> = ({
  files,
  disks,
  unlockedDiskIds,
  ejectedDiskIds,
  seenDiskFileIds,
  unlockedFileIds,
  onInsertDriverCode,
  onEjectDisk,
  onReinsertDisk,
  onOpenFile,
  onOpenDiskFile,
  onUnlockFile,
  onSolveEnigmaInTerminal,
}) => {
  const [driverCode, setDriverCode] = useState('');
  const [driveStatus, setDriveStatus] = useState<{
    text: string;
    tone: 'success' | 'error' | 'info';
  } | null>(null);
  const [activeDiskId, setActiveDiskId] = useState<string | null>(() => {
    const firstMounted = unlockedDiskIds.find((id) => !ejectedDiskIds.includes(id));
    return firstMounted || null;
  });
  const [justMountedId, setJustMountedId] = useState<string | null>(null);

  // Read-only explorer state
  const [currentFolderId, setCurrentFolderId] = useState<string>('root');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [pendingUnlockItem, setPendingUnlockItem] = useState<AdminFileItem | null>(null);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const codeInputRef = useRef<HTMLInputElement>(null);

  const flashDiskMounted = (diskId: string) => {
    setJustMountedId(diskId);
    window.setTimeout(() => {
      setJustMountedId((curr) => (curr === diskId ? null : curr));
    }, 900);
  };

  const countUnreadInDisk = (disk: FloppyDiskDef): number => {
    if (!unlockedDiskIds.includes(disk.id)) return 0;
    return disk.files.filter((df) => !seenDiskFileIds.includes(`${disk.id}:${df.id}`)).length;
  };

  const diskGrantedFileIds = useMemo(() => {
    const set = new Set<string>();
    disks.forEach((d) => {
      if (unlockedDiskIds.includes(d.id)) {
        (d.unlockFileIds || []).forEach((id) => set.add(id));
      }
    });
    return set;
  }, [disks, unlockedDiskIds]);

  const isVisibleToPlayer = (item: AdminFileItem): boolean => {
    // Preserve hidden dot-files for the terminal's `ls -a` discovery unless explicitly granted by a floppy disk.
    if (item.name.startsWith('.') && !diskGrantedFileIds.has(item.id) && !unlockedFileIds.includes(item.id)) {
      return false;
    }
    return true;
  };

  const folderMap = useMemo(() => {
    const map = new Map<string, AdminFileItem>();
    files.forEach((f) => {
      if (f.type === 'folder') map.set(f.id, f);
    });
    return map;
  }, [files]);

  const breadcrumbFolders = useMemo(() => {
    const list: AdminFileItem[] = [];
    let cursor = currentFolderId;
    const guard = new Set<string>();
    while (cursor && cursor !== 'root' && !guard.has(cursor)) {
      guard.add(cursor);
      const folder = folderMap.get(cursor);
      if (!folder) break;
      list.unshift(folder);
      cursor = folder.parentId;
    }
    return list;
  }, [currentFolderId, folderMap]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? files.filter((f) => {
          if (!isVisibleToPlayer(f)) return false;
          // Also exclude children of hidden dot-folders unless unlocked via disk
          let p = f.parentId;
          const guard = new Set<string>();
          while (p && p !== 'root' && !guard.has(p)) {
            guard.add(p);
            const parent = folderMap.get(p);
            if (!parent) break;
            if (!isVisibleToPlayer(parent)) return false;
            p = parent.parentId;
          }
          return f.name.toLowerCase().includes(q);
        })
      : files.filter((f) => f.parentId === currentFolderId && isVisibleToPlayer(f));

    return base
      .filter((item) => {
        if (filterMode === 'folders') return item.type === 'folder';
        if (filterMode === 'enigmas') return item.type === 'file' && Boolean(item.isEnigma);
        if (filterMode === 'locked') return Boolean(item.password);
        return true;
      })
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name, 'pt-BR', { numeric: true });
      });
  }, [files, currentFolderId, searchQuery, filterMode, diskGrantedFileIds, unlockedFileIds, folderMap]);

  const mountedCount = useMemo(
    () =>
      disks.filter((d) => unlockedDiskIds.includes(d.id) && !ejectedDiskIds.includes(d.id)).length,
    [disks, unlockedDiskIds, ejectedDiskIds]
  );

  const selectedMountedDisk = useMemo(() => {
    if (!activeDiskId) return null;
    const found = disks.find(
      (d) =>
        d.id === activeDiskId &&
        unlockedDiskIds.includes(d.id) &&
        !ejectedDiskIds.includes(d.id)
    );
    return found || null;
  }, [activeDiskId, disks, unlockedDiskIds, ejectedDiskIds]);

  const handleMountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = driverCode.trim();
    if (!trimmed) {
      setDriveStatus({ text: 'Digite um código de driver válido.', tone: 'error' });
      playError();
      return;
    }
    const result = onInsertDriverCode(trimmed);
    if (result.ok) {
      setDriverCode('');
      setDriveStatus({
        text: result.message,
        tone: result.alreadyMounted && !result.reinserted ? 'info' : 'success',
      });
      if (result.disk) {
        setActiveDiskId(result.disk.id);
        if (!result.alreadyMounted || result.reinserted) {
          flashDiskMounted(result.disk.id);
        }
      }
      if (result.alreadyMounted && !result.reinserted) {
        playClick();
      } else {
        playFloppyInsert();
      }
    } else {
      setDriveStatus({ text: result.message, tone: 'error' });
      playError();
    }
  };

  const handleActivateItem = (item: AdminFileItem) => {
    const isProtected = Boolean(item.password);
    const isUnlocked =
      !isProtected || unlockedFileIds.includes(item.id) || diskGrantedFileIds.has(item.id);

    if (!isUnlocked) {
      playClick();
      setPendingUnlockItem(item);
      setPasswordDraft('');
      setPasswordError(null);
      return;
    }

    playClick();
    if (item.type === 'folder') {
      setCurrentFolderId(item.id);
      setSearchQuery('');
    } else {
      onOpenFile(item, isProtected && isUnlocked);
    }
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUnlockItem) return;
    if (passwordDraft === pendingUnlockItem.password) {
      playSuccess();
      onUnlockFile(pendingUnlockItem.id);
      const target = pendingUnlockItem;
      setPendingUnlockItem(null);
      setPasswordDraft('');
      setPasswordError(null);
      if (target.type === 'folder') {
        setCurrentFolderId(target.id);
        setSearchQuery('');
      } else {
        onOpenFile(target, true);
      }
    } else {
      playError();
      setPasswordError('Senha incorreta. Verifique as pistas nos registros.');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 sm:p-5">
      <div className="w-full max-w-5xl mx-auto space-y-5">
        {/* Header strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-green-900/70 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 border border-green-700/80 bg-green-950/25 flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4 text-green-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-bold tracking-[0.18em] uppercase text-green-300 truncate">
                Arquivos &amp; Unidades de Disquete
              </h2>
              <p className="text-[9px] sm:text-[10px] text-green-500/70 uppercase tracking-widest truncate">
                Acesso somente leitura // Insira códigos de driver para montar discos
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[9px] uppercase tracking-widest text-green-400/90 border border-green-900/70 bg-black/50 px-2.5 py-1.5 self-start sm:self-auto shrink-0">
            <Disc className={`w-3.5 h-3.5 ${mountedCount > 0 ? 'text-green-400' : 'text-green-800'}`} />
            <span>
              {mountedCount}/{disks.length} disco(s) montado(s)
            </span>
          </div>
        </div>

        {/* Floppy Drive Bay Section */}
        <section className="border border-green-800/80 bg-[#030904] p-3 sm:p-4 space-y-3.5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-green-900/50 pb-3">
            <div className="space-y-1 min-w-0">
              <div className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-green-300 flex items-center gap-2">
                <Disc className="w-3.5 h-3.5 text-green-400 shrink-0" />
                Leitor de Disquetes (Drivers)
              </div>
              <p className="text-[9px] sm:text-[10px] text-green-500/75 leading-relaxed">
                Encontrou um par ou código numérico nos registros de erro? Digite abaixo para inserir o disquete correspondente.
              </p>
            </div>

            <form onSubmit={handleMountSubmit} className="flex items-center gap-2 w-full md:w-auto shrink-0">
              <input
                ref={codeInputRef}
                type="text"
                value={driverCode}
                onChange={(e) => setDriverCode(e.target.value)}
                placeholder="Código do driver..."
                aria-label="Código do driver"
                className="flex-1 md:w-44 min-h-[40px] bg-black border border-green-800 focus:border-green-400 px-3 py-1.5 text-xs font-mono text-green-200 placeholder:text-green-800 uppercase tracking-widest outline-none"
              />
              <button
                type="submit"
                className="min-h-[40px] px-3.5 py-1.5 bg-green-900/90 hover:bg-green-400 text-black text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Inserir</span>
              </button>
            </form>
          </div>

          {driveStatus && (
            <div
              className={`px-3 py-2 border text-[10px] tracking-wide flex items-center justify-between gap-2 ${
                driveStatus.tone === 'success'
                  ? 'border-green-600/80 bg-green-950/30 text-green-200'
                  : driveStatus.tone === 'error'
                  ? 'border-red-700/80 bg-red-950/25 text-red-300'
                  : 'border-amber-700/70 bg-amber-950/20 text-amber-200'
              }`}
            >
              <span>{driveStatus.text}</span>
              <button
                type="button"
                onClick={() => setDriveStatus(null)}
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                aria-label="Fechar aviso"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Drive slots grid */}
          {disks.length === 0 ? (
            <div className="border border-dashed border-green-900/60 p-4 text-center text-[10px] text-green-600 uppercase tracking-widest">
              Nenhuma baia de disquete configurada no sistema.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {disks.map((disk) => {
                const isDiscovered = unlockedDiskIds.includes(disk.id);
                const isEjected = isDiscovered && ejectedDiskIds.includes(disk.id);
                const isMounted = isDiscovered && !isEjected;
                const isSelected = selectedMountedDisk?.id === disk.id;
                const unreadCount = countUnreadInDisk(disk);
                const reqIds = disk.requiresDiskIds || [];
                const missingReqs = reqIds
                  .filter((rid) => !unlockedDiskIds.includes(rid))
                  .map((rid) => disks.find((d) => d.id === rid)?.driveLabel || rid);
                const reqsReady = !isDiscovered && reqIds.length > 0 && missingReqs.length === 0;
                const isFlashing = justMountedId === disk.id;

                return (
                  <div
                    key={disk.id}
                    className={`border p-3 flex flex-col justify-between gap-2.5 transition-all ${
                      isFlashing
                        ? 'border-green-300 bg-green-900/35'
                        : isMounted
                        ? isSelected
                          ? 'border-green-400 bg-green-950/25'
                          : 'border-green-700/80 bg-black/70 hover:border-green-500'
                        : isEjected
                        ? 'border-amber-800/70 bg-amber-950/10'
                        : reqsReady
                        ? 'border-cyan-700/80 bg-cyan-950/10'
                        : 'border-green-900/55 bg-black/45'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black tracking-widest text-green-300 uppercase flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isMounted
                                ? 'bg-green-400'
                                : isEjected
                                ? 'bg-amber-500/80'
                                : reqsReady
                                ? 'bg-cyan-400/85 animate-pulse'
                                : 'bg-green-950 border border-green-800'
                            }`}
                          />
                          BAIA {disk.driveLabel}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {unreadCount > 0 && (
                            <span className="text-[7px] font-black uppercase px-1.5 py-0.5 border border-amber-500/80 bg-amber-950/40 text-amber-300 tracking-widest">
                              NOVO ({unreadCount})
                            </span>
                          )}
                          <span
                            className={`text-[8px] font-bold uppercase px-1.5 py-0.5 border tracking-widest ${
                              isMounted
                                ? 'border-green-600/80 text-green-300 bg-green-950/40'
                                : isEjected
                                ? 'border-amber-700/80 text-amber-300 bg-amber-950/25'
                                : reqsReady
                                ? 'border-cyan-700/80 text-cyan-300 bg-cyan-950/30'
                                : 'border-green-900 text-green-700'
                            }`}
                          >
                            {isMounted
                              ? 'MONTADO'
                              : isEjected
                              ? 'EJETADO'
                              : reqsReady
                              ? 'PRONTO'
                              : 'VAZIA'}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs font-bold tracking-wider uppercase text-green-200 truncate">
                        {isDiscovered ? disk.label : 'DISCO NÃO INSERIDO'}
                      </div>

                      {/* Tactile 1977 floppy slot graphic */}
                      <div className="h-2.5 bg-[#010402] border border-green-900/70 flex items-center px-1">
                        <div
                          className={`h-0.5 transition-all ${
                            isMounted
                              ? 'w-full bg-green-500/80'
                              : isEjected
                              ? 'w-2/5 bg-amber-500/60'
                              : reqsReady
                              ? 'w-3/5 bg-cyan-500/50'
                              : 'w-full bg-green-950'
                          }`}
                        />
                      </div>

                      {!isDiscovered && missingReqs.length > 0 && (
                        <p className="text-[8px] uppercase tracking-wider text-amber-400/85">
                          Requer baia(s): {missingReqs.join(' + ')}
                        </p>
                      )}

                      {disk.hint && (
                        <p className="text-[9px] text-green-500/70 leading-relaxed">
                          {disk.hint}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                      <span className="text-[8px] uppercase tracking-widest text-green-600">
                        {isDiscovered ? `${disk.files.length} arquivo(s)` : 'Aguardando driver'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {isMounted ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                playFloppyEject();
                                if (activeDiskId === disk.id) setActiveDiskId(null);
                                onEjectDisk(disk);
                                setDriveStatus({
                                  text: `Unidade ${disk.driveLabel} (${disk.label}) ejetada. Clique em REINSERIR quando quiser montar novamente.`,
                                  tone: 'info',
                                });
                              }}
                              className="px-2 py-1 border border-green-900 hover:border-amber-600 text-green-500 hover:text-amber-300 text-[9px] uppercase tracking-widest cursor-pointer transition-colors"
                              title="Ejetar disquete"
                            >
                              Ejetar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                playClick();
                                setActiveDiskId(isSelected ? null : disk.id);
                              }}
                              className={`px-2.5 py-1 border text-[9px] font-bold uppercase tracking-widest cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-green-400 text-black border-green-300'
                                  : 'border-green-700 text-green-300 hover:bg-green-900/40'
                              }`}
                            >
                              {isSelected ? 'Ocultar' : 'Explorar'}
                            </button>
                          </>
                        ) : isEjected ? (
                          <button
                            type="button"
                            onClick={() => {
                              playFloppyInsert();
                              onReinsertDisk(disk);
                              setActiveDiskId(disk.id);
                              flashDiskMounted(disk.id);
                              setDriveStatus({
                                text: `Unidade ${disk.driveLabel} (${disk.label}) reinserida na baia.`,
                                tone: 'success',
                              });
                            }}
                            className="px-2.5 py-1 border border-amber-600/80 bg-amber-950/30 hover:bg-amber-400 hover:text-black text-amber-200 text-[9px] font-bold uppercase tracking-widest cursor-pointer transition-colors"
                          >
                            Reinserir
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              playClick();
                              codeInputRef.current?.focus();
                            }}
                            className="px-2.5 py-1 border border-green-900 hover:border-green-600 text-green-500 hover:text-green-300 text-[9px] uppercase tracking-widest cursor-pointer transition-colors"
                          >
                            Digitar código
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Selected mounted disk contents */}
          {selectedMountedDisk && (() => {
            const isSealedComboDisk = (selectedMountedDisk.requiresDiskIds || []).length > 0;
            return (
            <div
              className={`space-y-2 ${
                isSealedComboDisk
                  ? 'border border-amber-600/80 bg-amber-950/15 p-3'
                  : 'border-t border-green-800/70 pt-3'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <div
                    className={`text-[10px] font-bold uppercase tracking-[0.18em] ${
                      isSealedComboDisk ? 'text-amber-300' : 'text-green-300'
                    }`}
                  >
                    Conteúdo de {selectedMountedDisk.driveLabel}\ [{selectedMountedDisk.label}]
                  </div>
                  {isSealedComboDisk && (
                    <span className="px-1.5 py-0.5 border border-amber-500/90 bg-amber-950/60 text-amber-200 text-[8px] font-bold uppercase tracking-[0.18em]">
                      ARQUIVO SELADO
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDiskId(null)}
                  className="text-[9px] uppercase text-green-600 hover:text-green-300 flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3 h-3" /> Fechar disco
                </button>
              </div>

              {selectedMountedDisk.files.length === 0 ? (
                <div className="text-[10px] text-green-600 italic py-2">
                  Este disquete não contém arquivos internos.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedMountedDisk.files.map((df) => {
                    const isUnread = !seenDiskFileIds.includes(`${selectedMountedDisk.id}:${df.id}`);
                    return (
                      <button
                        key={df.id}
                        type="button"
                        onClick={() => {
                          playClick();
                          onOpenDiskFile(selectedMountedDisk, df);
                        }}
                        className={`text-left border p-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer group ${
                          isUnread
                            ? 'border-amber-600/80 bg-amber-950/15 hover:border-amber-400'
                            : 'border-green-800/70 bg-black/70 hover:border-green-400 hover:bg-green-950/25'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isUnread ? 'text-amber-300' : 'text-green-400'
                            }`}
                          />
                          <span className="text-xs font-bold text-green-200 group-hover:text-green-100 truncate">
                            {df.name}
                          </span>
                          {isUnread && (
                            <span className="text-[7px] font-black uppercase px-1 py-0.5 border border-amber-500/80 text-amber-300 shrink-0">
                              NOVO
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {df.stamp && df.stamp !== 'none' && (
                            <span className="text-[7px] font-bold uppercase px-1.5 py-0.5 border border-amber-700/70 text-amber-300/90">
                              {df.stamp}
                            </span>
                          )}
                          {df.audio && <Volume2 className="w-3 h-3 text-green-400" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {(selectedMountedDisk.unlockFileIds || []).length > 0 && (
                <div className="pt-1 flex flex-wrap items-center gap-1.5">
                  <span className="text-[8px] uppercase tracking-widest text-green-600">
                    Liberados em C:\PSI:
                  </span>
                  {(selectedMountedDisk.unlockFileIds || []).map((fid) => {
                    const target = files.find((f) => f.id === fid);
                    if (!target) return null;
                    return (
                      <button
                        key={fid}
                        type="button"
                        onClick={() => handleActivateItem(target)}
                        className="px-2 py-0.5 border border-cyan-700/70 bg-cyan-950/25 text-cyan-300 hover:border-cyan-400 text-[9px] font-bold uppercase cursor-pointer"
                      >
                        {target.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            );
          })()}
        </section>

        {/* Inline password unlock prompt */}
        {pendingUnlockItem && (
          <form
            onSubmit={handleUnlockSubmit}
            className="border border-amber-700/80 bg-amber-950/15 p-3 sm:p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[10px] sm:text-xs font-bold uppercase tracking-widest text-amber-300">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Desbloquear "{pendingUnlockItem.name}"</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingUnlockItem(null);
                  setPasswordError(null);
                }}
                className="p-1 text-amber-500 hover:text-amber-200 cursor-pointer"
                aria-label="Cancelar desbloqueio"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {pendingUnlockItem.passwordHint && (
              <p className="text-[10px] text-amber-200/80">
                Pista: {pendingUnlockItem.passwordHint}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                autoFocus
                value={passwordDraft}
                onChange={(e) => setPasswordDraft(e.target.value)}
                placeholder="Digite a senha do arquivo..."
                className="flex-1 min-h-[38px] bg-black border border-amber-700 focus:border-amber-400 px-3 py-1.5 text-xs font-mono text-amber-100 outline-none"
              />
              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 bg-amber-500 hover:bg-amber-400 text-black text-[10px] font-black uppercase tracking-widest cursor-pointer"
              >
                Desbloquear
              </button>
            </div>
            {passwordError && (
              <p className="text-[10px] text-red-400">{passwordError}</p>
            )}
          </form>
        )}

        {/* Read-only System File Explorer (C:\PSI) */}
        <section className="border border-green-900/75 bg-[#020703] overflow-hidden">
          {/* Toolbar */}
          <div className="bg-green-950/30 border-b border-green-900/60 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold uppercase tracking-wider min-w-0">
              {currentFolderId !== 'root' && !searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    const cur = folderMap.get(currentFolderId);
                    setCurrentFolderId(cur?.parentId || 'root');
                  }}
                  className="mr-1.5 p-1 border border-green-800 hover:border-green-400 text-green-400 cursor-pointer"
                  aria-label="Voltar pasta"
                  title="Voltar"
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setCurrentFolderId('root');
                  setSearchQuery('');
                }}
                className="hover:text-green-200 text-green-400 cursor-pointer"
              >
                C:\PSI
              </button>
              {!searchQuery.trim() &&
                breadcrumbFolders.map((folder) => (
                  <React.Fragment key={folder.id}>
                    <ChevronRight className="w-3 h-3 text-green-700 shrink-0" />
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        setCurrentFolderId(folder.id);
                      }}
                      className="hover:text-green-200 text-green-300 truncate max-w-[140px] cursor-pointer"
                    >
                      {folder.name}
                    </button>
                  </React.Fragment>
                ))}
              {searchQuery.trim() && (
                <span className="ml-1.5 text-[9px] text-green-500/80">
                  // Busca: "{searchQuery.trim()}"
                </span>
              )}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3 h-3 text-green-700 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar arquivos..."
                aria-label="Filtrar arquivos"
                className="w-full bg-black border border-green-900 focus:border-green-500 pl-7 pr-7 py-1 text-[10px] text-green-200 placeholder:text-green-800 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-green-600 hover:text-green-300 cursor-pointer"
                  aria-label="Limpar busca"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Filter pills */}
          <div className="px-3 py-1.5 border-b border-green-900/40 flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'folders', label: 'Pastas' },
                { id: 'enigmas', label: 'Enigmas' },
                { id: 'locked', label: 'Com senha' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  playClick();
                  setFilterMode(pill.id);
                }}
                className={`px-2 py-0.5 text-[9px] uppercase tracking-widest border cursor-pointer transition-colors ${
                  filterMode === pill.id
                    ? 'border-green-400 bg-green-900/70 text-black font-bold'
                    : 'border-green-900/70 text-green-500 hover:border-green-600'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Directory listing */}
          <div className="divide-y divide-green-950/80">
            {visibleItems.length === 0 ? (
              <div className="py-10 px-4 text-center text-[10px] text-green-700 uppercase tracking-widest">
                Nenhum item encontrado neste diretório.
              </div>
            ) : (
              visibleItems.map((item) => {
                const isProtected = Boolean(item.password);
                const isUnlocked =
                  isProtected &&
                  (unlockedFileIds.includes(item.id) || diskGrantedFileIds.has(item.id));
                const isImg = item.type === 'file' && item.content?.startsWith('[IMAGE_DATA]');

                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2.5 hover:bg-green-950/25 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleActivateItem(item)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      {item.type === 'folder' ? (
                        <Folder className="w-4 h-4 text-amber-400/90 shrink-0" />
                      ) : isImg ? (
                        <ImageIcon className="w-4 h-4 text-cyan-400/90 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-green-400/90 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-green-200 group-hover:text-green-100 truncate">
                            {item.name}
                          </span>
                          <span className="text-[8px] px-1 py-0.2 border border-green-900 text-green-600 uppercase">
                            {getFileTag(item)}
                          </span>
                          {item.stamp && item.stamp !== 'none' && (
                            <span className="text-[7px] px-1.5 py-0.2 border border-amber-800/80 text-amber-300/90 uppercase font-bold">
                              {item.stamp}
                            </span>
                          )}
                          {item.audio && (
                            <Volume2
                              className="w-3 h-3 text-green-400/85 shrink-0"
                              aria-label="Contém gravação anexa"
                            />
                          )}
                        </div>
                        {item.isEnigma && (
                          <div className="text-[8px] text-cyan-400/80 uppercase tracking-wider flex items-center gap-1 mt-0.5">
                            <Sparkles className="w-2.5 h-2.5" />
                            Enigma{typeof item.enigmaStage === 'number' ? ` #${item.enigmaStage}` : ''}
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isProtected && (
                        <span
                          className={`text-[8px] px-1.5 py-0.5 border uppercase flex items-center gap-1 ${
                            isUnlocked
                              ? 'border-amber-700/70 text-amber-300'
                              : 'border-red-900/80 text-red-400'
                          }`}
                        >
                          {isUnlocked ? (
                            <>
                              <LockOpen className="w-2.5 h-2.5" /> Aberto
                            </>
                          ) : (
                            <>
                              <Lock className="w-2.5 h-2.5" /> Senha
                            </>
                          )}
                        </span>
                      )}
                      {item.type === 'file' && item.isEnigma && onSolveEnigmaInTerminal && (
                        <button
                          type="button"
                          onClick={() => {
                            playClick();
                            onSolveEnigmaInTerminal(item.name);
                          }}
                          className="px-2 py-1 border border-cyan-700/80 text-cyan-300 hover:bg-cyan-500 hover:text-black text-[8px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                        >
                          Responder
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleActivateItem(item)}
                        className="px-2.5 py-1 border border-green-800 hover:border-green-400 hover:bg-green-900/40 text-green-300 text-[9px] font-bold uppercase tracking-widest cursor-pointer transition-colors"
                      >
                        {item.type === 'folder'
                          ? 'Abrir'
                          : isProtected && !isUnlocked
                          ? 'Senha'
                          : 'Ler'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="bg-green-950/25 border-t border-green-900/50 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[8px] sm:text-[9px] text-green-600 uppercase tracking-widest">
            <span>{visibleItems.length} item(ns) visível(is)</span>
            <span>Somente leitura — arquivos ocultos (.*) permanecem restritos ao terminal</span>
          </div>
        </section>
      </div>
    </div>
  );
};
