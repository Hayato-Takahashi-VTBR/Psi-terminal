import type { AudioAssetRef } from './audioAssetStore';
import type { FileStamp } from '../components/RetroFileViewer';

export interface FloppyDiskFile {
  id: string;
  name: string;
  content: string;
  stamp?: FileStamp | null;
  audio?: AudioAssetRef | null;
}

export interface FloppyDiskDef {
  id: string;
  driveLabel: string;
  label: string;
  code: string;
  hint: string;
  mountMessage: string;
  triggerGlitch?: boolean;
  requiresDiskIds?: string[];
  unlockFileIds?: string[];
  files: FloppyDiskFile[];
}

export interface FloppyDisksConfig {
  disks: FloppyDiskDef[];
}

export const FLOPPY_DISKS_COLLECTION = 'system_config';
export const FLOPPY_DISKS_DOC_ID = 'floppy_disks';

export const normalizeDriverCode = (raw: string): string =>
  raw
    .trim()
    .toUpperCase()
    .replace(/[\s\-_:./\\]+/g, '');

const SPECIAL_DISK_C_FILES: FloppyDiskFile[] = [
  {
    id: 'disk_c_0301',
    name: 'REGISTRO_0301_C.LOG',
    stamp: 'sigiloso',
    content: [
      '================================================',
      'PSI // INTERCEPTAÇÃO INTERNA — CARIMBO 03:01:00',
      'ORIGEM: TRONCO 00 / ESTAÇÃO ZERO',
      '================================================',
      '',
      '[03:00:54] VERIFICANDO BAIA A: .... OK (47 19)',
      '[03:00:57] VERIFICANDO BAIA B: .... OK (83 05)',
      '[03:01:00] PARIDADE DUPLA CONFIRMADA.',
      '',
      'MENSAGEM EM CLARO:',
      '"Se você está lendo esta trilha, conseguiu manter',
      'o terminal de pé depois da falha da bilheteira e',
      'da sobrecarga do rádio. Não confie apenas no que',
      'aparece em ls — o que precisa ser escondido fica',
      'atrás dos pontos e dos códigos de driver."',
      '',
      'ECO DE CÓDIGO RECEBIDO:',
      '... . - --- .-. / --- -.-',
      '================================================',
    ].join('\n'),
  },
  {
    id: 'disk_c_manifesto',
    name: 'MANIFESTO_NOITE.TXT',
    stamp: 'restrito',
    content: [
      '================================================',
      'MEMORANDO DO TURNO FECHADO — 14/09/1977',
      'PARA: PRÓXIMO OPERADOR DA ESTAÇÃO ZERO',
      '================================================',
      '',
      'O compartimento C:\\ só deve permanecer montado',
      'enquanto as duas chaves físicas estiverem ativas.',
      '',
      'REGISTRO DE AUDITORIA:',
      '- Setor da fachada (A:\\): ||comprometido no tridente||',
      '- Setor do receptor (B:\\): ||desviado pela portadora||',
      '- Setor combinado (C:\\):   ||aberto para investigação||',
      '',
      'INSTRUÇÃO FINAL:',
      'Use o comando "decodificar" no terminal para ler',
      'qualquer transmissão em morse capturada e mantenha',
      'seu bloco de notas atualizado com os códigos',
      'encontrados. O próximo capítulo dependerá deles.',
      '================================================',
    ].join('\n'),
  },
];

