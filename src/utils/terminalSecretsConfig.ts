import type { AudioAssetRef } from './audioAssetStore';

export type SecretCommandTone = 'normal' | 'success' | 'error';

export interface CustomSecretCommand {
  id: string;
  command: string;
  aliases: string[];
  description: string;
  hiddenFromHelp: boolean;
  tone: SecretCommandTone;
  lines: string[];
  triggerGlitch: boolean;
  morseText?: string;
  audio?: AudioAssetRef | null;
}

export interface TerminalClueEntry {
  id: string;
  code: string;
  keyword: string;
  title: string;
  text: string;
  sourceLabel: string;
  hidden: boolean;
}

export interface TerminalSecretsConfig {
  customCommands: CustomSecretCommand[];
  indexedClues: TerminalClueEntry[];
  scanNote: string;
}

export const TERMINAL_SECRETS_COLLECTION = 'system_config';
export const TERMINAL_SECRETS_DOC_ID = 'terminal_secrets';

export const DEFAULT_TERMINAL_SECRETS_CONFIG: TerminalSecretsConfig = {
  scanNote:
    'VARREDURA CONCLUÍDA: Instabilidade periódica detectada próximo à borda inferior da faixa FM. Evite sintonizar portadoras não marcadas no mostrador.',
  customCommands: [
    {
      id: 'cmd_zero_default',
      command: 'zero',
      aliases: ['linha00', 'estacao0'],
      description: 'Registro interno da Estação Zero',
      hiddenFromHelp: true,
      tone: 'success',
      triggerGlitch: false,
      morseText: 'ZERO',
      lines: [
        '================================================',
        'PSI // REGISTRO FANTASMA: LINHA 00',
        '================================================',
        'Este ramal foi desligado dos painéis públicos em',
        'setembro de 1977, mas o transmissor continua',
        'respondendo em onda curta quando alguém pergunta.',
        'DICA: Nem toda resposta está visível sem "-a".',
      ],
    },
  ],
  indexedClues: [
    {
      id: 'clue_01',
      code: 'PST-01',
      keyword: 'oculto',
      title: 'Notas de Manutenção sobre Pastas Ocultas',
      text: 'Operadores do turno da madrugada costumam ocultar diretórios com ponto inicial. Use "ls -a" ou "buscar -a" para inspecioná-los.',
      sourceLabel: 'BANCO DE BANCADA // 1977',
      hidden: false,
    },
    {
      id: 'clue_02',
      code: 'PST-02',
      keyword: 'morse',
      title: 'Tabela Auxiliar de Onda Contínua (CW)',
      text: 'Sinais modulados em CW podem ser convertidos diretamente no terminal usando o comando "decodificar [sequência]".',
      sourceLabel: 'MANUAL DE RÁDIO // 1977',
      hidden: false,
    },
    {
      id: 'clue_03',
      code: 'PST-03',
      keyword: 'relogio',
      title: 'Registro Residual da Madrugada',
      text: 'O cristal de quartzo da Estação Zero trava sempre na mesma referência histórica. Um alerta silencioso costuma surgir às 03:01.',
      sourceLabel: 'ARQUIVO INTERNO .log',
      hidden: true,
    },
  ],
};

export const normalizeCommandToken = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9_-]/g, '');

const safeTone = (val: unknown, fallback: SecretCommandTone): SecretCommandTone =>
  val === 'normal' || val === 'success' || val === 'error' ? val : fallback;

const safeAudioRef = (val: unknown): AudioAssetRef | null => {
  if (!val || typeof val !== 'object') return null;
  const rec = val as Partial<AudioAssetRef>;
  if (rec.sourceType === 'url' && typeof rec.url === 'string' && rec.url.trim()) {
    return {
      sourceType: 'url',
      url: rec.url.trim(),
      fileName: typeof rec.fileName === 'string' ? rec.fileName : undefined,
      mimeType: typeof rec.mimeType === 'string' ? rec.mimeType : undefined,
    };
  }
  if (rec.sourceType === 'upload' && typeof rec.assetId === 'string' && rec.assetId.trim()) {
    return {
      sourceType: 'upload',
      assetId: rec.assetId.trim(),
      fileName: typeof rec.fileName === 'string' ? rec.fileName : undefined,
      mimeType: typeof rec.mimeType === 'string' ? rec.mimeType : undefined,
      sizeBytes: typeof rec.sizeBytes === 'number' ? rec.sizeBytes : undefined,
    };
  }
  return null;
};

