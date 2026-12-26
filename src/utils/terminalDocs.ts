export interface ManualEntry {
  title: string;
  synopsis: string;
  description: string;
  options?: string[];
  seeAlso?: string;
  technicianNote?: string;
}

export const MANUAL_PAGES: Record<string, ManualEntry> = {
  ls: {
    title: 'LS(1) — Manual do Operador PSI-DOS',
    synopsis: 'ls [-a]',
    description:
      'Lista os diretórios e registros contidos no volume de trabalho atual. Entradas iniciadas por ponto (".") são tratadas como arquivos de sistema ocultos.',
    options: ['-a, --all   Exibe também diretórios e arquivos ocultos.'],
    seeAlso: 'tree(1), cd(1), cat(1)',
    technicianNote:
      'NOTA DO TÉCNICO (12/08/1977): Deixamos pastas ocultas fora da listagem padrão depois que o turno da madrugada começou a mexer nos arquivos de calibração.',
  },
  tree: {
    title: 'TREE(1) — Manual do Operador PSI-DOS',
    synopsis: 'tree [-a]   (alias: arvore)',
    description:
      'Percorre a hierarquia a partir do diretório atual e desenha a árvore completa de subdiretórios e arquivos acessíveis.',
    options: ['-a, --all   Inclui nós ocultos na travessia da árvore.'],
    seeAlso: 'ls(1), buscar(1)',
    technicianNote:
      'NOTA DO TÉCNICO (19/08/1977): Pastas protegidas por senha não são expandidas automaticamente — ordem da diretoria.',
  },
  buscar: {
    title: 'BUSCAR(1) — Manual do Operador PSI-DOS',
    synopsis: 'buscar [termo] [-a] [-n|-c]   (alias: grep)',
    description:
      'Varre nomes de arquivos, conteúdo de texto, registros de pistas e emissoras públicas à procura do termo informado. Conteúdos protegidos por senha permanecem fora do índice até serem destrancados.',
    options: [
      '-a, --all       Estende a varredura aos itens e pistas ocultas.',
      '-n, --nome      Procura apenas nos nomes dos arquivos e pastas.',
      '-c, --conteudo  Procura apenas dentro do texto dos arquivos.',
    ],
    seeAlso: 'pistas(1), tree(1), cat(1)',
    technicianNote:
      'NOTA DO TÉCNICO (27/08/1977): Se o termo aparecer em uma linha muito curta de um log, abra o arquivo inteiro. Às vezes o que falta é o contexto acima.',
  },
  pistas: {
    title: 'PISTAS(1) — Manual do Operador PSI-DOS',
    synopsis: 'pistas [termo?] [-a]   (alias: clues)',
    description:
      'Consulta o arquivo rápido de anotações e pistas indexadas da Estação Zero. Pode ser filtrado por palavra-chave.',
    options: ['-a, --all   Revela também registros internos ocultos.'],
    seeAlso: 'buscar(1), enigmas(1)',
    technicianNote:
      'NOTA DO TÉCNICO (02/10/1977): Nem toda pista está nas pastas de texto. Algumas foram indexadas à parte pelo operador do turno da noite.',
  },
  decodificar: {
    title: 'DECODIFICAR(1) — Manual do Operador PSI-DOS',
    synopsis: 'decodificar [texto | morse] [-s]   (alias: morse, cw)',
    description:
      'Converte automaticamente sequências em código Morse (.-) para texto legível ou codifica texto comum em Morse.',
    options: ['-s, --som   Reproduz o sinal CW no alto-falante interno.'],
    seeAlso: 'freq(1), varrer(1)',
  },
  varrer: {
    title: 'VARRER(1) — Manual do Operador PSI-DOS',
    synopsis: 'varrer   (alias: scan, rastrear)',
    description:
      'Executa uma varredura rápida nas faixas monitoradas pelo receptor auxiliar, listando portadoras públicas ativas e observações de interferência.',
    seeAlso: 'freq(1), decodificar(1)',
  },
  operador: {
    title: 'OPERADOR(1) — Manual do Operador PSI-DOS',
    synopsis: 'operador   (alias: whoami)',
    description:
      'Exibe o crachá do operador autenticado, identificação do terminal, nível de acesso e modo do monitor CRT.',
    seeAlso: 'status(1), hora(1)',
  },
  driver: {
    title: 'DRIVER(1) — Manual do Operador PSI-DOS',
    synopsis: 'driver [listar | inserir código]   (alias: disquete, disco)',
    description:
      'Controla as baias de disquete (floppy discs) do terminal. Ao informar o código de driver encontrado nos registros do sistema, o disquete correspondente é montado e seus arquivos ficam acessíveis na aba ARQUIVOS.',
    options: [
      'Sem argumento        Lista o estado atual das baias de disquete.',
      'inserir [código]     Insere o disquete associado ao código informado.',
    ],
    seeAlso: 'abrir(1), cat(1), enigmas(1)',
    technicianNote:
      'NOTA DO TÉCNICO (18/09/1977): Códigos de driver costumam aparecer gravados nos registros de falha crítica. Espaços entre os dígitos não interferem na leitura.',
  },
  cd: {
    title: 'CD(1) — Manual do Operador PSI-DOS',
    synopsis: 'cd [pasta] [senha?]',
    description:
      'Altera o diretório de trabalho atual. Utilize ".." para retornar ao diretório pai ou "/" para voltar diretamente à raiz.',
    seeAlso: 'ls(1), pwd(1), abrir(1)',
  },
  cat: {
    title: 'CAT(1) — Manual do Operador PSI-DOS',
    synopsis: 'cat [arquivo] [senha?]   (alias: ler)',
    description:
      'Envia o conteúdo de um registro de texto ou imagem para a janela de leitura VISOR.EXE. Ignora diferenças entre maiúsculas e minúsculas no nome.',
    seeAlso: 'abrir(1), buscar(1)',
  },
  abrir: {
    title: 'ABRIR(1) — Manual do Operador PSI-DOS',
    synopsis: 'abrir [nome] [senha?]   (alias: open)',
    description:
      'Identifica automaticamente se o alvo é um diretório ou arquivo e executa a ação correspondente (navegação ou leitura no VISOR.EXE).',
    seeAlso: 'cd(1), cat(1)',
  },
  freq: {
    title: 'FREQ(1) — Manual do Operador PSI-DOS',
    synopsis: 'freq [frequência]   (alias: radio)',
    description:
      'Sintoniza o receptor auxiliar AM/OC acoplado à Estação Zero. Sinais modulados em onda contínua (CW) são reproduzidos em código Morse pelo alto-falante interno.',
    options: [
      'Sem argumento   Exibe o estado atual do receptor e emissoras salvas.',
      '[número]        Sintoniza a frequência (ex.: 91.5, 98.4, 101.9, 103.7).',
      'parar / off     Silencia a transmissão sintonizada no momento.',
    ],
    seeAlso: 'hora(1), status(1)',
    technicianNote:
      'NOTA DO TÉCNICO (04/09/1977): O mostrador às vezes escorrega sozinho para o comecinho da faixa FM, logo depois de 85... o último dígito raspou no painel. Melhor não insistir ali com o terminal aberto.',
  },
  hora: {
    title: 'HORA(1) — Manual do Operador PSI-DOS',
    synopsis: 'hora   (alias: date)',
    description:
      'Lê o relógio de quartzo da placa principal e reporta data, horário local, modo do tubo monocromático e previsão da próxima composição.',
    seeAlso: 'status(1), freq(1)',
    technicianNote:
      'NOTA DO TÉCNICO (14/09/1977): O contador do ano travou em 1977 depois da queda de energia. A manutenção diz que é "seguro deixar assim".',
  },
  historico: {
    title: 'HISTORICO(1) — Manual do Operador PSI-DOS',
    synopsis: 'historico [limpar?]   (alias: history)',
    description:
      'Exibe a fila circular dos comandos executados na sessão atual do terminal.',
    options: ['limpar / clear   Esvazia a memória do histórico desta sessão.'],
    seeAlso: 'limpar(1)',
  },
  notas: {
    title: 'NOTAS(1) — Manual do Operador PSI-DOS',
    synopsis: 'notas [add texto | rm N | limpar]   (alias: nota, bloco)',
    description:
      'Abre um bloco de anotações temporário na memória desta sessão para registrar frequências, códigos e pistas encontradas durante a leitura.',
    options: [
      'Sem argumento      Lista todas as anotações temporárias atuais.',
      'add [texto]        Registra uma nova linha no bloco.',
      'rm [número]        Remove a anotação pelo índice indicado.',
      'limpar             Esvazia todas as anotações da sessão.',
    ],
    seeAlso: 'historico(1), buscar(1)',
    technicianNote:
      'NOTA DO TÉCNICO (18/09/1977): O bloco vive apenas na memória volátil. Se a estação cair e reiniciar sozinha, tudo o que estava anotado evapora.',
  },
  enigmas: {
    title: 'ENIGMAS(1) — Manual do Operador PSI-DOS',
    synopsis: 'enigmas   (alias: progresso)',
    description:
      'Lista os registros marcados como cifrados e informa quais chaves já foram confirmadas pelo operador autenticado.',
    seeAlso: 'dica(1), resolver(1)',
  },
  dica: {
    title: 'DICA(1) — Manual do Operador PSI-DOS',
    synopsis: 'dica [arquivo]   (alias: hint)',
    description:
      'Recupera a anotação auxiliar vinculada a um registro cifrado no diretório atual.',
    seeAlso: 'enigmas(1), resolver(1)',
  },
  resolver: {
    title: 'RESOLVER(1) — Manual do Operador PSI-DOS',
    synopsis: 'resolver [arquivo] [resposta]   (alias: solve)',
    description:
      'Submete uma chave de decifração para o arquivo informado. Caso aceita, o registro é marcado como concluído.',
    seeAlso: 'enigmas(1), dica(1)',
  },
  status: {
    title: 'STATUS(1) — Manual do Operador PSI-DOS',
    synopsis: 'status',
    description:
      'Executa uma leitura rápida dos subsistemas da estação: sessão, contagem de registros e estado da camada externa.',
    seeAlso: 'hora(1), reiniciar(1)',
  },
  bilhete: {
    title: 'BILHETE(1) — Manual do Operador PSI-DOS',
    synopsis: 'bilhete   (alias: ticket)',
    description:
      'Alterna temporariamente para o módulo da Bilheteria Central (Term. 04) para reemissão nominal de passagem.',
    seeAlso: 'status(1)',
  },
  pwd: {
    title: 'PWD(1) — Manual do Operador PSI-DOS',
    synopsis: 'pwd',
    description: 'Imprime o caminho lógico completo do diretório atual.',
    seeAlso: 'ls(1), cd(1)',
  },
  limpar: {
    title: 'LIMPAR(1) — Manual do Operador PSI-DOS',
    synopsis: 'limpar   (alias: clear)',
    description: 'Descarta as linhas exibidas no buffer de vídeo do terminal.',
    seeAlso: 'historico(1)',
  },
  reiniciar: {
    title: 'REINICIAR(1) — Manual do Operador PSI-DOS',
    synopsis: 'reiniciar   (alias: reboot)',
    description:
      'Força a reinicialização completa da estação, passando novamente pelo autoteste da placa e pelo contador de memória.',
    seeAlso: 'status(1)',
  },
  man: {
    title: 'MAN(1) — Manual do Operador PSI-DOS',
    synopsis: 'man [comando]',
    description:
      'Exibe a página de referência técnica para o comando especificado, preservando eventuais anotações originais de bancada.',
    seeAlso: 'ajuda(1)',
  },
};

