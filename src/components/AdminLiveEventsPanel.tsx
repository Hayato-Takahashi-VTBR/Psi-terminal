import * as React from 'react';
import { useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Radio,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Users,
  Zap,
} from 'lucide-react';
import { db, doc, serverTimestamp, setDoc } from '../firebase';
import {
  ARG_NARRATIVE_PRESETS,
  LIVE_ARG_EVENT_COLLECTION,
  LIVE_ARG_EVENT_DOC_ID,
  type ArgNarrativePreset,
  type LiveArgEventKind,
  type LiveArgEventPayload,
  type LiveArgEventSeverity,
  type RemoteRamTierOption,
} from '../utils/liveArgEventsConfig';

interface TargetUserOption {
  uid: string;
  displayName: string;
  email: string;
}

interface AdminLiveEventsPanelProps {
  userId: string;
  users: TargetUserOption[];
  activeLiveEvent: LiveArgEventPayload | null;
  onPreviewLocal: (event: LiveArgEventPayload) => void;
  onLog?: (msg: string, type?: 'success' | 'error' | 'output') => void;
}

export const AdminLiveEventsPanel: React.FC<AdminLiveEventsPanelProps> = ({
  userId,
  users,
  activeLiveEvent,
  onPreviewLocal,
  onLog,
}) => {
  const [kind, setKind] = useState<LiveArgEventKind>('crt_alert');
  const [severity, setSeverity] = useState<LiveArgEventSeverity>('warning');
  const [targetUid, setTargetUid] = useState<string>('all');
  const [chapterCode, setChapterCode] = useState('CAP-01 // SINAL');
  const [title, setTitle] = useState(ARG_NARRATIVE_PRESETS[0].title);
  const [message, setMessage] = useState(ARG_NARRATIVE_PRESETS[0].message);
  const [clueHint, setClueHint] = useState(ARG_NARRATIVE_PRESETS[0].clueHint || '');
  const [autoCloseSec, setAutoCloseSec] = useState<number>(0);
  const [triggerGlitch, setTriggerGlitch] = useState(true);
  const [ramForceTier, setRamForceTier] = useState<RemoteRamTierOption>('auto');
  const [ramEnigmaLabel, setRamEnigmaLabel] = useState('INTERCEPTAÇÃO REMOTA');
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const applyPreset = (preset: ArgNarrativePreset) => {
    setKind(preset.kind);
    setSeverity(preset.severity);
    setChapterCode(preset.chapterCode);
    setTitle(preset.title);
    setMessage(preset.message);
    setClueHint(preset.clueHint || '');
    setAutoCloseSec(preset.autoCloseSec);
    setTriggerGlitch(preset.triggerGlitch);
    setRamForceTier(preset.ramForceTier);
    if (preset.ramEnigmaLabel) setRamEnigmaLabel(preset.ramEnigmaLabel);
    setStatusMsg(`Modelo "${preset.label}" carregado. Revise e clique em Disparar ao vivo.`);
  };

  const buildPayload = (isActive: boolean): LiveArgEventPayload => ({
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    active: isActive,
    kind,
    severity,
    targetUid: targetUid || 'all',
    chapterCode: chapterCode.trim().slice(0, 32).toUpperCase() || 'SINAL // AO VIVO',
    title: title.trim().slice(0, 90) || 'INTERCEPTAÇÃO DO SISTEMA',
    message: message.trim().slice(0, 800),
    clueHint: clueHint.trim() ? clueHint.trim().slice(0, 220) : undefined,
    autoCloseSec: autoCloseSec <= 0 ? 0 : Math.max(5, Math.min(60, Math.round(autoCloseSec))),
    triggerGlitch,
    ramForceTier,
    ramEnigmaLabel: ramEnigmaLabel.trim().slice(0, 60) || undefined,
    createdBy: userId,
    createdAtMs: Date.now(),
  });

  const handleBroadcast = async () => {
    if (!title.trim()) {
      setStatusMsg('Erro: Informe um título antes de disparar.');
      return;
    }
    setSending(true);
    setStatusMsg(null);
    const payload = buildPayload(true);
    try {
      await setDoc(doc(db, LIVE_ARG_EVENT_COLLECTION, LIVE_ARG_EVENT_DOC_ID), {
        ...payload,
        clueHint: payload.clueHint || '',
        ramEnigmaLabel: payload.ramEnigmaLabel || '',
        updatedAt: serverTimestamp(),
      });
      const targetName =
        payload.targetUid === 'all'
          ? 'TODOS os jogadores'
          : users.find((u) => u.uid === payload.targetUid)?.displayName || 'jogador selecionado';
      const kindLabel =
        payload.kind === 'ram_trigger'
          ? 'Disparo remoto de RAM'
          : payload.kind === 'narrative_drop'
            ? 'Transmissão narrativa'
            : 'Alerta CRT de emergência';
      setStatusMsg(`${kindLabel} enviado ao vivo para ${targetName}!`);
      onLog?.(`ADM: ${kindLabel} ("${payload.title}") disparado para ${targetName}.`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Falha ao disparar evento ao vivo.';
      setStatusMsg(`Erro: ${msg}`);
      onLog?.(`ERRO ADM: ${msg}`, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleClearActive = async () => {
    setSending(true);
    setStatusMsg(null);
    try {
      await setDoc(
        doc(db, LIVE_ARG_EVENT_COLLECTION, LIVE_ARG_EVENT_DOC_ID),
        {
          id: `clear_${Date.now()}`,
          active: false,
          kind,
          severity,
          targetUid: 'all',
          chapterCode,
          title: '',
          message: '',
          clueHint: '',
          autoCloseSec: 0,
          triggerGlitch: false,
          ramForceTier: 'auto',
          createdBy: userId,
          createdAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        }
      );
      setStatusMsg('Evento ao vivo encerrado.');
      onLog?.('ADM: Evento ao vivo encerrado para todos.', 'output');
    } catch (err: any) {
      setStatusMsg(`Erro: ${err?.message || 'Falha ao encerrar evento.'}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Eventos ao vivo e narrativa do ARG"
      className="border border-cyan-900/55 bg-cyan-950/10 p-4 space-y-4 relative overflow-hidden"
    >
      <div className="absolute top-0 left-0 w-1 h-full bg-cyan-400/75" />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-900/35 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold tracking-[0.18em] uppercase text-cyan-200">
            <Radio className="w-4 h-4 shrink-0 text-cyan-400" />
            <span>Eventos Ao Vivo &amp; Narrativa ARG</span>
          </div>
          <p className="text-[9px] text-cyan-100/60 mt-0.5">
            Dispare alertas CRT de emergência, novas transmissões salvas no comando &quot;dossie&quot; ou invada a RAM de jogadores em tempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {kind !== 'ram_trigger' && (
            <button
              type="button"
              onClick={() => onPreviewLocal(buildPayload(true))}
              data-testid="admin-live-preview-btn"
              className="px-2.5 py-1.5 border border-zinc-600 bg-black/50 hover:border-cyan-400 hover:text-cyan-200 text-zinc-200 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Eye className="w-3 h-3" /> Prévia
            </button>
          )}
          {activeLiveEvent?.active && (
            <button
              type="button"
              onClick={() => void handleClearActive()}
              disabled={sending}
              className="px-2.5 py-1.5 border border-zinc-600 bg-black/60 hover:border-red-400 hover:text-red-200 text-zinc-300 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
            >
              <Square className="w-3 h-3" /> Encerrar
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleBroadcast()}
            disabled={sending}
            data-testid="admin-live-send-btn"
            className="px-3 py-1.5 border border-cyan-400/90 bg-cyan-950/50 hover:bg-cyan-400 hover:text-black text-cyan-100 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
          >
            <Send className="w-3 h-3" /> {sending ? 'Enviando...' : 'Disparar ao vivo'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-2.5 py-1.5 border border-cyan-800/70 bg-black/70 text-[10px] text-cyan-200">
          {statusMsg}
        </div>
      )}

      {/* Narrative Presets */}
      <div className="space-y-1.5">
        <div className="text-[9px] font-bold uppercase tracking-wider text-cyan-200/75 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-amber-400" />
          Capítulos e modelos rápidos do ARG
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ARG_NARRATIVE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="px-2.5 py-1 border border-cyan-900/70 bg-black/55 hover:border-cyan-400 hover:text-cyan-100 text-zinc-300 text-[9px] font-bold uppercase cursor-pointer transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {(
          [
            { id: 'crt_alert', label: 'Alerta CRT', icon: ShieldAlert, cls: 'border-red-500/85 bg-red-950/35 text-red-100' },
            { id: 'narrative_drop', label: 'Transmissão ARG', icon: Radio, cls: 'border-green-500/80 bg-green-950/30 text-green-100' },
            { id: 'ram_trigger', label: 'Disparar RAM', icon: Zap, cls: 'border-amber-400/85 bg-amber-950/35 text-amber-100' },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = kind === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setKind(item.id)}
              className={`px-3 py-2 border text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                active ? item.cls : 'border-zinc-800 bg-black/45 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {/* Target & Severity Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="block text-[9px] text-cyan-100/75">
          <span className="flex items-center gap-1">
            <Users className="w-3 h-3" /> Destinatário
          </span>
          <select
            value={targetUid}
            onChange={(e) => setTargetUid(e.target.value)}
            className="mt-1 w-full bg-black border border-cyan-900/65 px-2 py-1.5 text-[10px] text-cyan-100 outline-none focus:border-cyan-400 cursor-pointer"
          >
            <option value="all">Todos os jogadores conectados</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.displayName || u.email} ({u.email})
              </option>
            ))}
          </select>
        </label>

        <label className="block text-[9px] text-cyan-100/75">
          Gravidade visual
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as LiveArgEventSeverity)}
            className="mt-1 w-full bg-black border border-cyan-900/65 px-2 py-1.5 text-[10px] text-cyan-100 outline-none focus:border-cyan-400 cursor-pointer"
          >
            <option value="info">Verde (Sinal / Narrativa)</option>
            <option value="warning">Âmbar (Aviso / Interferência)</option>
            <option value="critical">Vermelho (Crítico / Emergência)</option>
          </select>
        </label>

        <label className="block text-[9px] text-cyan-100/75">
          Código do capítulo
          <input
            type="text"
            value={chapterCode}
            maxLength={32}
            onChange={(e) => setChapterCode(e.target.value)}
            placeholder="CAP-01 // SINAL"
            className="mt-1 w-full bg-black border border-cyan-900/65 px-2 py-1.5 text-[10px] text-cyan-100 outline-none focus:border-cyan-400 font-mono"
          />
        </label>
      </div>

      {/* Main Content */}
      <div className="space-y-2.5">
        <label className="block text-[9px] text-cyan-100/75">
          Título exibido na tela e no log
          <input
            type="text"
            value={title}
            maxLength={90}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="EX: INTERFERÊNCIA NA ESTAÇÃO ZERO"
            className="mt-1 w-full bg-black border border-cyan-900/65 px-2.5 py-1.5 text-[10px] text-cyan-50 outline-none focus:border-cyan-400"
          />
        </label>

        {kind !== 'ram_trigger' ? (
          <>
            <label className="block text-[9px] text-cyan-100/75">
              Mensagem da transmissão / alerta
              <textarea
                rows={3}
                value={message}
                maxLength={800}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Digite o texto que aparecerá sobre o terminal..."
                className="mt-1 w-full bg-black border border-cyan-900/65 px-2.5 py-1.5 text-[10px] text-cyan-50 outline-none focus:border-cyan-400 resize-y font-mono"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <label className="block text-[9px] text-cyan-100/75 sm:col-span-2">
                Pista destacada (opcional — também salva no comando &quot;dossie&quot;)
                <input
                  type="text"
                  value={clueHint}
                  maxLength={220}
                  onChange={(e) => setClueHint(e.target.value)}
                  placeholder="Ex: Compare os carimbos 03:01 dos disquetes A e B."
                  className="mt-1 w-full bg-black border border-cyan-900/65 px-2.5 py-1.5 text-[10px] text-amber-100 outline-none focus:border-amber-400"
                />
              </label>

              <label className="block text-[9px] text-cyan-100/75">
                Auto-fechar (0 = manual)
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={autoCloseSec}
                  onChange={(e) => setAutoCloseSec(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
                  className="mt-1 w-full bg-black border border-cyan-900/65 px-2 py-1.5 text-[10px] text-cyan-100 outline-none focus:border-cyan-400"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-[10px] text-cyan-100/85 cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={triggerGlitch}
                onChange={(e) => setTriggerGlitch(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Disparar interferência visual CRT (glitch + alerta sonoro)</span>
            </label>
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 border border-amber-900/45 bg-amber-950/15 p-3">
            <label className="block text-[9px] text-amber-200/85">
              Nível de dificuldade forçado
              <select
                value={String(ramForceTier)}
                onChange={(e) => {
                  const v = e.target.value;
                  setRamForceTier(v === 'auto' ? 'auto' : (Number(v) as 1 | 2 | 3));
                }}
                className="mt-1 w-full bg-black border border-amber-900/65 px-2 py-1.5 text-[10px] text-amber-100 outline-none focus:border-amber-400 cursor-pointer"
              >
                <option value="auto">Automático (usa progresso de cada jogador)</option>
                <option value="1">Forçar NV.1 — INSTÁVEL</option>
                <option value="2">Forçar NV.2 — CRÍTICO</option>
                <option value="3">Forçar NV.3 — COLAPSO</option>
              </select>
            </label>

            <label className="block text-[9px] text-amber-200/85">
              Rótulo exibido no ataque remoto
              <input
                type="text"
                value={ramEnigmaLabel}
                maxLength={60}
                onChange={(e) => setRamEnigmaLabel(e.target.value)}
                placeholder="INTERCEPTAÇÃO REMOTA"
                className="mt-1 w-full bg-black border border-amber-900/65 px-2 py-1.5 text-[10px] text-amber-100 outline-none focus:border-amber-400"
              />
            </label>

            <p className="sm:col-span-2 text-[9px] text-amber-200/65 flex items-center gap-1.5">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              O minigame abre imediatamente na tela do(s) jogador(es) conectado(s) com o terminal aberto.
            </p>
          </div>
        )}
      </div>
    </section>
  );
};