const safeCustomCommands = (
  val: unknown,
  fallback: CustomSecretCommand[]
): CustomSecretCommand[] => {
  if (!Array.isArray(val)) return fallback;
  const out: CustomSecretCommand[] = [];
  for (const item of val) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<CustomSecretCommand>;
    const command = typeof rec.command === 'string' ? normalizeCommandToken(rec.command) : '';
    if (!command) continue;
    const aliases = Array.isArray(rec.aliases)
      ? rec.aliases
          .filter((a): a is string => typeof a === 'string')
          .map(normalizeCommandToken)
          .filter((a) => a.length > 0 && a !== command)
      : [];
    const lines = Array.isArray(rec.lines)
      ? rec.lines.filter((l): l is string => typeof l === 'string').map((l) => l.trim()).filter(Boolean)
      : [];
    out.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `cmd_${out.length}`,
      command,
      aliases,
      description:
        typeof rec.description === 'string' ? rec.description.trim() : 'Comando personalizado',
      hiddenFromHelp: typeof rec.hiddenFromHelp === 'boolean' ? rec.hiddenFromHelp : true,
      tone: safeTone(rec.tone, 'normal'),
      lines: lines.length > 0 ? lines : ['Resposta vazia.'],
      triggerGlitch: Boolean(rec.triggerGlitch),
      morseText:
        typeof rec.morseText === 'string' ? rec.morseText.trim().toUpperCase() : '',
      audio: safeAudioRef(rec.audio),
    });
  }
  return out;
};

const safeClues = (val: unknown, fallback: TerminalClueEntry[]): TerminalClueEntry[] => {
  if (!Array.isArray(val)) return fallback;
  const out: TerminalClueEntry[] = [];
  for (const item of val) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<TerminalClueEntry>;
    const title = typeof rec.title === 'string' ? rec.title.trim() : '';
    const text = typeof rec.text === 'string' ? rec.text.trim() : '';
    if (!title && !text) continue;
    out.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `clue_${out.length}`,
      code:
        typeof rec.code === 'string' && rec.code.trim()
          ? rec.code.trim().toUpperCase()
          : `PST-${String(out.length + 1).padStart(2, '0')}`,
      keyword:
        typeof rec.keyword === 'string' ? rec.keyword.trim().toLowerCase() : '',
      title: title || 'Anotação de pista',
      text: text || '...',
      sourceLabel:
        typeof rec.sourceLabel === 'string' && rec.sourceLabel.trim()
          ? rec.sourceLabel.trim()
          : 'ARQUIVO PSI',
      hidden: Boolean(rec.hidden),
    });
  }
  return out;
};

export const mergeTerminalSecretsConfig = (raw: unknown): TerminalSecretsConfig => {
  const base = DEFAULT_TERMINAL_SECRETS_CONFIG;
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<TerminalSecretsConfig>;
  return {
    scanNote:
      typeof data.scanNote === 'string' && data.scanNote.trim()
        ? data.scanNote.trim()
        : base.scanNote,
    customCommands: safeCustomCommands(data.customCommands, base.customCommands),
    indexedClues: safeClues(data.indexedClues, base.indexedClues),
  };
};

const MORSE_TO_CHAR: Record<string, string> = {
  '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E',
  '..-.': 'F', '--.': 'G', '....': 'H', '..': 'I', '.---': 'J',
  '-.-': 'K', '.-..': 'L', '--': 'M', '-.': 'N', '---': 'O',
  '.--.': 'P', '--.-': 'Q', '.-.': 'R', '...': 'S', '-': 'T',
  '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X', '-.--': 'Y',
  '--..': 'Z', '-----': '0', '.----': '1', '..---': '2', '...--': '3',
  '....-': '4', '.....': '5', '-....': '6', '--...': '7', '---..': '8',
  '----.': '9',
};

export const looksLikeMorse = (raw: string): boolean => {
  const cleaned = raw.trim();
  if (!cleaned) return false;
  return /^[.\-\/\s]+$/.test(cleaned) && /[.\-]/.test(cleaned);
};

export const decodeFromMorse = (raw: string): string =>
  raw
    .trim()
    .split(/\s*\/\s*|\s{3,}/)
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => MORSE_TO_CHAR[token] || '?')
        .join('')
    )
    .join(' ');
