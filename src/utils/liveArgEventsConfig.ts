import {
  mergeStationRadioConfig,
  type StationRadioConfig,
} from './radioConfig';
import {
  mergeTerminalSecretsConfig,
  type TerminalSecretsConfig,
} from './terminalSecretsConfig';
import {
  mergeFloppyDisksConfig,
  type FloppyDisksConfig,
} from './floppyDiskConfig';
import {
  mergeRamMinigameConfig,
  type RamMinigameConfig,
} from './ramMinigameConfig';

export const LIVE_ARG_EVENT_COLLECTION = 'system_config';
export const LIVE_ARG_EVENT_DOC_ID = 'live_arg_event';

export type LiveArgEventKind = 'crt_alert' | 'narrative_drop' | 'ram_trigger';
export type LiveArgEventSeverity = 'info' | 'warning' | 'critical';
export type RemoteRamTierOption = 'auto' | 1 | 2 | 3;

export interface LiveArgEventPayload {
  id: string;
  active: boolean;
  kind: LiveArgEventKind;
  severity: LiveArgEventSeverity;
  targetUid: string; // 'all' or specific player UID
  chapterCode: string;
  title: string;
  message: string;
  clueHint?: string;
  autoCloseSec: number; // 0 = manual close, otherwise 5..60
  triggerGlitch: boolean;
  ramForceTier: RemoteRamTierOption;
  ramEnigmaLabel?: string;
  createdBy?: string;
  createdAtMs: number;
}

export interface InterceptedTransmissionRecord {
  id: string;
  chapterCode: string;
  title: string;
  message: string;
  clueHint?: string;
  severity: LiveArgEventSeverity;
  kind: 'crt_alert' | 'narrative_drop';
  receivedAtMs: number;
}

export interface ArgNarrativePreset {
  id: string;
  label: string;
  kind: LiveArgEventKind;
  severity: LiveArgEventSeverity;
  chapterCode: string;
  title: string;
  message: string;
  clueHint?: string;
  autoCloseSec: number;
  triggerGlitch: boolean;
  ramForceTier: RemoteRamTierOption;
  ramEnigmaLabel?: string;
}

export const ARG_NARRATIVE_PRESETS: ArgNarrativePreset[] = [
  {
    id: 'preset_station_zero',
    label: 'Estação Zero',
    kind: 'crt_alert',
    severity: 'warning',
    chapterCode: 'CAP-01 // SINAL',
    title: 'INTERFERÊNCIA NA ESTAÇÃO ZERO',
    message:
      'Atenção, operadores. Detectamos uma portadora fantasma fora da grade de 1977.\nRegistros antigos indicam que dois códigos curtos abririam o setor selado.\nNão desligue o terminal enquanto a varredura estiver ativa.',
    clueHint: 'Consulte o arquivo de erro e teste o comando "dossie" no console.',
    autoCloseSec: 0,
    triggerGlitch: true,
    ramForceTier: 'auto',
  },
  {
    id: 'preset_vagao_04',
    label: 'Vagão 04 (03:01)',
    kind: 'narrative_drop',
    severity: 'info',
    chapterCode: 'CAP-02 // ECO',
    title: 'TRANSMISSÃO RECUPERADA — 03:01:00',
    message:
      'PASSAGEIRO... VOCÊ ESTÁ OUVINDO?\nA fita magnética do Vagão 04 continua rodando mesmo após o desligamento.\nSe o bilhete for verdadeiro, o disco C guarda o que tentaram apagar da rota para Éden.',
    clueHint: 'Anote as sequências descobertas no NOTAS.TXT e fixe até 5 registros.',
    autoCloseSec: 0,
    triggerGlitch: false,
    ramForceTier: 'auto',
  },
  {
    id: 'preset_ram_breach',
    label: 'Invasão 640K',
    kind: 'ram_trigger',
    severity: 'critical',
    chapterCode: 'CAP-03 // BRECHA',
    title: 'INJEÇÃO REMOTA DE POPUPS',
    message:
      'A entidade detectou sua conexão e está tentando saturar os 640K de memória do console.',
    autoCloseSec: 0,
    triggerGlitch: true,
    ramForceTier: 'auto',
    ramEnigmaLabel: 'INTERCEPTAÇÃO REMOTA',
  },
  {
    id: 'preset_red_protocol',
    label: 'Alerta Vermelho',
    kind: 'crt_alert',
    severity: 'critical',
    chapterCode: 'CAP-04 // CRISE',
    title: 'PROTOCOLO DE EMERGÊNCIA PSI ATIVO',
    message:
      'FALHA CRÍTICA DE CONTENÇÃO NO SETOR B.\nTodas as linhas auxiliares foram redirecionadas para o console principal.\nSalve suas pistas fixadas imediatamente. O próximo reinício não será acidental.',
    clueHint: 'Apenas notas fixadas (até 5) sobrevivem a um colapso de RAM.',
    autoCloseSec: 20,
    triggerGlitch: true,
    ramForceTier: 'auto',
  },
];

