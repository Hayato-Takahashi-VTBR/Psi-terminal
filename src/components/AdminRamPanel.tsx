import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Play,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { doc, db, serverTimestamp, setDoc } from '../firebase';
import {
  DEFAULT_RAM_MINIGAME_CONFIG,
  RAM_MINIGAME_COLLECTION,
  RAM_MINIGAME_DOC_ID,
  type RamMinigameConfig,
} from '../utils/ramMinigameConfig';
import type { ArgProgressRecord } from './AdminArgDashboard';
import { AdminRamStatsView } from './AdminRamStatsView';

interface AdminRamPanelProps {
  config: RamMinigameConfig;
  userId: string;
  argProgress?: ArgProgressRecord[];
  onTriggerTest: () => void;
  onResetLocalAppearances: () => void;
  localAppearances: number;
  onLog?: (msg: string, type?: 'success' | 'error' | 'output') => void;
}

export const AdminRamPanel: React.FC<AdminRamPanelProps> = ({
  config,
  userId,
  argProgress = [],
  onTriggerTest,
  onResetLocalAppearances,
  localAppearances,
  onLog,
}) => {
  const [activeTab, setActiveTab] = useState<'config' | 'stats'>('config');
  const [draft, setDraft] = useState<RamMinigameConfig>(config);
  const [newTitle, setNewTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const summary = useMemo(() => {
    let wins = 0;
    let fails = 0;
    let activePlayers = 0;
    for (const p of argProgress) {
      const raw = Array.isArray(p.ramAttempts) ? p.ramAttempts : [];
      const hw = raw.filter((a) => a?.outcome === 'win').length;
      const hf = raw.filter((a) => a?.outcome === 'fail').length;
      const pw = Math.max(typeof p.ramWins === 'number' ? p.ramWins : 0, hw);
      const pf = Math.max(typeof p.ramFails === 'number' ? p.ramFails : 0, hf);
      if (pw + pf > 0) {
        activePlayers += 1;
        wins += pw;
        fails += pf;
      }
    }
    const total = wins + fails;
    const rate = total > 0 ? Math.round((wins / total) * 100) : 0;
    return { wins, fails, total, rate, activePlayers };
  }, [argProgress]);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const persistDraft = async (next: RamMinigameConfig, successMsg?: string) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      await setDoc(doc(db, RAM_MINIGAME_COLLECTION, RAM_MINIGAME_DOC_ID), {
        ...next,
        updatedBy: userId,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(successMsg || 'Configuração do minigame de RAM salva ao vivo!');
      onLog?.('ADM: Configuração do minigame de RAM atualizada.', 'success');
    } catch (err: any) {
      const msg = err?.message || 'Falha ao salvar configuração de RAM.';
      setStatusMsg(`Erro: ${msg}`);
      onLog?.(`ERRO ADM: ${msg}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddTitle = () => {
    const cleaned = newTitle.trim().slice(0, 32).toUpperCase();
    if (!cleaned) return;
    if (draft.customPopupTitles.includes(cleaned)) {
      setNewTitle('');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      customPopupTitles: [...prev.customPopupTitles.slice(0, 11), cleaned],
    }));
    setNewTitle('');
  };

  const handleRemoveTitle = (title: string) => {
    setDraft((prev) => ({
      ...prev,
      customPopupTitles: prev.customPopupTitles.filter((t) => t !== title),
    }));
  };

  return (
    <section
      aria-label="Configuração ADM do minigame de RAM e popups"
      className="border border-red-900/50 bg-red-950/10 p-4 space-y-4 relative overflow-hidden"
    >
      <div className="absolute top-0 left-0 w-1 h-full bg-red-500/70" />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-900/35 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold tracking-[0.18em] uppercase text-red-300">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
            <span>Minigame de RAM &amp; Popups</span>
          </div>
          <p className="text-[9px] text-red-200/60 mt-0.5">
            Ajuste quando os popups aparecem, a velocidade de escalada e os títulos exibidos ao vivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTriggerTest}
            data-testid="admin-ram-test-btn"
            className="px-2.5 py-1.5 border border-amber-600/80 bg-amber-950/35 hover:bg-amber-400 hover:text-black text-amber-200 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Play className="w-3 h-3" /> Testar
          </button>
          <button
            type="button"
            onClick={() => void persistDraft(draft)}
            disabled={saving}
            data-testid="admin-ram-save-btn"
            className="px-3 py-1.5 border border-green-500/80 bg-green-950/40 hover:bg-green-400 hover:text-black text-green-200 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
          >
            <Save className="w-3 h-3" /> {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>

      {/* Live KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="border border-zinc-800/90 bg-black/55 px-2.5 py-2">
          <div className="text-[8px] uppercase tracking-wider text-zinc-500">Tentativas</div>
          <div className="text-base font-black text-zinc-100 font-mono leading-tight mt-0.5">
            {summary.total}
          </div>
          <div className="text-[8px] text-zinc-500">
            {summary.activePlayers} jogador(es)
          </div>
        </div>
        <div className="border border-green-900/60 bg-green-950/15 px-2.5 py-2">
          <div className="text-[8px] uppercase tracking-wider text-green-400/80">Contidos</div>
          <div className="text-base font-black text-green-300 font-mono leading-tight mt-0.5">
            {summary.wins}
          </div>
          <div className="text-[8px] text-green-500/75">RAM estabilizada</div>
        </div>
        <div className="border border-red-900/70 bg-red-950/20 px-2.5 py-2">
          <div className="text-[8px] uppercase tracking-wider text-red-400/85">Estouros</div>
          <div className="text-base font-black text-red-300 font-mono leading-tight mt-0.5">
            {summary.fails}
          </div>
          <div className="text-[8px] text-red-400/75">Console reiniciado</div>
        </div>
        <div className="border border-amber-900/60 bg-amber-950/15 px-2.5 py-2">
          <div className="text-[8px] uppercase tracking-wider text-amber-300/80">Taxa de Sucesso</div>
          <div className="text-base font-black text-amber-200 font-mono leading-tight mt-0.5">
            {summary.total > 0 ? `${summary.rate}%` : '—'}
          </div>
          <div className="text-[8px] text-amber-400/70">
            {summary.total > 0
              ? summary.rate >= 70
                ? 'Sob controle'
                : summary.rate >= 40
                  ? 'Equilibrado'
                  : 'Muito severo'
              : 'Sem dados'}
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-red-900/35 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('config')}
          data-testid="admin-ram-tab-config"
          className={`px-3 py-1.5 border text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'config'
              ? 'border-red-400 bg-red-950/45 text-red-100'
              : 'border-zinc-800 bg-black/45 text-zinc-400 hover:border-red-800 hover:text-zinc-200'
          }`}
        >
          <SlidersHorizontal className="w-3 h-3" /> Configuração
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('stats')}
          data-testid="admin-ram-tab-stats"
          className={`px-3 py-1.5 border text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'stats'
              ? 'border-amber-400 bg-amber-950/35 text-amber-100'
              : 'border-zinc-800 bg-black/45 text-zinc-400 hover:border-amber-800 hover:text-zinc-200'
          }`}
        >
          <BarChart3 className="w-3 h-3" /> Estatísticas &amp; Histórico
          {summary.total > 0 && (
            <span className="px-1.5 py-0.5 bg-black/70 border border-amber-600/60 text-amber-300 font-mono text-[8px]">
              {summary.total}
            </span>
          )}
        </button>
      </div>

      {statusMsg && activeTab === 'config' && (
        <div className="px-2.5 py-1.5 border border-green-800/70 bg-black/70 text-[10px] text-green-300">
          {statusMsg}
        </div>
      )}

      {activeTab === 'stats' ? (
        <AdminRamStatsView argProgress={argProgress} onLog={onLog} />
      ) : (
        <>
          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[10px] text-amber-100/85">
        <label className="flex items-center gap-2 border border-red-900/40 bg-black/45 px-2.5 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            className="accent-red-500"
          />
          <span>Ativar minigame</span>
        </label>
        <label className="flex items-center gap-2 border border-red-900/40 bg-black/45 px-2.5 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.triggerOnOpenUnsolved}
            onChange={(e) =>
              setDraft({ ...draft, triggerOnOpenUnsolved: e.target.checked })
            }
            className="accent-red-500"
          />
          <span>Disparar ao abrir enigma</span>
        </label>
        <label className="flex items-center gap-2 border border-red-900/40 bg-black/45 px-2.5 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.triggerOnSolve}
            onChange={(e) => setDraft({ ...draft, triggerOnSolve: e.target.checked })}
            className="accent-red-500"
          />
          <span>Disparar ao resolver</span>
        </label>
      </div>

      {/* Numeric thresholds & scaling */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <label className="block text-[9px] text-red-200/75">
          Enigmas p/ iniciar
          <input
            type="number"
            min={1}
            max={12}
            value={draft.minSolvedToTrigger}
            onChange={(e) =>
              setDraft({
                ...draft,
                minSolvedToTrigger: Math.max(1, Math.min(12, Number(e.target.value) || 2)),
              })
            }
            className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-red-100 outline-none focus:border-red-400"
          />
        </label>

        <label className="block text-[9px] text-red-200/75">
          Intervalo (seg)
          <input
            type="number"
            min={5}
            max={180}
            value={draft.cooldownSec}
            onChange={(e) =>
              setDraft({
                ...draft,
                cooldownSec: Math.max(5, Math.min(180, Number(e.target.value) || 22)),
              })
            }
            className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-red-100 outline-none focus:border-red-400"
          />
        </label>

        <label className="block text-[9px] text-red-200/75">
          Nível 2 (aparição)
          <input
            type="number"
            min={2}
            max={15}
            value={draft.escalationStartTier2}
            onChange={(e) => {
              const t2 = Math.max(2, Math.min(15, Number(e.target.value) || 3));
              setDraft({
                ...draft,
                escalationStartTier2: t2,
                escalationStartTier3: Math.max(t2 + 1, draft.escalationStartTier3),
              });
            }}
            className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
          />
        </label>

        <label className="block text-[9px] text-red-200/75">
          Nível 3 (aparição)
          <input
            type="number"
            min={draft.escalationStartTier2 + 1}
            max={25}
            value={draft.escalationStartTier3}
            onChange={(e) =>
              setDraft({
                ...draft,
                escalationStartTier3: Math.max(
                  draft.escalationStartTier2 + 1,
                  Math.min(25, Number(e.target.value) || 5)
                ),
              })
            }
            className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-red-300 outline-none focus:border-red-400"
          />
        </label>

        <label className="block text-[9px] text-red-200/75">
          Multiplicador ({Math.round(draft.difficultyScale * 100)}%)
          <input
            type="range"
            min={0.6}
            max={1.6}
            step={0.05}
            value={draft.difficultyScale}
            onChange={(e) =>
              setDraft({ ...draft, difficultyScale: Number(e.target.value) })
            }
            className="mt-2 w-full accent-red-500 cursor-pointer"
          />
        </label>

        <label className="block text-[9px] text-red-200/75">
          Ajuste duração (s)
          <input
            type="number"
            min={-4}
            max={10}
            value={draft.durationBonusSec}
            onChange={(e) =>
              setDraft({
                ...draft,
                durationBonusSec: Math.max(-4, Math.min(10, Number(e.target.value) || 0)),
              })
            }
            className="mt-1 w-full bg-black border border-red-900/60 px-2 py-1 text-[10px] text-green-200 outline-none focus:border-green-400"
          />
        </label>
      </div>

      {/* Custom Popup Titles */}
      <div className="border border-red-900/35 bg-black/45 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[9px] font-bold uppercase tracking-wider text-red-200/80">
            Títulos personalizados de popups (opcional)
          </span>
          <span className="text-[8px] text-zinc-500">
            {draft.customPopupTitles.length}/12
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newTitle}
            maxLength={32}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddTitle();
              }
            }}
            placeholder="EX: ALERTA_DO_REATOR.ERR"
            className="flex-1 min-w-0 bg-black border border-red-900/60 px-2 py-1 text-[10px] text-red-100 placeholder:text-zinc-700 outline-none focus:border-red-400"
          />
          <button
            type="button"
            onClick={handleAddTitle}
            className="px-2.5 py-1 border border-red-700/80 text-red-200 hover:bg-red-500 hover:text-black text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors shrink-0"
          >
            <Plus className="w-3 h-3" /> Add
          </button>
        </div>

        {draft.customPopupTitles.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {draft.customPopupTitles.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 px-2 py-0.5 border border-red-800/70 bg-red-950/35 text-red-200 text-[9px]"
              >
                {t}
                <button
                  type="button"
                  onClick={() => handleRemoveTitle(t)}
                  aria-label={`Remover título ${t}`}
                  className="text-red-400 hover:text-white cursor-pointer"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Local debug counter + defaults */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[9px] text-zinc-400">
        <span>
          Aparições neste navegador: <strong className="text-amber-300">{localAppearances}</strong>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetLocalAppearances}
            className="px-2 py-1 border border-zinc-700 text-zinc-300 hover:border-amber-400 hover:text-amber-200 uppercase text-[8px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-2.5 h-2.5" /> Zerar contador local
          </button>
          <button
            type="button"
            onClick={() => setDraft({ ...DEFAULT_RAM_MINIGAME_CONFIG })}
            className="px-2 py-1 border border-zinc-700 text-zinc-400 hover:border-green-400 hover:text-green-200 uppercase text-[8px] font-bold cursor-pointer transition-colors"
          >
            Restaurar padrão
          </button>
        </div>
      </div>
        </>
      )}
    </section>
  );
};