export const DEFAULT_FLOPPY_DISKS_CONFIG: FloppyDisksConfig = {
  disks: [
    {
      id: 'floppy_a',
      driveLabel: 'A:',
      label: 'DISK_01 // FACHADA',
      code: '47 19',
      hint: 'Fragmento recuperado após a queda da bilheteira (ERRO_01.LOG).',
      mountMessage: 'SETOR A:\\ MONTADO — Trilha magnética #001 verificada sem perda crítica.',
      triggerGlitch: false,
      unlockFileIds: [],
      files: [
        {
          id: 'disk_a_manifesto',
          name: 'MANIFESTO_01.TXT',
          stamp: 'confidencial',
          content: [
            '================================================',
            'PSI // UNIDADE A:\\ — MANIFESTO DE FACHADA',
            'DATA: 14/09/1977 // SETOR: BILHETEIRA',
            '================================================',
            '',
            'Este disquete contém o espelho de boot que mantinha',
            'a bilheteira pública isolada do terminal interno.',
            '',
            'REGISTRO DO TÉCNICO:',
            'Alguém forçou a sequência de segurança no tridente',
            'até o relé externo abrir. O código ||47 19|| era o',
            'identificador físico gravado na etiqueta deste disco.',
            '',
            'OBSERVAÇÃO:',
            'Um segundo disquete de recuperação foi arquivado',
            'na baia B:\\ durante a falha do receptor auxiliar FM.',
            'Consulte o segundo registro de erro caso ele surja.',
            '================================================',
          ].join('\n'),
        },
        {
          id: 'disk_a_nota',
          name: 'NOTA_SETOR_A.LOG',
          stamp: 'arquivado',
          content: [
            'PSI // LOG DE VERIFICAÇÃO — UNIDADE A:',
            '------------------------------------------------',
            '01. Controle de integridade do setor 00: OK',
            '02. Canal de manutenção interna: PARCIAL',
            '03. Referência cruzada com unidade B:\\: PENDENTE',
            '',
            'AVISO:',
            'Não descarte a etiqueta numérica deste disco.',
            'O par ||47 19|| deverá ser mantido junto ao',
            'fragmento da segunda unidade para futuras travas.',
            '------------------------------------------------',
          ].join('\n'),
        },
      ],
    },
    {
      id: 'floppy_b',
      driveLabel: 'B:',
      label: 'DISK_02 // RESSONÂNCIA',
      code: '83 05',
      hint: 'Fragmento isolado na sobrecarga do receptor auxiliar (ERRO_02.LOG).',
      mountMessage: 'SETOR B:\\ MONTADO — Fita auxiliar restaurada a partir do buffer corrompido.',
      triggerGlitch: true,
      unlockFileIds: [],
      files: [
        {
          id: 'disk_b_relatorio',
          name: 'RELATORIO_02.TXT',
          stamp: 'sigiloso',
          content: [
            '================================================',
            'PSI // UNIDADE B:\\ — RELATÓRIO DE RESSONÂNCIA',
            'REF: RECEPTOR AUXILIAR FM // LINHA 00',
            '================================================',
            '',
            'Após a queda provocada pela portadora de áudio,',
            'os dados residuais do buffer foram gravados neste',
            'disquete auxiliar sob o driver ||83 05||.',
            '',
            'ANÁLISE PRELIMINAR:',
            'As duas unidades (A:\\ e B:\\) pertencem ao mesmo',
            'lote de manutenção de 1977. Quando reunidos na',
            'ordem dos erros, os identificadores formam a chave',
            'composta: ||47 19 83 05||.',
            '',
            'Mantenha os registros salvos no bloco de notas.',
            '================================================',
          ].join('\n'),
        },
        {
          id: 'disk_b_tabela',
          name: 'TABELA_DRIVERS.INI',
          stamp: 'restrito',
          content: [
            '[DRIVERS_1977]',
            'UNIDADE_A=MONTADA // REF_ERRO_01',
            'UNIDADE_B=MONTADA // REF_ERRO_02',
            'ESTADO_BARRAMENTO=ESTAVEL',
            'SLOTS_EXPANSAO=DISPONIVEL',
            '',
            '; Novos disquetes podem ser inseridos na baia',
            '; assim que outros códigos de driver forem emitidos.',
          ].join('\n'),
        },
      ],
    },
    {
      id: 'floppy_c',
      driveLabel: 'C:',
      label: 'DISK_03 // ARQUIVO SELADO A+B',
      code: '47 19 83 05',
      hint: 'Requer as baias A: e B: montadas. Una os dois fragmentos na ordem dos erros.',
      mountMessage: 'SETOR C:\\ MONTADO — Validação dupla A:+B: concluída. Pasta especial do arquivo selado liberada.',
      triggerGlitch: true,
      requiresDiskIds: ['floppy_a', 'floppy_b'],
      unlockFileIds: [],
      files: [
        {
          id: 'disk_c_dossie',
          name: 'DOSSIE_CONJUNTO.TXT',
          stamp: 'sigiloso',
          content: [
            '================================================',
            'PSI // UNIDADE C:\\ — DOSSIÊ DE INTEGRAÇÃO A+B',
            'VERIFICAÇÃO DUPLA: APROVADA // REF: 1977',
            'CLASSIFICAÇÃO: ARQUIVO SELADO',
            '================================================',
            '',
            'Você reuniu os dois registros de falha crítica e',
            'compilou o driver conjunto ||47 19 83 05||.',
            '',
            'SÍNTESE CONFIRMADA:',
            '- A queda da bilheteira (A:\\) e a sobrecarga do',
            '  receptor FM (B:\\) não foram acidentes isolados.',
            '- Ambas as falhas faziam parte de uma rotina de',
            '  abertura gradual deixada pelo ||operador noturno||.',
            '- O horário de sincronia registrado nas duas fitas',
            '  aponta sempre para o mesmo minuto: ||03:01||.',
            '',
            'CONTEÚDO DESBLOQUEADO NESTA PASTA:',
            '01. DOSSIE_CONJUNTO.TXT   (síntese de integração)',
            '02. CHAVE_INTEGRACAO.LOG  (comprovante técnico)',
            '03. REGISTRO_0301_C.LOG   (interceptação da linha)',
            '04. MANIFESTO_NOITE.TXT   (nota do turno fechado)',
            '',
            'ESTADO DO TERMINAL:',
            'Barramento principal sincronizado com as baias A:',
            'e B:. Aguarde novas transmissões ou discos extras',
            'liberados pela administração.',
            '================================================',
          ].join('\n'),
        },
        {
          id: 'disk_c_chave',
          name: 'CHAVE_INTEGRACAO.LOG',
          stamp: 'confidencial',
          content: [
            '[PSI_INTEGRACAO_1977]',
            'UNIDADE_A=OK',
            'UNIDADE_B=OK',
            'UNIDADE_C=SELADO_ABERTO',
            'CHECKSUM_CONJUNTO=47-19-83-05',
            'SINCRONIA_LINHA_00=03:01',
            'ACESSO_DOSSIE=LIBERADO',
            '',
            'NOTA FINAL:',
            'Guarde este comprovante na aba NOTAS caso novas',
            'chaves ou disquetes sejam adicionados ao sistema.',
          ].join('\n'),
        },
        ...SPECIAL_DISK_C_FILES,
      ],
    },
  ],
};