export const BUILTIN_DOSSIER_ENTRIES = [
  {
    code: 'ARQ-00',
    title: 'DIRETRIZ INICIAL // 1977',
    text: 'O mainframe PSI-DOS opera em loop desde o incidente das 03:01. Arquivos marcados como selados exigem leitura cuidadosa e uso conjunto dos disquetes.',
  },
  {
    code: 'ARQ-01',
    title: 'FREQUÊNCIAS FANTASMAS',
    text: 'Relatos antigos mencionam transmissões curtas fora da grade comercial do rádio. Sintonize com calma e registre qualquer sequência numérica no NOTAS.TXT.',
  },
  {
    code: 'ARQ-02',
    title: 'PROTOCOLO DE MEMÓRIA 640K',
    text: 'Ao investigar enigmas avançados, janelas intrusivas podem tentar consumir a RAM do terminal. Notas fixadas (até 5) permanecem intactas mesmo após reinicialização forçada.',
  },
];

export const parseLiveArgEvent = (raw: unknown): LiveArgEventPayload | null => {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const id = typeof data.id === 'string' && data.id.trim() ? data.id.trim() : '';
  if (!id) return null;

  const kind: LiveArgEventKind =
    data.kind === 'narrative_drop' || data.kind === 'ram_trigger'
      ? data.kind
      : 'crt_alert';
  const severity: LiveArgEventSeverity =
    data.severity === 'info' || data.severity === 'critical'
      ? data.severity
      : 'warning';
  const ramForceTier: RemoteRamTierOption =
    data.ramForceTier === 1 || data.ramForceTier === 2 || data.ramForceTier === 3
      ? data.ramForceTier
      : 'auto';

  const autoCloseRaw = typeof data.autoCloseSec === 'number' && Number.isFinite(data.autoCloseSec)
    ? Math.round(data.autoCloseSec)
    : 0;
  const autoCloseSec = autoCloseRaw <= 0 ? 0 : Math.max(5, Math.min(60, autoCloseRaw));

  return {
    id,
    active: Boolean(data.active),
    kind,
    severity,
    targetUid:
      typeof data.targetUid === 'string' && data.targetUid.trim()
        ? data.targetUid.trim()
        : 'all',
    chapterCode:
      typeof data.chapterCode === 'string' && data.chapterCode.trim()
        ? data.chapterCode.trim().slice(0, 32).toUpperCase()
        : 'SINAL // AO VIVO',
    title:
      typeof data.title === 'string' && data.title.trim()
        ? data.title.trim().slice(0, 90)
        : 'INTERCEPTAÇÃO DO SISTEMA',
    message: typeof data.message === 'string' ? data.message.slice(0, 800) : '',
    clueHint:
      typeof data.clueHint === 'string' && data.clueHint.trim()
        ? data.clueHint.trim().slice(0, 220)
        : undefined,
    autoCloseSec,
    triggerGlitch: typeof data.triggerGlitch === 'boolean' ? data.triggerGlitch : true,
    ramForceTier,
    ramEnigmaLabel:
      typeof data.ramEnigmaLabel === 'string' && data.ramEnigmaLabel.trim()
        ? data.ramEnigmaLabel.trim().slice(0, 60)
        : undefined,
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
    createdAtMs:
      typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs)
        ? data.createdAtMs
        : 0,
  };
};

// --- ADM JSON Backup & Restore ---

export interface AdminConfigBackupFile {
  schema: 'psi-terminal-admin-backup';
  version: 1;
  exportedAt: string;
  sections: {
    radio?: StationRadioConfig;
    terminalSecrets?: TerminalSecretsConfig;
    floppyDisks?: FloppyDisksConfig;
    ramMinigame?: RamMinigameConfig;
  };
}

export const buildAdminBackupPayload = (input: {
  radio: StationRadioConfig;
  terminalSecrets: TerminalSecretsConfig;
  floppyDisks: FloppyDisksConfig;
  ramMinigame: RamMinigameConfig;
}): AdminConfigBackupFile => ({
  schema: 'psi-terminal-admin-backup',
  version: 1,
  exportedAt: new Date().toISOString(),
  sections: {
    radio: input.radio,
    terminalSecrets: input.terminalSecrets,
    floppyDisks: input.floppyDisks,
    ramMinigame: input.ramMinigame,
  },
});

export interface ParsedAdminBackup {
  exportedAt: string | null;
  radio?: StationRadioConfig;
  terminalSecrets?: TerminalSecretsConfig;
  floppyDisks?: FloppyDisksConfig;
  ramMinigame?: RamMinigameConfig;
}

export const parseAdminBackupFile = (rawText: string): ParsedAdminBackup => {
  const json = JSON.parse(rawText);
  if (!json || typeof json !== 'object') {
    throw new Error('Arquivo JSON inválido.');
  }
  const obj = json as Record<string, unknown>;
  const root =
    obj.sections && typeof obj.sections === 'object'
      ? (obj.sections as Record<string, unknown>)
      : obj;

  const result: ParsedAdminBackup = {
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
  };

  if (root.radio && typeof root.radio === 'object') {
    result.radio = mergeStationRadioConfig(root.radio);
  }
  if (root.terminalSecrets && typeof root.terminalSecrets === 'object') {
    result.terminalSecrets = mergeTerminalSecretsConfig(root.terminalSecrets);
  }
  if (root.floppyDisks && typeof root.floppyDisks === 'object') {
    result.floppyDisks = mergeFloppyDisksConfig(root.floppyDisks);
  }
  if (root.ramMinigame && typeof root.ramMinigame === 'object') {
    result.ramMinigame = mergeRamMinigameConfig(root.ramMinigame);
  }

  if (
    !result.radio &&
    !result.terminalSecrets &&
    !result.floppyDisks &&
    !result.ramMinigame
  ) {
    throw new Error('Nenhuma seção reconhecida (radio, terminalSecrets, floppyDisks ou ramMinigame).');
  }

  return result;
};
