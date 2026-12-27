import * as React from 'react';
import { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Download,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { ArgProgressRecord } from './AdminArgDashboard';

interface AdminRamStatsViewProps {
  argProgress: ArgProgressRecord[];
  onLog?: (msg: string, type?: 'success' | 'error' | 'output') => void;
}

type OutcomeFilter = 'all' | 'fail' | 'win';
type TierFilter = 'all' | 1 | 2 | 3;
type SortKey = 'fails' | 'lowest_rate' | 'attempts' | 'recent';

interface FlattenedAttempt {
  uid: string;
  playerName: string;
  email: string;
  outcome: 'win' | 'fail';
  tier: 1 | 2 | 3;
  atMs: number;
  enigmaName: string | null;
}

interface PlayerRamSummary {
  uid: string;
  playerName: string;
  email: string;
  wins: number;
  fails: number;
  total: number;
  rate: number;
  lastOutcome: 'win' | 'fail' | null;
  lastAtMs: number;
}

const TIER_META: Record<1 | 2 | 3, { label: string; short: string; badgeCls: string; barCls: string }> = {
  1: {
    label: 'INSTÁVEL',
    short: 'NV.1',
    badgeCls: 'border-green-600/70 bg-green-950/40 text-green-300',
    barCls: 'bg-green-500',
  },
  2: {
    label: 'CRÍTICO',
    short: 'NV.2',
    badgeCls: 'border-amber-500/80 bg-amber-950/40 text-amber-300',
    barCls: 'bg-amber-400',
  },
  3: {
    label: 'COLAPSO',
    short: 'NV.3',
    badgeCls: 'border-red-500/85 bg-red-950/55 text-red-300',
    barCls: 'bg-red-500',
  },
};

const formatDateTime = (ms: number): string => {
  if (!ms || !Number.isFinite(ms)) return '—';
  try {
    return new Date(ms).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
};

const csvEscape = (value: string | number | null | undefined): string => {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

export const AdminRamStatsView: React.FC<AdminRamStatsViewProps> = ({
  argProgress,
  onLog,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('all');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('fails');

  const analytics = useMemo(() => {
    let totalWins = 0;
    let totalFails = 0;
    const tierCounts: Record<1 | 2 | 3, { wins: number; fails: number }> = {
      1: { wins: 0, fails: 0 },
      2: { wins: 0, fails: 0 },
      3: { wins: 0, fails: 0 },
    };
    const players: PlayerRamSummary[] = [];
    const history: FlattenedAttempt[] = [];

    for (const p of argProgress) {
      const playerName = p.displayName?.trim() || p.email?.split('@')[0] || 'Passageiro';
      const email = p.email || '';
      const rawAttempts = Array.isArray(p.ramAttempts) ? p.ramAttempts : [];
      const winsFromCount = typeof p.ramWins === 'number' && Number.isFinite(p.ramWins) ? p.ramWins : 0;
      const failsFromCount = typeof p.ramFails === 'number' && Number.isFinite(p.ramFails) ? p.ramFails : 0;

      let histWins = 0;
      let histFails = 0;
      let latestMs = typeof p.ramLastAtMs === 'number' ? p.ramLastAtMs : 0;
      let latestOutcome: 'win' | 'fail' | null =
        p.ramLastOutcome === 'win' || p.ramLastOutcome === 'fail' ? p.ramLastOutcome : null;

      for (const att of rawAttempts) {
        if (!att || (att.outcome !== 'win' && att.outcome !== 'fail')) continue;
        const tier: 1 | 2 | 3 = att.tier === 2 || att.tier === 3 ? att.tier : 1;
        const atMs = typeof att.atMs === 'number' && Number.isFinite(att.atMs) ? att.atMs : 0;
        if (att.outcome === 'win') {
          histWins += 1;
          tierCounts[tier].wins += 1;
        } else {
          histFails += 1;
          tierCounts[tier].fails += 1;
        }
        if (atMs >= latestMs) {
          latestMs = atMs;
          latestOutcome = att.outcome;
        }
        history.push({
          uid: p.uid,
          playerName,
          email,
          outcome: att.outcome,
          tier,
          atMs,
          enigmaName: att.enigmaName || null,
        });
      }

      const wins = Math.max(winsFromCount, histWins);
      const fails = Math.max(failsFromCount, histFails);
      const total = wins + fails;

      if (total > 0) {
        totalWins += wins;
        totalFails += fails;
        players.push({
          uid: p.uid,
          playerName,
          email,
          wins,
          fails,
          total,
          rate: total > 0 ? Math.round((wins / total) * 100) : 0,
          lastOutcome: latestOutcome,
          lastAtMs: latestMs,
        });
      }
    }

    history.sort((a, b) => b.atMs - a.atMs);
    const totalAttempts = totalWins + totalFails;
    const successRate = totalAttempts > 0 ? Math.round((totalWins / totalAttempts) * 100) : 0;

    return {
      totalWins,
      totalFails,
      totalAttempts,
      successRate,
      tierCounts,
      players,
      history,
    };
  }, [argProgress]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? analytics.players.filter(
          (p) =>
            p.playerName.toLowerCase().includes(q) ||
            p.email.toLowerCase().includes(q)
        )
      : analytics.players;

    return [...list].sort((a, b) => {
      if (sortBy === 'fails') {
        if (b.fails !== a.fails) return b.fails - a.fails;
        return b.total - a.total;
      }
      if (sortBy === 'lowest_rate') {
        if (a.rate !== b.rate) return a.rate - b.rate;
        return b.total - a.total;
      }
      if (sortBy === 'attempts') {
        if (b.total !== a.total) return b.total - a.total;
        return b.fails - a.fails;
      }
      return b.lastAtMs - a.lastAtMs;
    });
  }, [analytics.players, searchQuery, sortBy]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analytics.history.filter((h) => {
      if (outcomeFilter !== 'all' && h.outcome !== outcomeFilter) return false;
      if (tierFilter !== 'all' && h.tier !== tierFilter) return false;
      if (
        q &&
        !h.playerName.toLowerCase().includes(q) &&
        !h.email.toLowerCase().includes(q) &&
        !(h.enigmaName || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [analytics.history, outcomeFilter, tierFilter, searchQuery]);

  const handleExportCsv = () => {
    if (filteredHistory.length === 0) return;
    const header = ['Data/Hora', 'Jogador', 'E-mail', 'Resultado', 'Nível', 'Enigma'];
    const rows = filteredHistory.map((h) => [
      formatDateTime(h.atMs),
      h.playerName,
      h.email,
      h.outcome === 'win' ? 'CONTIDO' : 'ESTOURO',
      `${TIER_META[h.tier].short} ${TIER_META[h.tier].label}`,
      h.enigmaName || '—',
    ]);
    const csv =
      '\uFEFF' +
      [header, ...rows].map((row) => row.map(csvEscape).join(';')).join('\n');

    try {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `psi-ram-estatisticas-${stamp}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onLog?.(`ADM: Exportado relatório CSV de RAM (${filteredHistory.length} registros).`, 'success');
    } catch {
      onLog?.('ERRO ADM: Não foi possível exportar o CSV.', 'error');
    }
  };

  if (analytics.totalAttempts === 0) {
    return (
      <div className="border border-dashed border-red-900/45 bg-black/45 px-4 py-8 text-center space-y-2">
        <Activity className="w-6 h-6 text-red-400/60 mx-auto" />
        <div className="text-[11px] font-bold uppercase tracking-widest text-red-200/80">
          Nenhuma tentativa de RAM registrada ainda
        </div>
        <p className="text-[9px] text-zinc-400 max-w-md mx-auto leading-relaxed">
          Quando jogadores enfrentarem o minigame de popups (ou você rodar um teste pelo botão{' '}
          <strong className="text-amber-300">Testar</strong>), o histórico de estouros, vitórias e a taxa de sucesso por jogador e nível aparecerão aqui ao vivo.
        </p>
      </div>
    );
  }

  const recentStrip = analytics.history.slice(0, 36).reverse();

  return (
    <div className="space-y-4">
      {/* Global Success vs Overflow Ratio + Recent Sequence */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="border border-red-900/40 bg-black/55 p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[9px] uppercase tracking-wider">
            <span className="font-bold text-zinc-200 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-green-400" />
              Proporção global (contidos vs estouros)
            </span>
            <span className="font-mono text-green-300 font-bold">
              {analytics.successRate}% sucesso
            </span>
          </div>
          <div className="w-full h-3 bg-zinc-950 border border-zinc-800 overflow-hidden flex">
            <div
              className="h-full bg-green-500/85 transition-all duration-300"
              style={{ width: `${analytics.successRate}%` }}
              title={`Contidos: ${analytics.totalWins}`}
            />
            <div
              className="h-full bg-red-500/90 transition-all duration-300"
              style={{ width: `${100 - analytics.successRate}%` }}
              title={`Estouros: ${analytics.totalFails}`}
            />
          </div>
          <div className="flex items-center justify-between text-[9px] font-mono">
            <span className="text-green-300 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> {analytics.totalWins} contido(s)
            </span>
            <span className="text-red-300 flex items-center gap-1">
              <AlertOctagon className="w-3 h-3" /> {analytics.totalFails} estouro(s)
            </span>
          </div>

          <div className="pt-1 border-t border-zinc-900">
            <div className="flex items-center justify-between text-[8px] uppercase tracking-wider text-zinc-500 mb-1.5">
              <span>Últimos {recentStrip.length} eventos (esq → dir)</span>
              <span>verde=ok / vermelho=estouro</span>
            </div>
            <div className="flex items-end gap-[3px] h-6 bg-zinc-950/90 border border-zinc-900 px-1.5 py-1">
              {recentStrip.map((ev, idx) => (
                <div
                  key={`${ev.uid}_${ev.atMs}_${idx}`}
                  title={`${ev.playerName} • ${ev.outcome === 'win' ? 'CONTIDO' : 'ESTOURO'} (${TIER_META[ev.tier].short}) • ${formatDateTime(ev.atMs)}`}
                  className={`flex-1 min-w-[3px] transition-all ${
                    ev.outcome === 'win' ? 'bg-green-400/90 h-full' : 'bg-red-500/95 h-3/4 self-end'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Breakdown by Difficulty Tier */}
        <div className="border border-red-900/40 bg-black/55 p-3 space-y-2.5">
          <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-200">
            Desempenho por nível de escalada
          </div>
          <div className="space-y-2">
            {([1, 2, 3] as const).map((tier) => {
              const bucket = analytics.tierCounts[tier];
              const total = bucket.wins + bucket.fails;
              const rate = total > 0 ? Math.round((bucket.wins / total) * 100) : 0;
              const meta = TIER_META[tier];
              return (
                <div key={tier} className="space-y-1">
                  <div className="flex items-center justify-between text-[9px]">
                    <div className="flex items-center gap-1.5">
                      <span className={`px-1.5 py-0.5 border text-[8px] font-bold ${meta.badgeCls}`}>
                        {meta.short}
                      </span>
                      <span className="text-zinc-300 font-semibold">{meta.label}</span>
                    </div>
                    <div className="font-mono text-zinc-400 flex items-center gap-2">
                      <span className="text-green-300">{bucket.wins} OK</span>
                      <span className="text-red-300">{bucket.fails} EST</span>
                      <span className="text-zinc-200 font-bold w-8 text-right">
                        {total > 0 ? `${rate}%` : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-zinc-950 border border-zinc-800/80 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${total > 0 ? meta.barCls : 'bg-zinc-800'}`}
                      style={{ width: `${total > 0 ? rate : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[8px] text-zinc-500 leading-relaxed pt-1">
            A distribuição por nível considera os últimos 30 registros salvos por jogador na nuvem.
          </p>
        </div>
      </div>

      {/* Filters & Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-zinc-800/80 bg-black/50 p-2.5">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3 h-3 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar por jogador, e-mail ou enigma..."
            className="w-full bg-black border border-zinc-800 focus:border-red-400 pl-7 pr-2 py-1 text-[10px] text-zinc-100 placeholder:text-zinc-600 outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[9px]">
          <select
            aria-label="Filtrar por resultado"
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value as OutcomeFilter)}
            className="bg-black border border-zinc-800 focus:border-red-400 px-2 py-1 text-[9px] text-zinc-200 outline-none cursor-pointer"
          >
            <option value="all">Todos resultados</option>
            <option value="fail">Só estouros</option>
            <option value="win">Só contidos</option>
          </select>

          <select
            aria-label="Filtrar por nível"
            value={tierFilter === 'all' ? 'all' : String(tierFilter)}
            onChange={(e) => {
              const v = e.target.value;
              setTierFilter(v === 'all' ? 'all' : (Number(v) as 1 | 2 | 3));
            }}
            className="bg-black border border-zinc-800 focus:border-red-400 px-2 py-1 text-[9px] text-zinc-200 outline-none cursor-pointer"
          >
            <option value="all">Todos níveis</option>
            <option value="1">NV.1 Instável</option>
            <option value="2">NV.2 Crítico</option>
            <option value="3">NV.3 Colapso</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredHistory.length === 0}
            className="px-2.5 py-1 border border-green-700/80 bg-green-950/35 hover:bg-green-400 hover:text-black text-green-200 font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-40"
          >
            <Download className="w-3 h-3" /> CSV
          </button>
        </div>
      </div>

      {/* Per-Player Summary Table */}
      <div className="border border-red-900/40 bg-black/55 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-400" />
            <span>Taxa de sucesso por jogador ({filteredPlayers.length})</span>
          </div>
          <select
            aria-label="Ordenar jogadores"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="bg-black border border-zinc-800 focus:border-amber-400 px-2 py-0.5 text-[9px] text-zinc-300 outline-none cursor-pointer"
          >
            <option value="fails">Mais estouros</option>
            <option value="lowest_rate">Menor taxa</option>
            <option value="attempts">Mais tentativas</option>
            <option value="recent">Mais recente</option>
          </select>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-[10px]">
            <thead>
              <tr className="border-b border-zinc-800 text-[8px] uppercase tracking-wider text-zinc-500">
                <th className="py-1.5 pr-3">Jogador</th>
                <th className="py-1.5 px-2 text-center">Tent.</th>
                <th className="py-1.5 px-2 text-center text-green-400">OK</th>
                <th className="py-1.5 px-2 text-center text-red-400">Estouros</th>
                <th className="py-1.5 px-2 min-w-[110px]">Taxa</th>
                <th className="py-1.5 pl-2 text-right whitespace-nowrap">Último</th>
              </tr>
            </thead>
            <tbody>
              {filteredPlayers.map((p) => (
                <tr
                  key={p.uid}
                  className="border-b border-zinc-900/80 hover:bg-red-950/15 transition-colors"
                >
                  <td className="py-2 pr-3 max-w-[180px]">
                    <div className="font-bold text-zinc-100 truncate">{p.playerName}</div>
                    {p.email && (
                      <div className="text-[8px] text-zinc-500 truncate">{p.email}</div>
                    )}
                  </td>
                  <td className="py-2 px-2 text-center font-mono text-zinc-200">{p.total}</td>
                  <td className="py-2 px-2 text-center font-mono text-green-300">{p.wins}</td>
                  <td className="py-2 px-2 text-center font-mono text-red-300 font-bold">
                    {p.fails}
                  </td>
                  <td className="py-2 px-2">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-zinc-900 border border-zinc-800 overflow-hidden">
                        <div
                          className={`h-full ${
                            p.rate >= 70
                              ? 'bg-green-400'
                              : p.rate >= 40
                                ? 'bg-amber-400'
                                : 'bg-red-500'
                          }`}
                          style={{ width: `${p.rate}%` }}
                        />
                      </div>
                      <span className="font-mono text-[9px] text-zinc-200 w-8 text-right">
                        {p.rate}%
                      </span>
                    </div>
                  </td>
                  <td className="py-2 pl-2 text-right whitespace-nowrap">
                    <div className="flex flex-col items-end gap-0.5">
                      {p.lastOutcome && (
                        <span
                          className={`px-1 py-0.5 border text-[7px] font-bold uppercase ${
                            p.lastOutcome === 'win'
                              ? 'border-green-600/70 bg-green-950/40 text-green-300'
                              : 'border-red-500/80 bg-red-950/50 text-red-300'
                          }`}
                        >
                          {p.lastOutcome === 'win' ? 'CONTIDO' : 'ESTOURO'}
                        </span>
                      )}
                      <span className="text-[8px] text-zinc-500 font-mono">
                        {formatDateTime(p.lastAtMs)}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredPlayers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-[9px] text-zinc-500">
                    Nenhum jogador corresponde ao filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Overflow & Attempt History Feed */}
      <div className="border border-red-900/40 bg-black/55 p-3 space-y-2">
        <div className="flex items-center justify-between text-[9px]">
          <span className="font-bold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
            <AlertOctagon className="w-3.5 h-3.5 text-red-400" />
            Histórico detalhado de estouros e contensões ({filteredHistory.length})
          </span>
        </div>

        <div className="max-h-64 overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
          {filteredHistory.slice(0, 80).map((ev, idx) => {
            const tier = TIER_META[ev.tier];
            return (
              <div
                key={`${ev.uid}_${ev.atMs}_${idx}`}
                className={`border px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[9px] ${
                  ev.outcome === 'fail'
                    ? 'border-red-900/60 bg-red-950/15'
                    : 'border-green-900/45 bg-green-950/10'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span
                    className={`px-1.5 py-0.5 border text-[7px] font-bold uppercase ${
                      ev.outcome === 'fail'
                        ? 'border-red-500/80 bg-red-950/60 text-red-300'
                        : 'border-green-600/70 bg-green-950/50 text-green-300'
                    }`}
                  >
                    {ev.outcome === 'fail' ? 'ESTOURO' : 'CONTIDO'}
                  </span>
                  <span className={`px-1.5 py-0.5 border text-[7px] font-bold ${tier.badgeCls}`}>
                    {tier.short}
                  </span>
                  <span className="font-bold text-zinc-100 truncate max-w-[160px]">
                    {ev.playerName}
                  </span>
                  {ev.enigmaName && (
                    <span className="text-amber-200/80 font-mono truncate max-w-[160px]">
                      • {ev.enigmaName}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[8px] text-zinc-400 shrink-0">
                  {formatDateTime(ev.atMs)}
                </span>
              </div>
            );
          })}
          {filteredHistory.length === 0 && (
            <div className="py-5 text-center text-[9px] text-zinc-500">
              Nenhum evento encontrado com os filtros atuais.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
