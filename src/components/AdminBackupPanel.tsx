import * as React from 'react';
import { useRef, useState } from 'react';
import { ArchiveRestore, CheckCircle2, Download, FileJson, Upload } from 'lucide-react';
import { db, doc, serverTimestamp, setDoc } from '../firebase';
import {
  RADIO_CONFIG_DOC_COLLECTION,
  RADIO_CONFIG_DOC_ID,
  type StationRadioConfig,
} from '../utils/radioConfig';
import {
  TERMINAL_SECRETS_COLLECTION,
  TERMINAL_SECRETS_DOC_ID,
  type TerminalSecretsConfig,
} from '../utils/terminalSecretsConfig';
import {
  FLOPPY_DISKS_COLLECTION,
  FLOPPY_DISKS_DOC_ID,
  type FloppyDisksConfig,
} from '../utils/floppyDiskConfig';
import {
  RAM_MINIGAME_COLLECTION,
  RAM_MINIGAME_DOC_ID,
  type RamMinigameConfig,
} from '../utils/ramMinigameConfig';
import {
  buildAdminBackupPayload,
  parseAdminBackupFile,
  type ParsedAdminBackup,
} from '../utils/liveArgEventsConfig';

interface AdminBackupPanelProps {
  userId: string;
  radioConfig: StationRadioConfig;
  secretsConfig: TerminalSecretsConfig;
  floppyConfig: FloppyDisksConfig;
  ramConfig: RamMinigameConfig;
  onLog?: (msg: string, type?: 'success' | 'error' | 'output') => void;
}

