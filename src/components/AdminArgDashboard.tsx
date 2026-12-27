import * as React from 'react';
import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Disc,
  Download,
  Lock,
  RotateCcw,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { db, deleteDoc, doc } from '../firebase';
import type { AdminFileItem } from './AdminFileManager';
import type { FloppyDiskDef } from '../utils/floppyDiskConfig';

export interface GoldenTicketRecord {
  id: string;
  ticketId: string;
  minecraftNick: string;
  uuid?: string;
  carriage: string;
  seat: string;
  destination: string;
  imageMode: 'head' | 'body' | 'custom';
  issuedDate?: string;
  createdAt?: any;
}

export interface ArgEventRecord {
  type: 'secret' | 'radio' | 'clue' | 'enigma' | 'scan' | 'disk' | 'ram_win' | 'ram_fail';
  label: string;
  atMs: number;
}

export interface RamAttemptRecord {
  outcome: 'win' | 'fail';
  tier: 1 | 2 | 3;
  atMs: number;
  enigmaName?: string | null;
}

export interface ArgProgressRecord {
  id: string;
  uid: string;
  displayName?: string;
  email?: string;
  facadeBreached?: boolean;
  facadeBreachedAt?: any;
  solvedEnigmas: string[];
  solvedEnigmaNames?: string[];
  solvedCount: number;
  unlockedDiskIds?: string[];
  lastSolvedAt?: any;
  lastTicketId?: string;
  lastActivityAt?: any;
  recentEvents?: ArgEventRecord[];
  ramWins?: number;
  ramFails?: number;
  ramAttempts?: RamAttemptRecord[];
  ramLastOutcome?: 'win' | 'fail';
  ramLastAtMs?: number;
}

interface AdminArgDashboardProps {
  tickets: GoldenTicketRecord[];
  argProgress: ArgProgressRecord[];
  files: AdminFileItem[];
  disks?: FloppyDiskDef[];
  onLog?: (msg: string, type?: 'output' | 'error' | 'success') => void;
}

type TabMode = 'tickets' | 'progress' | 'chain' | 'feed';