export interface RadioBroadcast {
  label: string;
  morseText?: string;
  lines: string[];
  tone?: 'normal' | 'error' | 'success';
}

export const RADIO_BROADCASTS: Record<string, RadioBroadcast> = {
  '0301': {
    label: '03.01 kHz [PORTADORA ATIVA — ONDA CURTA]',
    morseText: 'EDEN',
    tone: 'success',
    lines: [
      'SINAL DETECTADO: Modulação CW (onda contínua) estável.',
      'VOZ DISTORCIDA: "...plataforma zero liberada... não olhe para o último vagão..."',
    ],
  },
  '4719': {
    label: '47.19 MHz [REPETIDORA INTERNA PSI]',
    morseText: 'PSI',
    tone: 'success',
    lines: [
      'SINAL DETECTADO: Transmissão de repetidora subterrânea (Linha 00).',
      'MENSAGEM: "Fragmento confirmado. Guarde a ordem dos números encontrados no log."',
    ],
  },
  '3301': {
    label: '33.01 kHz [INTERFERÊNCIA NÃO CATALOGADA]',
    morseText: '0301',
    tone: 'error',
    lines: [
      'ALERTA: Transmissão sem registro na ANATEL/PSI.',
      'TRANSMISSÃO: "O horário não está errado. O ano também não."',
    ],
  },
  '1977': {
    label: '19.77 MHz [ARQUIVO MAGNÉTICO — LOOP]',
    morseText: 'ZERO',
    tone: 'success',
    lines: [
      'SINAL DETECTADO: Fita contínua em repetição automática.',
      'REGISTRO: "Estação Zero operando em reserva. Data travada no ciclo de 1977."',
    ],
  },
  '1037': {
    label: '103.7 MHz [BOLETIM DA ESTAÇÃO ZERO]',
    tone: 'normal',
    lines: [
      'BOLETIM METEOROLÓGICO // SETOR FERROVIÁRIO:',
      'Neblina densa na Linha 00. Temperatura estacionária. Próxima partida: 03:01.',
    ],
  },
};