export const AdminBackupPanel: React.FC<AdminBackupPanelProps> = ({
  userId,
  radioConfig,
  secretsConfig,
  floppyConfig,
  ramConfig,
  onLog,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedAdminBackup | null>(null);
  const [selected, setSelected] = useState({
    radio: true,
    terminalSecrets: true,
    floppyDisks: true,
    ramMinigame: true,
  });
  const [restoring, setRestoring] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const handleExport = () => {
    try {
      const payload = buildAdminBackupPayload({
        radio: radioConfig,
        terminalSecrets: secretsConfig,
        floppyDisks: floppyConfig,
        ramMinigame: ramConfig,
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `psi-terminal-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg({ text: `Backup exportado com sucesso (${stamp}).`, tone: 'ok' });
      onLog?.('ADM: Backup JSON das configurações exportado.', 'success');
    } catch (err: any) {
      const msg = err?.message || 'Falha ao gerar backup JSON.';
      setStatusMsg({ text: `Erro: ${msg}`, tone: 'err' });
      onLog?.(`ERRO ADM: ${msg}`, 'error');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusMsg(null);
    try {
      const text = await file.text();
      const backup = parseAdminBackupFile(text);
      setParsed(backup);
      setSelected({
        radio: Boolean(backup.radio),
        terminalSecrets: Boolean(backup.terminalSecrets),
        floppyDisks: Boolean(backup.floppyDisks),
        ramMinigame: Boolean(backup.ramMinigame),
      });
      setStatusMsg({
        text: `Arquivo "${file.name}" validado. Confirme quais módulos deseja restaurar.`,
        tone: 'ok',
      });
    } catch (err: any) {
      setParsed(null);
      setStatusMsg({
        text: `Erro ao ler arquivo: ${err?.message || 'JSON inválido.'}`,
        tone: 'err',
      });
    }
  };

  const handleRestore = async () => {
    if (!parsed) return;
    const tasks: Array<Promise<void>> = [];
    const restoredLabels: string[] = [];

    if (selected.radio && parsed.radio) {
      tasks.push(
        setDoc(doc(db, RADIO_CONFIG_DOC_COLLECTION, RADIO_CONFIG_DOC_ID), {
          ...parsed.radio,
          updatedBy: userId,
          updatedAt: serverTimestamp(),
        })
      );
      restoredLabels.push('Rádio');
    }
    if (selected.terminalSecrets && parsed.terminalSecrets) {
      tasks.push(
        setDoc(doc(db, TERMINAL_SECRETS_COLLECTION, TERMINAL_SECRETS_DOC_ID), {
          ...parsed.terminalSecrets,
          updatedBy: userId,
          updatedAt: serverTimestamp(),
        })
      );
      restoredLabels.push('Comandos & Pistas');
    }
    if (selected.floppyDisks && parsed.floppyDisks) {
      tasks.push(
        setDoc(doc(db, FLOPPY_DISKS_COLLECTION, FLOPPY_DISKS_DOC_ID), {
          ...parsed.floppyDisks,
          updatedBy: userId,
          updatedAt: serverTimestamp(),
        })
      );
      restoredLabels.push('Disquetes');
    }
    if (selected.ramMinigame && parsed.ramMinigame) {
      tasks.push(
        setDoc(doc(db, RAM_MINIGAME_COLLECTION, RAM_MINIGAME_DOC_ID), {
          ...parsed.ramMinigame,
          updatedBy: userId,
          updatedAt: serverTimestamp(),
        })
      );
      restoredLabels.push('Minigame de RAM');
    }

    if (tasks.length === 0) {
      setStatusMsg({ text: 'Selecione pelo menos uma seção para restaurar.', tone: 'err' });
      return;
    }

    setRestoring(true);
    try {
      await Promise.all(tasks);
      setParsed(null);
      const summary = restoredLabels.join(', ');
      setStatusMsg({ text: `Restauração concluída: ${summary}.`, tone: 'ok' });
      onLog?.(`ADM: Configurações restauradas via JSON (${summary}).`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Falha ao gravar configurações restauradas.';
      setStatusMsg({ text: `Erro: ${msg}`, tone: 'err' });
      onLog?.(`ERRO ADM: ${msg}`, 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <section
      aria-label="Backup e restauração JSON das configurações ADM"
      className="border border-emerald-900/50 bg-emerald-950/10 p-4 space-y-3 relative overflow-hidden"
    >
      <div className="absolute top-0 left-0 w-1 h-full bg-emerald-400/70" />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/35 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold tracking-[0.18em] uppercase text-emerald-200">
            <FileJson className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>Backup &amp; Restauração (JSON)</span>
          </div>
          <p className="text-[9px] text-emerald-100/60 mt-0.5">
            Salve ou restaure em um clique as configurações de Rádio, Comandos &amp; Pistas, Disquetes e Minigame de RAM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            data-testid="admin-backup-import-btn"
            className="px-2.5 py-1.5 border border-amber-500/80 bg-amber-950/35 hover:bg-amber-400 hover:text-black text-amber-100 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Upload className="w-3 h-3" /> Importar JSON
          </button>
          <button
            type="button"
            onClick={handleExport}
            data-testid="admin-backup-export-btn"
            className="px-3 py-1.5 border border-emerald-400/85 bg-emerald-950/45 hover:bg-emerald-400 hover:text-black text-emerald-100 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" /> Exportar JSON
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-2.5 py-1.5 border bg-black/70 text-[10px] flex items-center gap-1.5 ${
            statusMsg.tone === 'ok'
              ? 'border-emerald-700/75 text-emerald-200'
              : 'border-red-700/75 text-red-200'
          }`}
        >
          {statusMsg.tone === 'ok' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {parsed && (
        <div className="border border-amber-800/60 bg-black/60 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] text-amber-200">
            <span className="font-bold uppercase tracking-wider">
              Prévia da restauração
            </span>
            {parsed.exportedAt && (
              <span className="font-mono text-zinc-400">
                Exportado: {new Date(parsed.exportedAt).toLocaleString('pt-BR')}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[10px]">
            {(
              [
                { key: 'radio', label: 'Rádio & Faixas', present: Boolean(parsed.radio) },
                { key: 'terminalSecrets', label: 'Comandos & Pistas', present: Boolean(parsed.terminalSecrets) },
                { key: 'floppyDisks', label: 'Disquetes (A/B/C)', present: Boolean(parsed.floppyDisks) },
                { key: 'ramMinigame', label: 'Minigame de RAM', present: Boolean(parsed.ramMinigame) },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className={`flex items-center gap-2 border px-2.5 py-2 ${
                  item.present
                    ? 'border-emerald-800/60 bg-emerald-950/15 text-emerald-100 cursor-pointer'
                    : 'border-zinc-900 bg-zinc-950/50 text-zinc-600 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!item.present}
                  checked={item.present && selected[item.key]}
                  onChange={(e) =>
                    setSelected((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="accent-emerald-400"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setParsed(null)}
              className="px-2.5 py-1 border border-zinc-700 text-zinc-300 hover:border-zinc-400 text-[9px] font-bold uppercase cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleRestore()}
              disabled={restoring}
              className="px-3 py-1 border border-emerald-400 bg-emerald-950/55 hover:bg-emerald-400 hover:text-black text-emerald-100 text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
            >
              <ArchiveRestore className="w-3 h-3" />
              {restoring ? 'Restaurando...' : 'Restaurar selecionados'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