const formatTimestamp = (value: any): string => {
  if (!value) return '—';
  try {
    const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

const imageModeLabel: Record<string, string> = {
  head: 'Rosto',
  body: 'Corpo',
  custom: 'Arte',
};

export const AdminArgDashboard: React.FC<AdminArgDashboardProps> = ({
  tickets,
  argProgress,
  files,
  disks = [],
  onLog,
}) => {
  const [activeTab, setActiveTab] = useState<TabMode>('tickets');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteTicketId, setConfirmDeleteTicketId] = useState<string | null>(null);
  const [confirmResetUid, setConfirmResetUid] = useState<string | null>(null);

  const enigmaFiles = useMemo(() => {
    return files
      .filter((f) => f.type === 'file' && f.isEnigma)
      .sort((a, b) => {
        const sa = typeof a.enigmaStage === 'number' ? a.enigmaStage : 999;
        const sb = typeof b.enigmaStage === 'number' ? b.enigmaStage : 999;
        if (sa !== sb) return sa - sb;
        return a.name.localeCompare(b.name);
      });
  }, [files]);

  const sortedTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...tickets]
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return tb - ta;
      })
      .filter((t) => {
        if (!q) return true;
        return (
          t.minecraftNick.toLowerCase().includes(q) ||
          t.ticketId.toLowerCase().includes(q) ||
          t.seat.toLowerCase().includes(q)
        );
      });
  }, [tickets, searchQuery]);

  const sortedProgress = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...argProgress]
      .sort((a, b) => {
        if ((b.solvedCount || 0) !== (a.solvedCount || 0)) {
          return (b.solvedCount || 0) - (a.solvedCount || 0);
        }
        const ta = a.lastActivityAt?.toMillis ? a.lastActivityAt.toMillis() : 0;
        const tb = b.lastActivityAt?.toMillis ? b.lastActivityAt.toMillis() : 0;
        return tb - ta;
      })
      .filter((p) => {
        if (!q) return true;
        return (
          (p.displayName || '').toLowerCase().includes(q) ||
          (p.email || '').toLowerCase().includes(q) ||
          (p.lastTicketId || '').toLowerCase().includes(q)
        );
      });
  }, [argProgress, searchQuery]);

  const liveFeed = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const all: Array<ArgEventRecord & { uid: string; player: string }> = [];
    for (const p of argProgress) {
      if (!Array.isArray(p.recentEvents)) continue;
      const player = p.displayName || p.email || p.uid.slice(0, 6);
      for (const ev of p.recentEvents) {
        if (!ev || typeof ev.label !== 'string') continue;
        all.push({
          uid: p.uid,
          player,
          type: ev.type || 'clue',
          label: ev.label,
          atMs: typeof ev.atMs === 'number' ? ev.atMs : 0,
        });
      }
    }
    return all
      .sort((a, b) => b.atMs - a.atMs)
      .filter((item) => {
        if (!q) return true;
        return (
          item.player.toLowerCase().includes(q) ||
          item.label.toLowerCase().includes(q) ||
          item.type.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [argProgress, searchQuery]);

  const stats = useMemo(() => {
    const breachedCount = argProgress.filter((p) => p.facadeBreached).length;
    const totalSolves = argProgress.reduce((acc, p) => acc + (p.solvedEnigmas?.length || 0), 0);
    return {
      tickets: tickets.length,
      breached: breachedCount,
      enigmas: enigmaFiles.length,
      solves: totalSolves,
    };
  }, [tickets, argProgress, enigmaFiles]);

  const handleExportTicketsCsv = () => {
    if (sortedTickets.length === 0) return;
    const header = ['ID', 'Nick_Minecraft', 'Vagao', 'Assento', 'Destino', 'Retrato', 'Data_Emissao'];
    const rows = sortedTickets.map((t) => [
      t.ticketId,
      t.minecraftNick,
      t.carriage,
      t.seat,
      t.destination,
      imageModeLabel[t.imageMode] || t.imageMode,
      t.issuedDate || formatTimestamp(t.createdAt),
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `PSI-bilhetes-eden.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onLog?.('SISTEMA: Lista de bilhetes exportada em CSV.', 'success');
  };

  const handleDeleteTicket = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'tickets', id));
      setConfirmDeleteTicketId(null);
      onLog?.(`SISTEMA: Bilhete ${id} removido.`, 'success');
    } catch (err: any) {
      onLog?.(`ERRO: Falha ao remover bilhete (${err?.message || 'permissão negada'}).`, 'error');
    }
  };

  const handleResetProgress = async (uid: string, name?: string) => {
    try {
      await deleteDoc(doc(db, 'arg_progress', uid));
      setConfirmResetUid(null);
      onLog?.(`SISTEMA: Progresso ARG de "${name || uid}" zerado.`, 'success');
    } catch (err: any) {
      onLog?.(`ERRO: Falha ao zerar progresso (${err?.message || 'permissão negada'}).`, 'error');
    }
  };

  return (
    <div className="lg:col-span-3 space-y-4 bg-amber-950/5 border border-amber-900/40 p-4 sm:p-6 relative overflow-hidden flex flex-col">
      <div className="absolute top-0 left-0 w-1 h-full bg-purple-500/70" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-900/30 pb-3">
        <div>
          <div className="text-xs font-bold tracking-[0.2em] uppercase text-amber-400 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-400" /> Painel ARG &amp; Bilhetes Emitidos
          </div>
          <div className="text-[9px] opacity-55 uppercase tracking-widest mt-1">
            Acompanhe quem gerou passagem para Éden, quem rompeu a fachada e os enigmas resolvidos
          </div>
        </div>
        {activeTab === 'tickets' && sortedTickets.length > 0 && (
          <button
            type="button"
            onClick={handleExportTicketsCsv}
            className="px-3 py-1.5 border border-amber-700 text-amber-300 hover:bg-amber-900/40 text-[9px] font-bold uppercase tracking-widest flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <div className="bg-black/50 border border-amber-900/40 p-3">
          <div className="text-[8px] uppercase tracking-widest opacity-50 flex items-center gap-1">
            <Ticket className="w-3 h-3 text-amber-400" /> Bilhetes
          </div>
          <div className="text-xl font-black text-amber-300 mt-1">{stats.tickets}</div>
        </div>
        <div className="bg-black/50 border border-amber-900/40 p-3">
          <div className="text-[8px] uppercase tracking-widest opacity-50 flex items-center gap-1">
            <Users className="w-3 h-3 text-green-400" /> Fachada Rompida
          </div>
          <div className="text-xl font-black text-green-400 mt-1">{stats.breached}</div>
        </div>
        <div className="bg-black/50 border border-amber-900/40 p-3">
          <div className="text-[8px] uppercase tracking-widest opacity-50 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-purple-400" /> Enigmas Ativos
          </div>
          <div className="text-xl font-black text-purple-300 mt-1">{stats.enigmas}</div>
        </div>
        <div className="bg-black/50 border border-amber-900/40 p-3">
          <div className="text-[8px] uppercase tracking-widest opacity-50 flex items-center gap-1">
            <Trophy className="w-3 h-3 text-cyan-400" /> Resoluções
          </div>
          <div className="text-xl font-black text-cyan-300 mt-1">{stats.solves}</div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['tickets', `Bilhetes (${tickets.length})`],
              ['progress', `Jogadores (${argProgress.length})`],
              ['chain', `Cadeia (${enigmaFiles.length})`],
              ['feed', `Atividade (${liveFeed.length})`],
            ] as Array<[TabMode, string]>
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 text-[9px] font-bold uppercase tracking-widest border transition-all cursor-pointer ${
                activeTab === tab
                  ? 'bg-amber-500 text-black border-amber-300'
                  : 'border-amber-900/60 text-amber-400/80 hover:border-amber-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab !== 'chain' && (
          <div className="relative">
            <Search className="w-3 h-3 text-amber-500/70 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeTab === 'tickets' ? 'Buscar nick, ID ou assento...' : 'Buscar jogador...'}
              className="w-full sm:w-56 bg-black border border-amber-900 pl-7 pr-2.5 py-1.5 text-[10px] outline-none focus:border-amber-500 text-amber-200"
            />
          </div>
        )}
      </div>

      {/* Tab Content */}
      <div className="max-h-[380px] overflow-y-auto custom-scrollbar pr-1 space-y-2">
        {activeTab === 'tickets' &&
          (sortedTickets.length === 0 ? (
            <div className="text-center py-8 border border-dashed border-amber-900/30 text-[10px] opacity-50 uppercase tracking-widest">
              Nenhum bilhete dourado registrado ainda.
            </div>
          ) : (
            sortedTickets.map((t) => (
              <div
                key={t.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border border-amber-900/30 bg-black/45 p-2.5 hover:border-amber-700/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={`https://mc-heads.net/avatar/${encodeURIComponent(t.uuid || t.minecraftNick)}/48`}
                    alt={t.minecraftNick}
                    className="w-9 h-9 border border-amber-700/60 bg-black shrink-0"
                    style={{ imageRendering: 'pixelated' }}
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-amber-200 truncate">{t.minecraftNick}</span>
                      <span className="text-[8px] font-mono px-1.5 py-0.5 border border-amber-700/60 text-amber-400">
                        {t.ticketId}
                      </span>
                    </div>
                    <div className="text-[9px] font-mono opacity-60 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Vagão {t.carriage} • {t.seat}</span>
                      <span>Destino: {t.destination}</span>
                      <span>Retrato: {imageModeLabel[t.imageMode] || t.imageMode}</span>
                      <span>{t.issuedDate || formatTimestamp(t.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  {confirmDeleteTicketId === t.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDeleteTicket(t.id)}
                        className="px-2 py-1 bg-red-600 text-black text-[8px] font-black uppercase cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTicketId(null)}
                        className="px-1.5 py-1 border border-amber-900 text-amber-400 text-[8px] uppercase cursor-pointer"
                      >
                        Não
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTicketId(t.id)}
                      className="p-1.5 border border-red-900/60 text-red-400 hover:bg-red-950/40 cursor-pointer"
                      title="Excluir registro do bilhete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          ))}

        {activeTab === 'progress' &&
          (sortedProgress.length === 0 ? (
            <div className="text-center py-8 border border-dashed border-amber-900/30 text-[10px] opacity-50 uppercase tracking-widest">
              Nenhum jogador com progresso ARG registrado ainda.
            </div>
          ) : (
            sortedProgress.map((p) => {
              const total = Math.max(enigmaFiles.length, 1);
              const pct = Math.min(100, Math.round(((p.solvedEnigmas?.length || 0) / total) * 100));
              return (
                <div
                  key={p.id}
                  className="border border-amber-900/30 bg-black/45 p-3 space-y-2 hover:border-amber-700/60 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-amber-200 truncate">
                          {p.displayName || p.email || p.uid.slice(0, 8)}
                        </span>
                        {p.facadeBreached && (
                          <span className="text-[8px] px-1.5 py-0.5 bg-green-950/50 border border-green-600/60 text-green-300 uppercase">
                            Fachada Rompida
                          </span>
                        )}
                        {p.lastTicketId && (
                          <span className="text-[8px] font-mono px-1.5 py-0.5 border border-amber-800 text-amber-400">
                            {p.lastTicketId}
                          </span>
                        )}
                      </div>
                      <div className="text-[9px] font-mono opacity-55 mt-0.5">
                        Última atividade: {formatTimestamp(p.lastActivityAt)}
                        {p.lastSolvedAt ? ` • Último enigma: ${formatTimestamp(p.lastSolvedAt)}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-mono font-bold text-cyan-300">
                        {p.solvedEnigmas?.length || 0}/{enigmaFiles.length}
                      </span>
                      {confirmResetUid === p.uid ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleResetProgress(p.uid, p.displayName)}
                            className="px-2 py-1 bg-red-600 text-black text-[8px] font-black uppercase cursor-pointer"
                          >
                            Zerar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetUid(null)}
                            className="px-1.5 py-1 border border-amber-900 text-amber-400 text-[8px] uppercase cursor-pointer"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmResetUid(p.uid)}
                          className="p-1.5 border border-amber-900/60 text-amber-400 hover:bg-amber-950/50 cursor-pointer"
                          title="Resetar progresso ARG deste jogador"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-1.5 bg-zinc-900 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-purple-500 to-cyan-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {(p.solvedEnigmaNames?.length || 0) > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {p.solvedEnigmaNames!.map((name) => (
                        <span
                          key={name}
                          className="text-[8px] px-1.5 py-0.5 bg-cyan-950/40 border border-cyan-700/50 text-cyan-300 flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-2.5 h-2.5" /> {name}
                        </span>
                      ))}
                    </div>
                  )}
                  {(p.unlockedDiskIds?.length || 0) > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <span className="text-[8px] text-emerald-400/80 uppercase tracking-wider mr-0.5">
                        Discos ({p.unlockedDiskIds!.length}):
                      </span>
                      {p.unlockedDiskIds!.map((diskId) => {
                        const meta = disks.find((d) => d.id === diskId);
                        return (
                          <span
                            key={diskId}
                            className="text-[8px] px-1.5 py-0.5 bg-emerald-950/35 border border-emerald-700/60 text-emerald-300 flex items-center gap-1"
                          >
                            <Disc className="w-2.5 h-2.5 shrink-0" />
                            {meta ? `${meta.driveLabel} ${meta.label}` : diskId}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          ))}

        {activeTab === 'chain' &&
          (enigmaFiles.length === 0 ? (
            <div className="text-center py-8 border border-dashed border-amber-900/30 text-[10px] opacity-50 uppercase tracking-widest">
              Nenhum arquivo marcado como Enigma ainda. Crie ou edite arquivos no Explorador acima.
            </div>
          ) : (
            enigmaFiles.map((file, idx) => {
              const solveCount = argProgress.filter((p) => p.solvedEnigmas?.includes(file.id)).length;
              return (
                <div
                  key={file.id}
                  className="border border-purple-900/40 bg-purple-950/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[9px] font-black px-1.5 py-0.5 bg-purple-600/30 border border-purple-500 text-purple-200 uppercase">
                        Etapa {typeof file.enigmaStage === 'number' ? file.enigmaStage : idx + 1}
                      </span>
                      <span className="text-xs font-bold text-amber-200 truncate">{file.name}</span>
                      {file.password && (
                        <span className="text-[8px] px-1.5 py-0.5 bg-red-950/50 border border-red-800 text-red-400 flex items-center gap-1 uppercase">
                          <Lock className="w-2.5 h-2.5" /> Com senha
                        </span>
                      )}
                    </div>
                    <div className="text-[9px] font-mono opacity-65 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Solução: <strong className="text-purple-200">{file.enigmaSolution || '—'}</strong></span>
                      {file.enigmaHint && <span>Dica: {file.enigmaHint}</span>}
                    </div>
                  </div>
                  <div className="text-[10px] font-mono font-bold text-cyan-300 shrink-0">
                    {solveCount} resolvido(s)
                  </div>
                </div>
              );
            })
          ))}

        {activeTab === 'feed' &&
          (liveFeed.length === 0 ? (
            <div className="text-center py-8 border border-dashed border-amber-900/30 text-[10px] opacity-50 uppercase tracking-widest">
              Nenhuma descoberta registrada ainda. Quando jogadores sintonizarem rádios secretas, acharem pistas ou rodarem comandos ocultos, aparecerá aqui ao vivo.
            </div>
          ) : (
            liveFeed.map((ev, idx) => {
              const badgeMeta: Record<ArgEventRecord['type'], { label: string; cls: string }> = {
                secret: { label: 'SECRETO', cls: 'border-amber-500/70 bg-amber-950/40 text-amber-300' },
                radio: { label: 'RÁDIO', cls: 'border-purple-500/70 bg-purple-950/40 text-purple-300' },
                clue: { label: 'PISTA', cls: 'border-green-500/70 bg-green-950/40 text-green-300' },
                enigma: { label: 'ENIGMA', cls: 'border-cyan-500/70 bg-cyan-950/40 text-cyan-300' },
                scan: { label: 'VARREDURA', cls: 'border-zinc-500/70 bg-zinc-900/60 text-zinc-300' },
                disk: { label: 'DISQUETE', cls: 'border-emerald-500/70 bg-emerald-950/40 text-emerald-300' },
                ram_win: { label: 'RAM OK', cls: 'border-green-500/70 bg-green-950/40 text-green-300' },
                ram_fail: { label: 'RAM ESTOURO', cls: 'border-red-500/80 bg-red-950/50 text-red-300' },
              };
              const badge = badgeMeta[ev.type] || badgeMeta.clue;
              return (
                <div
                  key={`${ev.uid}_${ev.atMs}_${idx}`}
                  className="border border-amber-900/35 bg-black/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px]"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Activity className="w-3 h-3 text-amber-400 shrink-0" />
                    <span className={`px-1.5 py-0.5 border text-[8px] font-bold uppercase ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <span className="font-bold text-amber-200 truncate">{ev.player}</span>
                    <span className="text-green-300/90 break-words">{ev.label}</span>
                  </div>
                  <span className="text-[9px] font-mono opacity-55 shrink-0">
                    {ev.atMs ? formatTimestamp(ev.atMs) : '—'}
                  </span>
                </div>
              );
            })
          ))}
      </div>
    </div>
  );
};