export interface NewsBulletin {
  time: string;
  headline: string;
  body: string;
}

export const NEWS_BULLETINS: NewsBulletin[] = [
  {
    time: '02:14',
    headline: 'TRÁFEGO FERROVIÁRIO // RAMAL LESTE NORMALIZADO',
    body: 'A companhia informa que os desvios do km 14 foram reabertos após manutenção de emergência nos dormentes. O cargueiro noturno segue sem atrasos.',
  },
  {
    time: '02:27',
    headline: 'TEMPO // NEBLINA DENSA ATÉ O AMANHECER',
    body: 'O observatório meteorológico registra visibilidade inferior a oitenta metros nas baixadas próximas ao pátio central. Motoristas devem acender faróis baixos.',
  },
  {
    time: '02:41',
    headline: 'UTILIDADE PÚBLICA // QUEDA DE ENERGIA NO SETOR NORTE',
    body: 'Equipes da subestação trabalham na troca de um transformador avariado. A previsão de retorno é de quarenta minutos; relógios elétricos podem apresentar desvio.',
  },
  {
    time: '02:53',
    headline: 'PLANTÃO DA MADRUGADA // SINAL HORÁRIO EM REVISÃO',
    body: 'Ouvintes relataram interferência em onda curta durante os últimos minutos. A emissora confirma que seus transmissores AM operam dentro da faixa regular.',
  },
  {
    time: '03:00',
    headline: 'BOLETIM ESPECIAL // SILÊNCIO NA LINHA 00',
    body: 'A estação auxiliar não consta na grade de partidas desta noite. Funcionários do turno da madrugada devem registrar qualquer anomalia no terminal local.',
  },
];

