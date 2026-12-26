import * as React from 'react';
import { useEffect, useState } from 'react';
import { KeyRound, Plus, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { db, doc, serverTimestamp, setDoc } from '../firebase';
import { deleteAudioAsset } from '../utils/audioAssetStore';
import {
  DEFAULT_TERMINAL_SECRETS_CONFIG,
  normalizeCommandToken,
  TERMINAL_SECRETS_COLLECTION,
  TERMINAL_SECRETS_DOC_ID,
  type CustomSecretCommand,
  type SecretCommandTone,
  type TerminalClueEntry,
  type TerminalSecretsConfig,
} from '../utils/terminalSecretsConfig';
import { AudioSlotEditor } from './AudioSlotEditor';

interface AdminSecretsPanelProps {
  config: TerminalSecretsConfig;
  userId: string;
  onLog?: (msg: string, type?: 'output' | 'error' | 'success') => void;
}

export const AdminSecretsPanel: React.FC<AdminSecretsPanelProps> = ({
  config,
  userId,
  onLog,
}) => {
  const [draft, setDraft] = useState<TerminalSecretsConfig>(config);
  const [activeTab, setActiveTab] = useState<'commands' | 'clues' | 'scan'>('commands');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const persistDraft = async (nextDraft: TerminalSecretsConfig, msg?: string) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const cleanedCommands = nextDraft.customCommands
        .map((c) => ({
          ...c,
          command: normalizeCommandToken(c.command),
          aliases: c.aliases.map(normalizeCommandToken).filter(Boolean),
          lines: c.lines.map((l) => l.trim()).filter(Boolean),
          morseText: (c.morseText || '').trim().toUpperCase(),
        }))
        .filter((c) => c.command.length > 0);

      await setDoc(doc(db, TERMINAL_SECRETS_COLLECTION, TERMINAL_SECRETS_DOC_ID), {
        scanNote: nextDraft.scanNote.trim(),
        customCommands: cleanedCommands,
        indexedClues: nextDraft.indexedClues,
        updatedBy: userId,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(msg || 'Comandos e pistas salvos ao vivo!');
      onLog?.('ADM: Comandos secretos e pistas atualizados.', 'success');
    } catch (err: any) {
      const errText = err?.message || 'Falha ao salvar.';
      setStatusMsg(`Erro: ${errText}`);
      onLog?.(`ERRO ADM: ${errText}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCommand = () => {
    const entry: CustomSecretCommand = {
      id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      command: `segredo${draft.customCommands.length + 1}`,
      aliases: [],
      description: 'Registro especial da Estação Zero',
      hiddenFromHelp: true,
      tone: 'success',
      triggerGlitch: false,
      morseText: '',
      lines: ['REGISTRO DESBLOQUEADO.', 'Edite esta mensagem pelo painel ADM.'],
    };
    setDraft((prev) => ({
      ...prev,
      customCommands: [...prev.customCommands, entry],
    }));
    setStatusMsg('Novo comando adicionado ao rascunho. Ajuste e clique em Salvar.');
  };

  const handleUpdateCommand = (id: string, patch: Partial<CustomSecretCommand>) => {
    setDraft((prev) => ({
      ...prev,
      customCommands: prev.customCommands.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleRemoveCommand = (id: string) => {
    const target = draft.customCommands.find((c) => c.id === id);
    if (target?.audio?.sourceType === 'upload' && target.audio.assetId) {
      void deleteAudioAsset(target.audio.assetId);
    }
    setDraft((prev) => ({
      ...prev,
      customCommands: prev.customCommands.filter((c) => c.id !== id),
    }));
  };

  const handleAddClue = () => {
    const num = String(draft.indexedClues.length + 1).padStart(2, '0');
    const clue: TerminalClueEntry = {
      id: `clue_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: `PST-${num}`,
      keyword: 'pista',
      title: 'Nova pista registrada',
      text: 'Escreva aqui o texto encontrado em "buscar" e "pistas".',
      sourceLabel: 'ARQUIVO PSI // 1977',
      hidden: false,
    };
    setDraft((prev) => ({
      ...prev,
      indexedClues: [...prev.indexedClues, clue],
    }));
    setStatusMsg('Nova pista adicionada ao rascunho. Ajuste e clique em Salvar.');
  };

  const handleUpdateClue = (id: string, patch: Partial<TerminalClueEntry>) => {
    setDraft((prev) => ({
      ...prev,
      indexedClues: prev.indexedClues.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleRemoveClue = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      indexedClues: prev.indexedClues.filter((c) => c.id !== id),
    }));
  };

  const handleReset = () => {
    setDraft({
      scanNote: DEFAULT_TERMINAL_SECRETS_CONFIG.scanNote,
      customCommands: DEFAULT_TERMINAL_SECRETS_CONFIG.customCommands.map((c) => ({
        ...c,
        aliases: [...c.aliases],
        lines: [...c.lines],
      })),
      indexedClues: DEFAULT_TERMINAL_SECRETS_CONFIG.indexedClues.map((c) => ({ ...c })),
    });
    setStatusMsg('Padrões restaurados no rascunho. Clique em Salvar para aplicar.');
  };

  return (
    <section className="border border-green-700/50 bg-black/50 p-3.5 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-green-900/50 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 border border-green-500/70 bg-green-950/30 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4 text-green-400" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold tracking-[0.16em] uppercase text-green-300">
              Comandos Secretos &amp; Pistas do Terminal
            </h3>
            <p className="text-[9px] text-green-200/60 uppercase tracking-wider">
              Crie comandos ocultos, gerencie o índice de &quot;pistas&quot; / &quot;buscar&quot; e edite a varredura
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 px-2.5 py-1.5 border border-green-800/70 text-green-400 hover:border-green-400 text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            Padrões
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void persistDraft(draft)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500 text-black hover:bg-green-400 disabled:opacity-50 text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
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
              : 'border-green-500/60 bg-green-950/20 text-green-300'
          }`}
        >
          {statusMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'commands' as const, label: `Comandos (${draft.customCommands.length})` },
          { id: 'clues' as const, label: `Pistas & Busca (${draft.indexedClues.length})` },
          { id: 'scan' as const, label: 'Varredura (varrer)' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-2.5 py-1 border text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
              activeTab === t.id
                ? 'bg-green-500 text-black border-green-300'
                : 'border-green-900/60 text-green-400/80 hover:border-green-500'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'commands' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-green-900/45 bg-black/45 p-3">
            <p className="text-[9px] text-green-200/70 max-w-xl">
              Qualquer jogador que digitar exatamente o nome ou alias do comando no terminal verá as linhas configuradas, com glitch e código Morse opcional. Se marcar como <strong className="text-green-300">Oculto</strong>, ele não aparece em <code className="text-green-300">ajuda</code>.
            </p>
            <button
              type="button"
              onClick={handleAddCommand}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600/20 border border-green-500/70 text-green-200 hover:bg-green-500 hover:text-black text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
            >
              <Plus className="w-3 h-3" />
              Novo Comando
            </button>
          </div>

          {draft.customCommands.length === 0 ? (
            <div className="border border-dashed border-green-900/50 p-5 text-center text-[10px] text-green-200/50">
              Nenhum comando personalizado cadastrado.
            </div>
          ) : (
            draft.customCommands.map((cmd) => (
              <div key={cmd.id} className="border border-green-800/45 bg-black/45 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-green-900/40 pb-2">
                  <div className="text-[10px] font-bold text-green-300 uppercase tracking-wider">
                    &gt; {cmd.command || 'sem_nome'}
                    {cmd.hiddenFromHelp && (
                      <span className="ml-2 px-1.5 py-0.5 border border-amber-700/70 text-amber-300 text-[8px]">
                        SECRETO
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveCommand(cmd.id)}
                    className="flex items-center gap-1 px-2 py-1 border border-red-900/60 text-red-400 hover:border-red-400 text-[8px] font-bold uppercase cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                    Remover
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <label className="sm:col-span-3 block text-[9px] text-green-200/75">
                    Comando (sem espaços)
                    <input
                      value={cmd.command}
                      onChange={(e) =>
                        handleUpdateCommand(cmd.id, { command: normalizeCommandToken(e.target.value) })
                      }
                      className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-green-400 outline-none"
                    />
                  </label>
                  <label className="sm:col-span-4 block text-[9px] text-green-200/75">
                    Aliases (separados por vírgula)
                    <input
                      value={cmd.aliases.join(', ')}
                      onChange={(e) =>
                        handleUpdateCommand(cmd.id, {
                          aliases: e.target.value
                            .split(',')
                            .map((s) => normalizeCommandToken(s))
                            .filter(Boolean),
                        })
                      }
                      placeholder="ex.: linha00, estacao0"
                      className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-green-400 outline-none"
                    />
                  </label>
                  <label className="sm:col-span-3 block text-[9px] text-green-200/75">
                    Morse opcional (CW)
                    <input
                      value={cmd.morseText || ''}
                      onChange={(e) =>
                        handleUpdateCommand(cmd.id, { morseText: e.target.value.toUpperCase() })
                      }
                      placeholder="Ex.: ZERO"
                      className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-amber-300 uppercase focus:border-green-400 outline-none"
                    />
                  </label>
                  <label className="sm:col-span-2 block text-[9px] text-green-200/75">
                    Tom
                    <select
                      value={cmd.tone}
                      onChange={(e) =>
                        handleUpdateCommand(cmd.id, { tone: e.target.value as SecretCommandTone })
                      }
                      className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-green-400 outline-none"
                    >
                      <option value="normal">Normal</option>
                      <option value="success">Destaque</option>
                      <option value="error">Alerta</option>
                    </select>
                  </label>
                </div>

                <label className="block text-[9px] text-green-200/75">
                  Descrição curta (exibida em &quot;ajuda&quot; se não estiver oculto)
                  <input
                    value={cmd.description}
                    onChange={(e) => handleUpdateCommand(cmd.id, { description: e.target.value })}
                    className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-green-400 outline-none"
                  />
                </label>

                <label className="block text-[9px] text-green-200/75">
                  Linhas de resposta no terminal (uma por linha — use <code className="text-amber-300">||texto||</code> para censurar)
                  <textarea
                    rows={3}
                    value={cmd.lines.join('\n')}
                    onChange={(e) =>
                      handleUpdateCommand(cmd.id, { lines: e.target.value.split('\n') })
                    }
                    className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-green-300 focus:border-green-400 outline-none resize-y"
                  />
                </label>

                <AudioSlotEditor
                  label={`Áudio do comando "> ${cmd.command || 'segredo'}"`}
                  description="Opcional: envia ou vincula um áudio real que toca quando o jogador descobrir e executar este comando."
                  value={cmd.audio}
                  userId={userId}
                  previewId={`secret_cmd_${cmd.id}`}
                  activePreviewId={activePreviewId}
                  onPreviewStateChange={setActivePreviewId}
                  onChange={(next) => {
                    const updated: TerminalSecretsConfig = {
                      ...draft,
                      customCommands: draft.customCommands.map((c) =>
                        c.id === cmd.id ? { ...c, audio: next } : c
                      ),
                    };
                    setDraft(updated);
                    void persistDraft(
                      updated,
                      next
                        ? `Áudio aplicado no comando "${cmd.command}"!`
                        : `Áudio removido do comando "${cmd.command}".`
                    );
                  }}
                />

                <div className="flex flex-wrap gap-4 text-[9px] text-green-200/85">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cmd.hiddenFromHelp}
                      onChange={(e) =>
                        handleUpdateCommand(cmd.id, { hiddenFromHelp: e.target.checked })
                      }
                      className="accent-green-500"
                    />
                    Ocultar do comando &quot;ajuda&quot; (comando secreto)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cmd.triggerGlitch}
                      onChange={(e) =>
                        handleUpdateCommand(cmd.id, { triggerGlitch: e.target.checked })
                      }
                      className="accent-amber-500"
                    />
                    Acionar pulso de glitch ao executar
                  </label>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'clues' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-green-900/45 bg-black/45 p-3">
            <div className="flex items-center gap-2 text-[9px] text-green-200/75 max-w-xl">
              <Search className="w-3.5 h-3.5 text-green-400 shrink-0" />
              <span>
                Estes registros aparecem no comando <code className="text-green-300">pistas</code> e também dentro de <code className="text-green-300">buscar [termo]</code>. Itens ocultos só aparecem quando o jogador usa <code className="text-green-300">-a</code>.
              </span>
            </div>
            <button
              type="button"
              onClick={handleAddClue}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600/20 border border-green-500/70 text-green-200 hover:bg-green-500 hover:text-black text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
            >
              <Plus className="w-3 h-3" />
              Nova Pista
            </button>
          </div>

          {draft.indexedClues.map((clue) => (
            <div key={clue.id} className="border border-green-800/45 bg-black/45 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[10px] font-bold text-green-300 uppercase tracking-wider">
                  [{clue.code}] {clue.title}
                  {clue.hidden && (
                    <span className="ml-2 px-1.5 py-0.5 border border-amber-700/70 text-amber-300 text-[8px]">
                      EXIGE -a
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveClue(clue.id)}
                  aria-label="Remover pista"
                  className="p-1 border border-red-900/60 text-red-400 hover:border-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <label className="sm:col-span-2 block text-[9px] text-green-200/75">
                  Código
                  <input
                    value={clue.code}
                    onChange={(e) => handleUpdateClue(clue.id, { code: e.target.value.toUpperCase() })}
                    className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-amber-300 outline-none"
                  />
                </label>
                <label className="sm:col-span-3 block text-[9px] text-green-200/75">
                  Palavra-chave
                  <input
                    value={clue.keyword}
                    onChange={(e) => handleUpdateClue(clue.id, { keyword: e.target.value.toLowerCase() })}
                    className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-green-300 outline-none"
                  />
                </label>
                <label className="sm:col-span-4 block text-[9px] text-green-200/75">
                  Título
                  <input
                    value={clue.title}
                    onChange={(e) => handleUpdateClue(clue.id, { title: e.target.value })}
                    className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-green-300 outline-none"
                  />
                </label>
                <label className="sm:col-span-3 block text-[9px] text-green-200/75">
                  Origem
                  <input
                    value={clue.sourceLabel}
                    onChange={(e) => handleUpdateClue(clue.id, { sourceLabel: e.target.value })}
                    className="mt-1 w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-green-300 outline-none"
                  />
                </label>
              </div>
              <textarea
                rows={2}
                value={clue.text}
                onChange={(e) => handleUpdateClue(clue.id, { text: e.target.value })}
                className="w-full bg-black border border-green-900/60 px-2 py-1 text-[10px] text-green-300 outline-none resize-y"
              />
              <label className="flex items-center gap-2 text-[9px] text-green-200/85 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clue.hidden}
                  onChange={(e) => handleUpdateClue(clue.id, { hidden: e.target.checked })}
                  className="accent-amber-500"
                />
                Oculta (só aparece usando &quot;pistas -a&quot; ou &quot;buscar -a&quot;)
              </label>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'scan' && (
        <div className="border border-green-900/45 bg-black/45 p-3 space-y-2.5">
          <div className="text-[10px] font-bold text-green-300 uppercase tracking-widest">
            Nota exibida ao executar &quot;varrer&quot; / &quot;scan&quot;
          </div>
          <p className="text-[9px] text-green-200/65">
            O comando <code className="text-green-300">varrer</code> lista automaticamente as emissoras públicas e rádios extras marcadas como visíveis, sem revelar frequências ocultas. Use este texto para deixar uma pista sutil de sintonia.
          </p>
          <textarea
            rows={3}
            value={draft.scanNote}
            onChange={(e) => setDraft({ ...draft, scanNote: e.target.value })}
            className="w-full bg-black border border-green-900/60 px-2 py-1.5 text-[10px] text-green-300 focus:border-green-400 outline-none resize-y"
          />
        </div>
      )}
    </section>
  );
};