const safeStamp = (val: unknown): FileStamp | null => {
  if (
    val === 'confidencial' ||
    val === 'sigiloso' ||
    val === 'restrito' ||
    val === 'arquivado'
  ) {
    return val;
  }
  return null;
};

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

export const mergeFloppyDisksConfig = (raw: unknown): FloppyDisksConfig => {
  if (!raw || typeof raw !== 'object') return DEFAULT_FLOPPY_DISKS_CONFIG;
  const data = raw as Partial<FloppyDisksConfig>;
  if (!Array.isArray(data.disks)) return DEFAULT_FLOPPY_DISKS_CONFIG;

  const out: FloppyDiskDef[] = [];
  for (const item of data.disks) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<FloppyDiskDef>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    const code = typeof rec.code === 'string' ? rec.code.trim() : '';
    if (!id || !normalizeDriverCode(code)) continue;

    const files: FloppyDiskFile[] = Array.isArray(rec.files)
      ? rec.files
          .filter((f): f is FloppyDiskFile => Boolean(f && typeof f === 'object'))
          .map((rawFile, idx) => {
            const f = rawFile as Partial<FloppyDiskFile>;
            return {
              id: typeof f.id === 'string' && f.id.trim() ? f.id.trim() : `${id}_file_${idx + 1}`,
              name:
                typeof f.name === 'string' && f.name.trim()
                  ? f.name.trim().slice(0, 80)
                  : `ARQUIVO_${idx + 1}.TXT`,
              content: typeof f.content === 'string' ? f.content : '',
              stamp: safeStamp(f.stamp),
              audio: safeAudioRef(f.audio),
            };
          })
      : [];

    const driveRaw =
      typeof rec.driveLabel === 'string' && rec.driveLabel.trim()
        ? rec.driveLabel.trim().toUpperCase()
        : `D${out.length + 1}:`;
    const driveLabel = driveRaw.endsWith(':') ? driveRaw : `${driveRaw}:`;

    const normalizedFiles =
      id === 'floppy_c' &&
      files.length === 2 &&
      files.some((f) => f.id === 'disk_c_dossie') &&
      files.some((f) => f.id === 'disk_c_chave')
        ? [...files, ...SPECIAL_DISK_C_FILES.map((sf) => ({ ...sf }))]
        : files;

    out.push({
      id,
      driveLabel: driveLabel.slice(0, 6),
      label:
        typeof rec.label === 'string' && rec.label.trim()
          ? rec.label.trim().slice(0, 60)
          : `DISQUETE_${out.length + 1}`,
      code,
      hint: typeof rec.hint === 'string' ? rec.hint.trim().slice(0, 220) : '',
      mountMessage:
        typeof rec.mountMessage === 'string' && rec.mountMessage.trim()
          ? rec.mountMessage.trim().slice(0, 240)
          : `${driveLabel} montada com sucesso.`,
      triggerGlitch: Boolean(rec.triggerGlitch),
      requiresDiskIds: Array.isArray(rec.requiresDiskIds)
        ? rec.requiresDiskIds.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        : [],
      unlockFileIds: Array.isArray(rec.unlockFileIds)
        ? rec.unlockFileIds.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        : [],
      files: normalizedFiles,
    });
  }

  return { disks: out };
};

export const findFloppyByDriverCode = (
  disks: FloppyDiskDef[],
  rawCode: string
): FloppyDiskDef | null => {
  const normalized = normalizeDriverCode(rawCode);
  if (!normalized) return null;
  return disks.find((d) => normalizeDriverCode(d.code) === normalized) || null;
};