export const SAFE_MUSIC_TRACKS: string[] = [
  'Valsa de Outono (Fita Magnética 03 — 1977)',
  'Plataforma em Silêncio (Instrumental Noturno)',
  'Café na Chuva — Conjunto Estação Sul',
  'Horizonte de Névoa (Teclado Elétrico em Ré)',
];

export const STATION_AMBIENT_EVENTS: string[] = [
  '[LINHA 00] Transmissão residual detectada no sensor do trilho 2.',
  '[TELEMETRIA] Queda momentânea de tensão no setor norte. Compensador ativo.',
  '[ESTAÇÃO] Nenhuma composição regular prevista antes de 03:01.',
  '[RELÓGIO] Cristal de quartzo operando com desvio zero (ref.: 1977).',
  '[REDE] Pulso fantasma ignorado no canal auxiliar AM.',
  '[MANUTENÇÃO] Registro antigo em buffer: "...alguém deixou o terminal ligado?"',
];

export const MIDNIGHT_0301_LINES: string[] = [
  '================================================',
  '[SINAL DA ESTAÇÃO // 03:01]',
  'COMPOSIÇÃO FANTASMA: PARTIDA REGISTRADA NA LINHA 00.',
  'PORTADORA ATIVA EM "freq 03.01" — ESCUTE COM ATENÇÃO.',
  '================================================',
];

export const normalizeFrequencyKey = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(/khz|mhz|hz/g, '')
    .replace(',', '.')
    .replace(/[^0-9.]/g, '')
    .replace(/\./g, '');
