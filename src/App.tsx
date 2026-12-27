/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as React from 'react';
import { useState, useEffect, useRef, Component } from 'react';
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  signInWithRedirect,
  signOut, 
  onAuthStateChanged, 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  onSnapshot, 
  query, 
  where, 
  orderBy,
  addDoc, 
  updateDoc, 
  deleteDoc, 
  serverTimestamp,
  Timestamp,
  User,
  getDocFromServer,
  runTransaction
} from './firebase';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Terminal as TerminalIcon, 
  Shield, 
  User as UserIcon, 
  LogOut, 
  Lock, 
  Folder, 
  FileText, 
  ChevronRight, 
  ChevronUp,
  ChevronDown,
  AlertCircle,
  ShieldAlert,
  Check,
  Edit2,
  X,
  Image as ImageIcon,
  Upload,
  Quote,
  Camera,
  Copy,
  Volume2,
  VolumeX,
  LockOpen,
  KeyRound,
  Eye,
  Printer,
  Radio,
  HardDrive,
} from 'lucide-react';
import { AdminFileManager, processUploadFile } from './components/AdminFileManager';
import { AdminArgDashboard, type ArgEventRecord, type ArgProgressRecord, type GoldenTicketRecord, type RamAttemptRecord } from './components/AdminArgDashboard';
import { AdminUsersPanel } from './components/AdminUsersPanel';
import { AdminRadioPanel } from './components/AdminRadioPanel';
import { AdminSecretsPanel } from './components/AdminSecretsPanel';
import { AdminFloppyPanel } from './components/AdminFloppyPanel';
import { AdminRamPanel } from './components/AdminRamPanel';
import { AdminLiveEventsPanel } from './components/AdminLiveEventsPanel';
import { AdminBackupPanel } from './components/AdminBackupPanel';
import { LiveCrtEmergencyOverlay } from './components/LiveCrtEmergencyOverlay';
import { PlayerFilesPanel } from './components/PlayerFilesPanel';
import { RadioControlStrip, type ActiveRadioState } from './components/RadioControlStrip';
import {
  MAX_PINNED_NOTES,
  ScratchpadDrawer,
  type ScratchNote,
} from './components/ScratchpadDrawer';
import {
  getRamPopupDifficulty,
  RamPopupMinigame,
} from './components/RamPopupMinigame';
import { RedactedText } from './components/RedactedText';
import { PsiTridentIcon } from './components/PsiTridentIcon';
import { GoldenTicketFacade } from './components/GoldenTicketFacade';
import { RetroBootSequence } from './components/RetroBootSequence';
import { RetroFileViewer, type FileStamp, type RetroFileViewerItem } from './components/RetroFileViewer';
import {
  encodeToMorse,
  playBootSound,
  playChapelRadio,
  playClick,
  playCommandExec,
  playCustomOverloadAudio,
  playCustomRadioAudio,
  playDiskSeek,
  playEnigmaSolved,
  playError,
  playFloppyEject,
  playFloppyInsert,
  playGlitch,
  playKeyTick,
  playMorseMessage,
  playNewsRadio,
  playPopupAlert,
  playRadioOverloadLoop,
  playRadioTune,
  playSafeMusicRadio,
  playStationBeaconRadio,
  playSuccess,
  playTelemetryWhisper,
  setCustomAmbientUrl,
  setVintageRadioFilterEnabled,
  stopActiveRadio,
  syncAmbientState,
  unlockAudioEngine,
  useSoundMuted,
} from './utils/soundEngine';
import { resolveAudioSourceUrl, type AudioAssetRef } from './utils/audioAssetStore';
import {
  MANUAL_PAGES,
  MIDNIGHT_0301_LINES,
  normalizeFrequencyKey,
  RADIO_BROADCASTS,
  STATION_AMBIENT_EVENTS,
} from './utils/terminalDocs';
import {
  DEFAULT_STATION_RADIO_CONFIG,
  LIVE_BROADCAST_DOC_ID,
  mergeStationRadioConfig,
  parseLiveBroadcast,
  RADIO_CONFIG_DOC_COLLECTION,
  RADIO_CONFIG_DOC_ID,
  type LiveBroadcastPayload,
  type SecretBroadcastKey,
  type StationRadioConfig,
} from './utils/radioConfig';
import {
  decodeFromMorse,
  DEFAULT_TERMINAL_SECRETS_CONFIG,
  looksLikeMorse,
  mergeTerminalSecretsConfig,
  normalizeCommandToken,
  TERMINAL_SECRETS_COLLECTION,
  TERMINAL_SECRETS_DOC_ID,
  type TerminalSecretsConfig,
} from './utils/terminalSecretsConfig';
import {
  DEFAULT_FLOPPY_DISKS_CONFIG,
  findFloppyByDriverCode,
  FLOPPY_DISKS_COLLECTION,
  FLOPPY_DISKS_DOC_ID,
  mergeFloppyDisksConfig,
  type FloppyDiskDef,
  type FloppyDiskFile,
  type FloppyDisksConfig,
} from './utils/floppyDiskConfig';
import {
  DEFAULT_RAM_MINIGAME_CONFIG,
  mergeRamMinigameConfig,
  RAM_MINIGAME_COLLECTION,
  RAM_MINIGAME_DOC_ID,
  type RamMinigameConfig,
} from './utils/ramMinigameConfig';
import {
  BUILTIN_DOSSIER_ENTRIES,
  LIVE_ARG_EVENT_COLLECTION,
  LIVE_ARG_EVENT_DOC_ID,
  parseLiveArgEvent,
  type InterceptedTransmissionRecord,
  type LiveArgEventPayload,
  type RemoteRamTierOption,
} from './utils/liveArgEventsConfig';

// --- Types ---
interface FileItem {
  id: string;
  name: string;
  type: 'file' | 'folder';
  content?: string;
  parentId: string;
  password?: string;
  passwordHint?: string;
  ownerId: string;
  createdAt: any;
  isEnigma?: boolean;
  enigmaSolution?: string;
  enigmaStage?: number;
  enigmaHint?: string;
  enigmaNextMessage?: string;
  stamp?: FileStamp | null;
  audio?: AudioAssetRef | null;
}

interface UserProfile {
  uid: string;
  email: string;
  role: 'admin' | 'user';
  displayName: string;
  photoURL?: string;
  authorizedForSecure?: boolean;
  profileUpdateCount?: number;
  lastProfileUpdateReset?: any;
  mainframeId: string;
  bio?: string;
  pinnedNotes?: ScratchNote[];
}

const sanitizePinnedNotes = (raw: unknown): ScratchNote[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ScratchNote[] = [];
  for (const n of raw) {
    if (out.length >= MAX_PINNED_NOTES) break;
    if (n && typeof n === 'object') {
      const rec = n as Record<string, unknown>;
      if (typeof rec.id === 'string' && rec.id.trim() && typeof rec.text === 'string' && rec.text.trim()) {
        if (seen.has(rec.id)) continue;
        seen.add(rec.id);
        out.push({
          id: rec.id.slice(0, 64),
          text: rec.text.slice(0, 180),
          time: typeof rec.time === 'string' ? rec.time.slice(0, 12) : '00:00',
          pinned: true,
        });
      }
    }
  }
  return out;
};

interface CommandOutput {
  id: string;
  type: 'input' | 'output' | 'error' | 'success';
  text: string;
  timestamp: number;
  fileAction?: {
    id: string;
    name: string;
    label?: string;
    detail?: string;
    type: 'file' | 'folder';
    locked?: boolean;
    unlocked?: boolean;
    isEnigma?: boolean;
    hidden?: boolean;
  };
}

type CrtTheme = 'green' | 'amber' | 'white';
const CRT_THEME_META: Record<CrtTheme, { label: string; mode: string; dot: string; title: string }> = {
  green: { label: 'VRD', mode: 'P31', dot: 'bg-emerald-400', title: 'Monitor Fósforo Verde (P31)' },
  amber: { label: 'AMB', mode: 'P3', dot: 'bg-amber-400', title: 'Monitor Fósforo Âmbar (P3)' },
  white: { label: 'BRC', mode: 'P4', dot: 'bg-zinc-200', title: 'Monitor Fósforo Branco (P4)' },
};

// --- Constants ---
const ADMIN_EMAIL = "thep.s.ientertainment@gmail.com";
const OTHER_ADMINS = ["kauephellipecruzsilva@gmail.com", "hayatinho.kaozu@gmail.com", "equipe.tfoxy@gmail.com", "Hayatinho.kaozu@gmail.com"];

const isUserAdmin = (email: string | null | undefined) => {
  if (!email) return false;
  const lowerEmail = email.toLowerCase();
  return lowerEmail === ADMIN_EMAIL.toLowerCase() || 
         OTHER_ADMINS.some(adminEmail => adminEmail.toLowerCase() === lowerEmail);
};
const PUBLIC_COMMANDS = [
  'ajuda', 'help', 'entrar', 'login', 'sair', 'logout',
  'ls', 'tree', 'arvore', 'buscar', 'grep',
  'cd', 'cat', 'ler', 'open', 'abrir',
  'solve', 'resolver', 'dica', 'hint', 'enigmas', 'progresso',
  'pwd', 'hora', 'date', 'historico', 'history', 'notas', 'nota', 'bloco', 'freq', 'radio',
  'pistas', 'clues', 'decodificar', 'morse', 'cw', 'varrer', 'scan', 'rastrear', 'operador', 'whoami',
  'driver', 'disquete', 'disquetes', 'disco',
  'man', 'manual', 'clear', 'limpar',
  'status', 'bilhete', 'ticket', '3301', 'reiniciar', 'reboot',
];
const ALL_COMMANDS = [
  ...PUBLIC_COMMANDS,
  'mkdir', 'touch', 'edit', 'mv', 'rm', 'chmod', 'enigma', 'upload',
  'template', 'spawn', 'users', 'promote',
];

const ARG_HIDDEN_FOLDER_ID = 'arg_hidden_folder_00';
const ARG_HIDDEN_FOLDER_NAME = '.arquivo_00';
const ARG_HIDDEN_NOTE_ID = 'arg_hidden_note_01';
const ARG_HIDDEN_NOTE_NAME = 'nota_oculta.txt';
const ARG_HIDDEN_NOTE_CONTENT = `================================================
PSI // ARQUIVO OCULTO DE TESTE (.arquivo_00)
================================================
Se você encontrou esta nota, os comandos de
investigação do terminal estão funcionando:

  - ls -a                 -> revela itens com "."
  - tree -a               -> exibe a árvore oculta
  - buscar -a [termo]     -> pesquisa nos arquivos

DICA: Este item é apenas um exemplo inicial.
Administradores podem editá-lo, movê-lo ou
excluí-lo normalmente no Explorador ADM.
================================================`;

const ARG_ERROR_LOG_ID = 'arg_error_log_01';
const ARG_ERROR_LOG_NAME = 'ERRO_01.LOG';
const ARG_ERROR_LOG_LEGACY_NAMES = ['erro_01.log', 'erro_01_fachada.log'];
const isArgErrorLogFile = (f: { id: string; name: string }) =>
  f.id === ARG_ERROR_LOG_ID || ARG_ERROR_LOG_LEGACY_NAMES.includes(f.name.toLowerCase());
const ARG_ERROR_LOG_CONTENT = `================================================
PSI // REGISTRO DE ERRO CRÍTICO #001
ORIGEM: BILHETEIRA DO EXPRESSO NOTURNO (FACHADA)
DESTINO MONITORADO: ÉDEN
================================================

OCORRÊNCIA:
Uma anomalia foi detectada na página pública de emissão
de passagens douradas da PSI.

O que deveria ser apenas um sistema comum de geração de
bilhetes sofreu uma sobrecarga após múltiplos cliques
forçados no símbolo do tridente.

Com isso, a camada de fachada entrou em falha crítica e
caiu, revelando o acesso direto a este terminal interno
que deveria permanecer oculto de passageiros comuns.

DIAGNÓSTICO DO SISTEMA:
- Camada de proteção externa: ROMPIDA
- Identificação do invasor: PENDENTE
- Protocolo de observação: ATIVO
- Integridade dos diretórios: PARCIALMENTE EXPOSTA

MENSAGEM DO ENIGMA — PARTE 1:
Se você chegou até aqui, não foi por acidente.
O bilhete para Éden nunca foi apenas uma passagem de trem.
Alguém deixou esta falha aberta para que os curiosos
encontrassem o que está guardado abaixo da superfície.

Leia com atenção os registros desta máquina e guarde os
números abaixo. Eles serão parte da senha necessária para
avançar no próximo enigma.

FRAGMENTO DE SENHA:
47 19
================================================`;

const ARG_ERROR_LOG_02_ID = 'arg_error_log_02';
const ARG_ERROR_LOG_02_NAME = 'ERRO_02.LOG';
const isArgErrorLog02File = (f: { id: string; name: string }) =>
  f.id === ARG_ERROR_LOG_02_ID || f.name.toLowerCase() === 'erro_02.log';
const ARG_ERROR_LOG_02_CONTENT = `================================================
PSI // REGISTRO DE ERRO CRÍTICO #002
ORIGEM: RECEPTOR AUXILIAR FM (85.2 MHz)
REFERÊNCIA: 1977 // LINHA 00
================================================

OCORRÊNCIA:
Uma transmissão musical não identificada em fita
contínua foi sintonizada em 85.2 MHz.

A portadora entrou em ressonância com o circuito de
alimentação do terminal, causando queda súbita de
tensão e reinicialização forçada da estação.

DIAGNÓSTICO DO SISTEMA:
- Origem do sinal FM: DESCONHECIDA
- Proteção contra sobrecarga: ACIONADA
- Estado do buffer de áudio: CORROMPIDO
- Continuidade do registro anterior: CONFIRMADA

MENSAGEM DO ENIGMA — PARTE 2:
Nem toda música que toca em um laboratório vazio
foi deixada para acalmar quem passa por perto.

Este registro complementa o fragmento anterior.
Junte os pares na ordem em que os erros surgiram.

FRAGMENTO DE SENHA (PARTE 2):
83 05
================================================`;

const README_FILE_CONTENT = `================================================
PSI // TERMINAL INTERNO
STATUS: ACESSO PARCIALMENTE EXPOSTO
================================================

BEM-VINDO AO TERMINAL DA PSI.

Se você está lendo este arquivo, já ultrapassou a
fachada externa da bilheteira. Os registros abaixo
estão disponíveis apenas para quem encontrou este
acesso oculto.

COMANDOS PRINCIPAIS:
  ajuda                  - Lista todos os comandos disponíveis
  ls                     - Lista arquivos e pastas do diretório atual
  cd [pasta]             - Entra em uma pasta (".." para voltar)
  cat [arquivo]          - Lê o conteúdo de um arquivo
  abrir [nome]           - Abre um arquivo ou entra em uma pasta
  enigmas                - Mostra seu progresso na investigação
  dica [arquivo]         - Exibe uma pista para um enigma
  resolver [arq] [resp]  - Envia a resposta de um enigma
  status                 - Diagnóstico rápido da conexão PSI
  bilhete                - Reemite uma passagem dourada para Éden
  pwd                    - Mostra o caminho atual
  limpar                 - Limpa a tela do terminal

OBSERVAÇÃO DO SISTEMA:
Verifique o arquivo "ERRO_01.LOG" na raiz
para entender o que causou a queda da fachada.
Observe cada detalhe — nada está aqui por acaso.
================================================`;

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, error: null };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      let errorMessage = "An unexpected error occurred.";
      try {
        const parsed = JSON.parse(this.state.error?.message || "{}");
        if (parsed.error) {
          errorMessage = `Terminal Error: ${parsed.error} (Op: ${parsed.operationType})`;
        }
      } catch (e) {
        errorMessage = this.state.error?.message || errorMessage;
      }

      return (
        <div className="h-screen bg-black flex items-center justify-center text-red-500 font-mono p-4 border-[12px] border-red-900">
          <div className="max-w-md text-center space-y-4">
            <AlertCircle className="w-16 h-16 mx-auto animate-pulse" />
            <h1 className="text-2xl font-bold tracking-tighter">CRITICAL_SYSTEM_FAILURE</h1>
            <p className="text-xs opacity-80 break-words">{errorMessage}</p>
            <button 
              onClick={() => window.location.reload()} 
              className="bg-red-900 text-black px-6 py-2 font-bold hover:bg-red-800 transition-colors"
            >
              REBOOT_SYSTEM
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [currentPath, setCurrentPath] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('psi_session_path');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  }); // Array of folder IDs
  const [currentDirName, setCurrentDirName] = useState<string>(() => {
    try {
      return sessionStorage.getItem('psi_session_dir_name') || 'root';
    } catch {
      return 'root';
    }
  });
  const [history, setHistory] = useState<CommandOutput[]>(() => {
    try {
      const raw = sessionStorage.getItem('psi_session_history');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(-160) : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState('');
  const [isBooting, setIsBooting] = useState(true);
  const [lockedFile, setLockedFile] = useState<FileItem | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);
  const [view, setView] = useState<'terminal' | 'files' | 'profile' | 'admin'>(() => {
    try {
      const saved = sessionStorage.getItem('psi_session_view');
      if (saved === 'terminal' || saved === 'files' || saved === 'profile' || saved === 'admin') return saved;
    } catch {
      // ignore storage errors
    }
    return 'terminal';
  });
  const [isTerminalFullscreen, setIsTerminalFullscreen] = useState(false);

  // Profile State
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPhotoURL, setNewPhotoURL] = useState('');
  const [previewUser, setPreviewUser] = useState<UserProfile | null>(null);
  const [newBio, setNewBio] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionIndex, setSuggestionIndex] = useState(-1);
  const [terminalUploadBuffer, setTerminalUploadBuffer] = useState<string | null>(null);

  // Retro File Viewer, Unlocked items & Monitor Color Theme
  const [viewerFile, setViewerFile] = useState<RetroFileViewerItem | null>(null);
  const [unlockedFileIds, setUnlockedFileIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('psi_unlocked_files');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });
  const [floppyConfig, setFloppyConfig] = useState<FloppyDisksConfig>(DEFAULT_FLOPPY_DISKS_CONFIG);
  const [unlockedDiskIds, setUnlockedDiskIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('psi_inserted_disks');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });
  const [ejectedDiskIds, setEjectedDiskIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('psi_ejected_disks');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });
  const [seenDiskFileIds, setSeenDiskFileIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('psi_seen_disk_files');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });
  const [crtTheme, setCrtTheme] = useState<CrtTheme>(() => {
    try {
      const saved = localStorage.getItem('psi_crt_theme');
      if (saved === 'green' || saved === 'amber' || saved === 'white') return saved;
    } catch {
      // ignore storage errors
    }
    return 'green';
  });

  // PWA Install Prompt
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallBtn, setShowInstallBtn] = useState(false);

  const [isTerminalAtBottom, setIsTerminalAtBottom] = useState(true);
  const [isTerminalAtTop, setIsTerminalAtTop] = useState(true);
  const isTerminalAtBottomRef = useRef(true);
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const terminalContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const profilePhotoInputRef = useRef<HTMLInputElement>(null);
  const outputQueueRef = useRef<CommandOutput[]>([]);
  const outputTimerRef = useRef<number | null>(null);
  const isAdmin = Boolean(profile?.role === 'admin' || isUserAdmin(user?.email));
  const [isMuted, toggleMute] = useSoundMuted();
  const last0301DateRef = useRef<string>('');
  const lastAmbientEventIdxRef = useRef<number>(-1);
  const [tickets, setTickets] = useState<GoldenTicketRecord[]>([]);
  const [argProgressList, setArgProgressList] = useState<ArgProgressRecord[]>([]);
  const [myArgProgress, setMyArgProgress] = useState<ArgProgressRecord | null>(null);
  const myArgProgressRef = useRef<ArgProgressRecord | null>(null);
  useEffect(() => {
    myArgProgressRef.current = myArgProgress;
  }, [myArgProgress]);

  const recordArgEvent = (type: ArgEventRecord['type'], rawLabel: string) => {
    if (!user) return;
    const label = rawLabel.trim().slice(0, 140);
    if (!label) return;
    const current = myArgProgressRef.current;
    const prevEvents = Array.isArray(current?.recentEvents) ? current!.recentEvents! : [];
    const nextEvents: ArgEventRecord[] = [
      { type, label, atMs: Date.now() },
      ...prevEvents,
    ].slice(0, 20);
    const solvedEnigmas = Array.isArray(current?.solvedEnigmas) ? current!.solvedEnigmas : [];
    const solvedCount = typeof current?.solvedCount === 'number' ? current!.solvedCount : solvedEnigmas.length;
    setDoc(
      doc(db, 'arg_progress', user.uid),
      {
        uid: user.uid,
        displayName: (profile?.displayName || user.displayName || 'Passageiro').slice(0, 100),
        email: (user.email || '').slice(0, 150),
        solvedEnigmas,
        solvedCount,
        recentEvents: nextEvents,
        lastActivityAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
  };

  const [hasUnlockedFacade, setHasUnlockedFacade] = useState<boolean>(() => {
    try {
      return localStorage.getItem('psi_facade_unlocked') === 'true';
    } catch {
      return false;
    }
  });
  const [isEnteringMainframe, setIsEnteringMainframe] = useState(false);
  const [bootSequenceDone, setBootSequenceDone] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('psi_session_boot_done') === 'true';
    } catch {
      return false;
    }
  });
  const [hddLedBusy, setHddLedBusy] = useState(false);
  const [showTicketReissueModal, setShowTicketReissueModal] = useState(false);
  const [terminalGlitchPulse, setTerminalGlitchPulse] = useState(false);
  const [commandHistory, setCommandHistory] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('psi_session_cmd_history');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string').slice(0, 60) : [];
    } catch {
      return [];
    }
  });
  const [commandHistoryIndex, setCommandHistoryIndex] = useState(-1);
  const [commandDraft, setCommandDraft] = useState('');
  const glitchTimerRef = useRef<number | null>(null);
  const hddTimerRef = useRef<number | null>(null);

  const pulseHddActivity = (durationMs = 420) => {
    if (hddTimerRef.current) window.clearTimeout(hddTimerRef.current);
    setHddLedBusy(true);
    hddTimerRef.current = window.setTimeout(() => {
      setHddLedBusy(false);
      hddTimerRef.current = null;
    }, durationMs);
  };

  const triggerTerminalGlitch = (durationMs = 420, intensity = 0.5) => {
    if (glitchTimerRef.current) window.clearTimeout(glitchTimerRef.current);
    setTerminalGlitchPulse(true);
    playGlitch(intensity);
    glitchTimerRef.current = window.setTimeout(() => {
      setTerminalGlitchPulse(false);
      glitchTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      if (glitchTimerRef.current) window.clearTimeout(glitchTimerRef.current);
      if (hddTimerRef.current) window.clearTimeout(hddTimerRef.current);
    };
  }, []);

  const bootSoundPlayedRef = useRef<boolean>((() => {
    try {
      return sessionStorage.getItem('psi_session_boot_done') === 'true';
    } catch {
      return false;
    }
  })());
  const sessionRestoredRef = useRef<boolean>((() => {
    try {
      return sessionStorage.getItem('psi_session_boot_done') === 'true';
    } catch {
      return false;
    }
  })());

  // Persist active session state across tab/app switches (clears automatically when tab/app truly closes)
  useEffect(() => {
    try {
      sessionStorage.setItem('psi_session_boot_done', bootSequenceDone ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, [bootSequenceDone]);

  useEffect(() => {
    try {
      sessionStorage.setItem('psi_session_history', JSON.stringify(history.slice(-160)));
    } catch {
      // ignore storage errors
    }
  }, [history]);

  useEffect(() => {
    try {
      sessionStorage.setItem('psi_session_cmd_history', JSON.stringify(commandHistory.slice(0, 60)));
    } catch {
      // ignore storage errors
    }
  }, [commandHistory]);

  useEffect(() => {
    try {
      sessionStorage.setItem('psi_session_view', view);
    } catch {
      // ignore storage errors
    }
  }, [view]);

  useEffect(() => {
    try {
      sessionStorage.setItem('psi_session_path', JSON.stringify(currentPath));
      sessionStorage.setItem('psi_session_dir_name', currentDirName);
    } catch {
      // ignore storage errors
    }
  }, [currentPath, currentDirName]);

  const clearVolatileSessionStorage = () => {
    try {
      sessionStorage.removeItem('psi_session_boot_done');
      sessionStorage.removeItem('psi_session_history');
      sessionStorage.removeItem('psi_session_cmd_history');
      sessionStorage.removeItem('psi_session_view');
      sessionStorage.removeItem('psi_session_path');
      sessionStorage.removeItem('psi_session_dir_name');
      sessionStorage.removeItem('psi_session_notes');
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!hasUnlockedFacade || bootSoundPlayedRef.current) return;
    if (playBootSound(false)) {
      bootSoundPlayedRef.current = true;
      return;
    }

    const cleanup = () => {
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };

    const handleFirstInteraction = () => {
      cleanup();
      if (bootSoundPlayedRef.current) return;
      // Defer one tick so clicking the mute toggle respects the updated mute state
      window.setTimeout(() => {
        if (!bootSoundPlayedRef.current && playBootSound(true)) {
          bootSoundPlayedRef.current = true;
        }
      }, 0);
    };

    window.addEventListener('click', handleFirstInteraction);
    window.addEventListener('keydown', handleFirstInteraction);
    return cleanup;
  }, [hasUnlockedFacade]);

  const handleUnlockFacade = () => {
    try {
      localStorage.setItem('psi_facade_unlocked', 'true');
      localStorage.setItem('psi_pending_breach_log', 'true');
    } catch {
      // ignore storage errors
    }
    bootSoundPlayedRef.current = true;
    sessionRestoredRef.current = false;
    try {
      sessionStorage.setItem('psi_session_boot_done', 'false');
    } catch {
      // ignore storage errors
    }
    playBootSound(true);
    setHasUnlockedFacade(true);
    setBootSequenceDone(false);
    setIsEnteringMainframe(false);
    addOutput('ALERTA: Falha crítica na fachada do bilhete detectada.', 'error');
    const currentErrorLogName = files.find(isArgErrorLogFile)?.name || ARG_ERROR_LOG_NAME;
    addOutput(`SISTEMA: Log de erro gerado: "${currentErrorLogName}". Digite "ls" e depois "cat ${currentErrorLogName}".`, 'success');
    addOutput('DICA: Digite "ajuda" para ver os comandos disponíveis.', 'output');
  };

  const argLogSeedAttemptedRef = useRef(false);
  const argLog02SeedAttemptedRef = useRef(false);
  const hiddenFolderSeedAttemptedRef = useRef(false);
  const readmeUpdateAttemptedRef = useRef(false);
  const radioOverloadRef = useRef(false);
  const radioOverloadCleanupRef = useRef<(() => void) | null>(null);
  const radioTuneTokenRef = useRef(0);
  const pendingCrashNoticeRef = useRef<string | null>(null);
  const pendingRamCrashNoticeRef = useRef<{ enigmaName: string | null; pinnedKept: number } | null>(null);
  const lastRamMinigameAtRef = useRef(0);
  const newsIndexRef = useRef(0);
  const musicTrackIndexRef = useRef(0);

  const [radioConfig, setRadioConfig] = useState<StationRadioConfig>(DEFAULT_STATION_RADIO_CONFIG);
  const radioConfigRef = useRef<StationRadioConfig>(DEFAULT_STATION_RADIO_CONFIG);
  useEffect(() => {
    radioConfigRef.current = radioConfig;
  }, [radioConfig]);
  const [secretsConfig, setSecretsConfig] = useState<TerminalSecretsConfig>(DEFAULT_TERMINAL_SECRETS_CONFIG);
  const [ramMinigameConfig, setRamMinigameConfig] = useState<RamMinigameConfig>(DEFAULT_RAM_MINIGAME_CONFIG);
  const ramMinigameConfigRef = useRef<RamMinigameConfig>(DEFAULT_RAM_MINIGAME_CONFIG);
  useEffect(() => {
    ramMinigameConfigRef.current = ramMinigameConfig;
  }, [ramMinigameConfig]);
  const pinnedNotesHydratedUidRef = useRef<string | null>(null);
  const lastSavedPinnedSigRef = useRef<string | null>(null);
  const [liveBroadcast, setLiveBroadcast] = useState<LiveBroadcastPayload | null>(null);
  const [liveBroadcastAudioActive, setLiveBroadcastAudioActive] = useState(false);
  const lastSeenBroadcastIdRef = useRef<string | null>(null);
  const liveBroadcastInitRef = useRef(false);
  const [activeLiveArgEvent, setActiveLiveArgEvent] = useState<LiveArgEventPayload | null>(null);
  const [overlayLiveArgEvent, setOverlayLiveArgEvent] = useState<LiveArgEventPayload | null>(null);
  const lastSeenLiveArgEventIdRef = useRef<string | null>(null);
  const liveArgEventInitRef = useRef(false);
  const [interceptedTransmissions, setInterceptedTransmissions] = useState<InterceptedTransmissionRecord[]>(() => {
    try {
      const raw = sessionStorage.getItem('psi_intercepted_transmissions');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 20);
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(
        'psi_intercepted_transmissions',
        JSON.stringify(interceptedTransmissions.slice(0, 20))
      );
    } catch {
      // ignore storage errors
    }
  }, [interceptedTransmissions]);
  const [radioStripOpen, setRadioStripOpen] = useState(false);
  const [activeRadioState, setActiveRadioState] = useState<ActiveRadioState>({
    freqLabel: 'STANDBY',
    numericFreq: null,
    stationName: 'Em espera',
    playing: false,
  });

  const [focusedWindow, setFocusedWindow] = useState<'radio' | 'notes'>('notes');
  const [ramPopupAppearances, setRamPopupAppearances] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('psi_ram_popup_appearances');
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  });
  const [ramMinigameActive, setRamMinigameActive] = useState(false);
  const ramPopupAppearancesRef = useRef(ramPopupAppearances);
  const ramMinigameActiveRef = useRef(ramMinigameActive);
  useEffect(() => {
    ramPopupAppearancesRef.current = ramPopupAppearances;
  }, [ramPopupAppearances]);
  useEffect(() => {
    ramMinigameActiveRef.current = ramMinigameActive;
  }, [ramMinigameActive]);
  const [ramMinigameAppearanceNum, setRamMinigameAppearanceNum] = useState(1);
  const [ramMinigameTargetEnigma, setRamMinigameTargetEnigma] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [scratchNotes, setScratchNotes] = useState<ScratchNote[]>(() => {
    const pinned: ScratchNote[] = [];
    const volatile: ScratchNote[] = [];
    try {
      const rawPinned = localStorage.getItem('psi_pinned_notes');
      if (rawPinned) {
        const parsed = JSON.parse(rawPinned);
        if (Array.isArray(parsed)) {
          parsed.slice(0, MAX_PINNED_NOTES).forEach((n) => {
            if (n && typeof n.id === 'string' && typeof n.text === 'string') {
              pinned.push({
                id: n.id,
                text: n.text.slice(0, 180),
                time: typeof n.time === 'string' ? n.time : '00:00',
                pinned: true,
              });
            }
          });
        }
      }
    } catch {
      // ignore storage errors
    }
    try {
      const raw = sessionStorage.getItem('psi_session_notes');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.slice(0, 30).forEach((n) => {
            if (n && typeof n.id === 'string' && typeof n.text === 'string' && !n.pinned) {
              if (!pinned.some((p) => p.id === n.id)) {
                volatile.push({
                  id: n.id,
                  text: n.text.slice(0, 180),
                  time: typeof n.time === 'string' ? n.time : '00:00',
                  pinned: false,
                });
              }
            }
          });
        }
      }
    } catch {
      // ignore storage errors
    }
    return [...pinned, ...volatile].slice(0, 30);
  });

  useEffect(() => {
    const pinned = scratchNotes.filter((n) => n.pinned).slice(0, MAX_PINNED_NOTES);
    const volatile = scratchNotes.filter((n) => !n.pinned);
    try {
      localStorage.setItem('psi_pinned_notes', JSON.stringify(pinned));
    } catch {
      // ignore storage errors
    }
    try {
      sessionStorage.setItem('psi_session_notes', JSON.stringify(volatile));
    } catch {
      // ignore storage errors
    }
  }, [scratchNotes]);

  // Cloud sync pinned NOTAS.TXT notes per player account
  useEffect(() => {
    if (!user || pinnedNotesHydratedUidRef.current !== user.uid) return;
    const pinned = scratchNotes.filter((n) => n.pinned).slice(0, MAX_PINNED_NOTES);
    const sig = JSON.stringify(pinned);
    if (sig === lastSavedPinnedSigRef.current) return;
    lastSavedPinnedSigRef.current = sig;
    updateDoc(doc(db, 'users', user.uid), {
      pinnedNotes: pinned,
    }).catch((err) => {
      console.warn('Falha ao sincronizar notas fixadas na nuvem:', err);
    });
  }, [scratchNotes, user]);

  const addScratchNote = (rawText: string): boolean => {
    const text = rawText.trim().slice(0, 180);
    if (!text) return false;
    const d = new Date();
    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const entry: ScratchNote = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      time,
      pinned: false,
    };
    setScratchNotes((prev) => {
      const pinned = prev.filter((n) => n.pinned);
      const volatile = prev.filter((n) => !n.pinned);
      const maxVolatile = Math.max(0, 30 - pinned.length);
      return [...pinned, ...volatile.slice(-(Math.max(0, maxVolatile - 1))), entry];
    });
    return true;
  };

  const updateScratchNote = (id: string, rawText: string): boolean => {
    const text = rawText.trim().slice(0, 180);
    if (!text) return false;
    setScratchNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, text } : n))
    );
    return true;
  };

  const togglePinScratchNote = (id: string): boolean => {
    const target = scratchNotes.find((n) => n.id === id);
    if (!target) return false;
    if (!target.pinned) {
      const currentPinned = scratchNotes.filter((n) => n.pinned).length;
      if (currentPinned >= MAX_PINNED_NOTES) {
        playError();
        return false;
      }
    }
    setScratchNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n))
    );
    playClick();
    return true;
  };

  const removeScratchNoteAt = (index: number): boolean => {
    if (index < 0 || index >= scratchNotes.length) return false;
    setScratchNotes((prev) => prev.filter((_, idx) => idx !== index));
    return true;
  };

  const clearScratchNotes = () => {
    // Preserve up to MAX_PINNED_NOTES pinned notes across wipes & forced reboots
    setScratchNotes((prev) => prev.filter((n) => n.pinned).slice(0, MAX_PINNED_NOTES));
    try {
      sessionStorage.removeItem('psi_session_notes');
    } catch {
      // ignore storage errors
    }
  };

  const startRamPopupMinigame = (
    enigmaFile?: { id: string; name: string } | null,
    force = false,
    overrideTier: RemoteRamTierOption = 'auto'
  ) => {
    if (ramMinigameActiveRef.current) return;
    const cfg = ramMinigameConfigRef.current;
    if (!force && !cfg.enabled) return;
    const now = Date.now();
    const cooldownMs = Math.max(5, cfg.cooldownSec || 22) * 1000;
    if (!force && now - lastRamMinigameAtRef.current < cooldownMs) return;

    let effectiveAppearance: number;
    if (overrideTier === 1) {
      effectiveAppearance = 1;
      ramMinigameActiveRef.current = true;
    } else if (overrideTier === 2) {
      effectiveAppearance = Math.max(2, cfg.escalationStartTier2 || 3);
      ramMinigameActiveRef.current = true;
    } else if (overrideTier === 3) {
      effectiveAppearance = Math.max(3, cfg.escalationStartTier3 || 5);
      ramMinigameActiveRef.current = true;
    } else {
      const nextAppearance = ramPopupAppearancesRef.current + 1;
      ramPopupAppearancesRef.current = nextAppearance;
      ramMinigameActiveRef.current = true;
      setRamPopupAppearances(nextAppearance);
      try {
        localStorage.setItem('psi_ram_popup_appearances', String(nextAppearance));
      } catch {
        // ignore storage errors
      }
      effectiveAppearance = nextAppearance;
    }

    setRamMinigameAppearanceNum(effectiveAppearance);
    setRamMinigameTargetEnigma(
      enigmaFile ? { id: enigmaFile.id, name: enigmaFile.name } : null
    );
    setRamMinigameActive(true);
    const diff = getRamPopupDifficulty(effectiveAppearance, cfg);
    addOutput(
      `ALERTA DE MEMÓRIA: Popups maliciosos detectados (Nv.${diff.tier} ${diff.label})! Feche-os antes de estourar 640K!`,
      'error'
    );
  };

  const recordRamAttempt = (
    outcome: 'win' | 'fail',
    enigmaName: string | null,
    solvedOverride?: { ids: string[]; names: string[] }
  ) => {
    if (!user) return;
    const current = myArgProgressRef.current;
    const diff = getRamPopupDifficulty(ramMinigameAppearanceNum, ramMinigameConfigRef.current);
    const nowMs = Date.now();
    const prevAttempts = Array.isArray(current?.ramAttempts) ? current!.ramAttempts! : [];
    const nextAttempt: RamAttemptRecord = {
      outcome,
      tier: diff.tier,
      atMs: nowMs,
      enigmaName: enigmaName ? enigmaName.slice(0, 60) : null,
    };
    const nextAttempts = [nextAttempt, ...prevAttempts].slice(0, 30);
    const prevWins = typeof current?.ramWins === 'number' && Number.isFinite(current.ramWins) ? current.ramWins : 0;
    const prevFails = typeof current?.ramFails === 'number' && Number.isFinite(current.ramFails) ? current.ramFails : 0;
    const nextWins = outcome === 'win' ? prevWins + 1 : prevWins;
    const nextFails = outcome === 'fail' ? prevFails + 1 : prevFails;

    const prevEvents = Array.isArray(current?.recentEvents) ? current!.recentEvents! : [];
    const eventLabel =
      outcome === 'win'
        ? `Conteve vazamento de RAM (Nv.${diff.tier} ${diff.label})${enigmaName ? ` — ${enigmaName}` : ''}`
        : `Estouro de RAM (Nv.${diff.tier} ${diff.label})${enigmaName ? ` — ${enigmaName}` : ''}`;
    const eventType: ArgEventRecord['type'] = outcome === 'win' ? 'ram_win' : 'ram_fail';
    const nextEvents: ArgEventRecord[] = [
      { type: eventType, label: eventLabel.slice(0, 140), atMs: nowMs },
      ...prevEvents,
    ].slice(0, 20);

    const solvedEnigmas = solvedOverride
      ? solvedOverride.ids
      : Array.isArray(current?.solvedEnigmas)
        ? current!.solvedEnigmas
        : [];
    const solvedEnigmaNames = solvedOverride
      ? solvedOverride.names
      : Array.isArray(current?.solvedEnigmaNames)
        ? current!.solvedEnigmaNames
        : [];

    void setDoc(
      doc(db, 'arg_progress', user.uid),
      {
        uid: user.uid,
        displayName: (profile?.displayName || user.displayName || 'Passageiro').slice(0, 100),
        email: (user.email || '').slice(0, 150),
        solvedEnigmas,
        solvedEnigmaNames,
        solvedCount: solvedEnigmas.length,
        ramWins: nextWins,
        ramFails: nextFails,
        ramAttempts: nextAttempts,
        ramLastOutcome: outcome,
        ramLastAtMs: nowMs,
        recentEvents: nextEvents,
        lastActivityAt: serverTimestamp(),
      },
      { merge: true }
    ).catch((err) => {
      console.warn('Falha ao registrar estatística de RAM:', err);
    });
  };

  const handleRamMinigameWin = () => {
    const solvedTarget = ramMinigameTargetEnigma?.name || null;
    recordRamAttempt('win', solvedTarget);
    setRamMinigameActive(false);
    setRamMinigameTargetEnigma(null);
    lastRamMinigameAtRef.current = Date.now();
    playSuccess();
    addOutput(
      'SISTEMA: Vazamento de RAM contido. Memória estabilizada (640K OK).',
      'success'
    );
  };

  const handleRamMinigameFail = () => {
    const failedEnigma = ramMinigameTargetEnigma;
    const pinnedKept = scratchNotes.filter((n) => n.pinned).length;
    setRamMinigameActive(false);
    setRamMinigameTargetEnigma(null);
    lastRamMinigameAtRef.current = Date.now();
    stopAllRadioAndCancelPending();
    playError();

    // Roll back the enigma the player was working on so they must redo it
    let solvedOverride: { ids: string[]; names: string[] } | undefined;
    if (failedEnigma) {
      setUnlockedFileIds((prev) => prev.filter((id) => id !== failedEnigma.id));
      if (user) {
        const currentProgress = myArgProgressRef.current;
        const currentIds = Array.isArray(currentProgress?.solvedEnigmas)
          ? currentProgress!.solvedEnigmas
          : [];
        const currentNames = Array.isArray(currentProgress?.solvedEnigmaNames)
          ? currentProgress!.solvedEnigmaNames
          : [];
        if (currentIds.includes(failedEnigma.id)) {
          solvedOverride = {
            ids: currentIds.filter((id) => id !== failedEnigma.id),
            names: currentNames.filter((n) => n !== failedEnigma.name),
          };
        }
      }
    }

    // Atomically record overflow stat + any rolled-back enigma progress
    recordRamAttempt('fail', failedEnigma?.name || null, solvedOverride);

    clearVolatileSessionStorage();
    clearOutputQueue();
    setHistory([]);
    setCommandHistory([]);
    setCommandHistoryIndex(-1);
    clearScratchNotes();
    setCurrentPath([]);
    setCurrentDirName('root');
    setView('terminal');
    setViewerFile(null);
    setLockedFile(null);
    sessionRestoredRef.current = false;
    pendingRamCrashNoticeRef.current = {
      enigmaName: failedEnigma?.name || null,
      pinnedKept,
    };
    bootSoundPlayedRef.current = true;
    setBootSequenceDone(false);
  };

  const resetRadioState = () => {
    setActiveRadioState({
      freqLabel: 'STANDBY',
      numericFreq: null,
      stationName: 'Em espera',
      playing: false,
    });
  };

  const stopAllRadioAndCancelPending = () => {
    radioTuneTokenRef.current += 1;
    if (radioOverloadCleanupRef.current) {
      const fn = radioOverloadCleanupRef.current;
      radioOverloadCleanupRef.current = null;
      fn();
    }
    radioOverloadRef.current = false;
    setTerminalGlitchPulse(false);
    setLiveBroadcastAudioActive(false);
    stopActiveRadio();
    resetRadioState();
  };

  useEffect(() => {
    if (!bootSequenceDone || isEnteringMainframe || !hasUnlockedFacade) {
      stopAllRadioAndCancelPending();
    }
  }, [bootSequenceDone, isEnteringMainframe, hasUnlockedFacade]);

  useEffect(() => {
    const handleUnload = () => {
      radioTuneTokenRef.current += 1;
      stopActiveRadio();
    };
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
      stopAllRadioAndCancelPending();
    };
  }, []);

  const ensureErrorLog02 = async () => {
    const exists = files.some(isArgErrorLog02File);
    if (exists) {
      try {
        localStorage.setItem('psi_arg_log_02_seeded', 'true');
        localStorage.removeItem('psi_pending_error_02_log');
      } catch {
        // ignore storage errors
      }
      return true;
    }

    if (!user) {
      try {
        localStorage.setItem('psi_pending_error_02_log', 'true');
      } catch {
        // ignore storage errors
      }
      return false;
    }

    try {
      await setDoc(doc(db, 'files', ARG_ERROR_LOG_02_ID), {
        name: ARG_ERROR_LOG_02_NAME,
        type: 'file',
        content: ARG_ERROR_LOG_02_CONTENT,
        parentId: 'root',
        ownerId: user.uid,
        createdAt: serverTimestamp(),
      });
      try {
        localStorage.setItem('psi_arg_log_02_seeded', 'true');
        localStorage.removeItem('psi_pending_error_02_log');
      } catch {
        // ignore storage errors
      }
      return true;
    } catch (error) {
      console.error('Error creating ERRO_02.LOG:', error);
      return false;
    }
  };

  // Keep immutable vintage mainframe ambient hum running continuously & unlock on first gesture
  useEffect(() => {
    syncAmbientState();
    const resumeOnGesture = () => {
      unlockAudioEngine();
    };
    window.addEventListener('pointerdown', resumeOnGesture, { once: true });
    window.addEventListener('keydown', resumeOnGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', resumeOnGesture);
      window.removeEventListener('keydown', resumeOnGesture);
    };
  }, [hasUnlockedFacade, bootSequenceDone]);

  // Subtle 03:01 dispatch event + rare station telemetry murmurs
  useEffect(() => {
    if (!hasUnlockedFacade || !bootSequenceDone || isBooting) return;

    const checkClock = () => {
      const now = new Date();
      if (now.getHours() === 3 && now.getMinutes() === 1) {
        const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
        if (last0301DateRef.current !== key) {
          last0301DateRef.current = key;
          playTelemetryWhisper();
          setTerminalGlitchPulse(true);
          window.setTimeout(() => setTerminalGlitchPulse(false), 320);
          MIDNIGHT_0301_LINES.forEach((line, idx) => {
            addOutput(line, idx === 1 || idx === 2 ? 'error' : 'output');
          });
        }
      }
    };

    checkClock();
    const clockInterval = window.setInterval(checkClock, 25000);

    let murmurTimer: number | null = null;
    const scheduleMurmur = () => {
      const delayMs = 175000 + Math.floor(Math.random() * 85000); // ~3–4.3 min
      murmurTimer = window.setTimeout(() => {
        if (view === 'terminal' && !lockedFile && STATION_AMBIENT_EVENTS.length > 0) {
          let nextIdx = Math.floor(Math.random() * STATION_AMBIENT_EVENTS.length);
          if (nextIdx === lastAmbientEventIdxRef.current && STATION_AMBIENT_EVENTS.length > 1) {
            nextIdx = (nextIdx + 1) % STATION_AMBIENT_EVENTS.length;
          }
          lastAmbientEventIdxRef.current = nextIdx;
          playTelemetryWhisper();
          addOutput(STATION_AMBIENT_EVENTS[nextIdx], 'output');
        }
        scheduleMurmur();
      }, delayMs);
    };
    scheduleMurmur();

    return () => {
      window.clearInterval(clockInterval);
      if (murmurTimer) window.clearTimeout(murmurTimer);
    };
  }, [hasUnlockedFacade, bootSequenceDone, isBooting, view, lockedFile]);

  useEffect(() => {
    if (!isBooting && !isAdmin && view !== 'terminal' && view !== 'files' && view !== 'profile') {
      setView('terminal');
    }
  }, [isBooting, isAdmin, view]);

  const getCurrentFolderId = () => {
    return currentPath.length === 0 ? 'root' : currentPath[currentPath.length - 1];
  };

  const generateMainframeId = () => {
    return Math.floor(10000 + Math.random() * 90000).toString();
  };

  const TEMPLATES = {
    'lab_report': 'SUBJECT: #842\nSTATUS: STABLE\nOBSERVATION: Biological markers showing unexpected growth in petri dish B-12. Recommend isolation.',
    'security_alert': 'CRITICAL ALERT: Unauthorized access detected in Sector 7. Lockdown initiated. Security teams dispatched.',
    'memo': 'TO: All Lab Personnel\nFROM: Director H.\nRE: Safety Protocols\nRemember to wear your lead-lined aprons at all times when handling the isotopes.',
    'manifest': 'CARGO MANIFEST:\n- 50x Vials of Compound X\n- 12x Lead Containers (Heavy)\n- 1x Classified Specimen (Do not open)'
  };

  // --- Auth & Profile ---
  useEffect(() => {
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      try {
        if (currentUser) {
          const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
          let authDisplayName = currentUser.displayName || 'Passageiro';
          if (userDoc.exists()) {
            const data = userDoc.data();
            const shouldBeAdmin = isUserAdmin(currentUser.email);
            const currentRole = data.role;
            
            let needsUpdate = false;
            const updates: any = {};

            if (shouldBeAdmin && currentRole !== 'admin') {
              updates.role = 'admin';
              updates.authorizedForSecure = true;
              data.role = 'admin';
              data.authorizedForSecure = true;
              needsUpdate = true;
            }

            if (!data.uid) {
              updates.uid = currentUser.uid;
              data.uid = currentUser.uid;
              needsUpdate = true;
            }

            if (!data.role) {
              updates.role = shouldBeAdmin ? 'admin' : 'user';
              data.role = updates.role;
              needsUpdate = true;
            }

            if (!data.displayName) {
              updates.displayName = currentUser.displayName || 'User';
              data.displayName = updates.displayName;
              needsUpdate = true;
            }

            if (!data.mainframeId) {
              updates.mainframeId = generateMainframeId();
              data.mainframeId = updates.mainframeId;
              needsUpdate = true;
            }

            if (needsUpdate) {
              try {
                await updateDoc(doc(db, 'users', currentUser.uid), updates);
              } catch (err) {
                console.error("Profile migration failed:", err);
                // Continue anyway to set the profile in state
              }
            }
            
            authDisplayName = data.displayName || currentUser.displayName || 'Passageiro';
            setProfile({ ...data, email: currentUser.email || '' } as UserProfile);

            // Hydrate pinned NOTAS.TXT notes from player's cloud profile
            if (Array.isArray(data.pinnedNotes)) {
              const cloudPinned = sanitizePinnedNotes(data.pinnedNotes);
              setScratchNotes((prev) => {
                const volatile = prev.filter((n) => !n.pinned && !cloudPinned.some((p) => p.id === n.id));
                return [...cloudPinned, ...volatile].slice(0, 30);
              });
              lastSavedPinnedSigRef.current = JSON.stringify(cloudPinned);
            } else {
              // First login since cloud sync was introduced: migrate local pinned notes once
              let migrated: ScratchNote[] = [];
              try {
                const rawLocal = localStorage.getItem('psi_pinned_notes');
                if (rawLocal) {
                  migrated = sanitizePinnedNotes(JSON.parse(rawLocal));
                }
              } catch {
                // ignore storage errors
              }
              if (migrated.length > 0) {
                setScratchNotes((prev) => {
                  const volatile = prev.filter((n) => !n.pinned && !migrated.some((p) => p.id === n.id));
                  return [...migrated, ...volatile].slice(0, 30);
                });
                updateDoc(doc(db, 'users', currentUser.uid), {
                  pinnedNotes: migrated,
                }).catch((err) => {
                  console.warn('Falha ao migrar notas fixadas locais para a nuvem:', err);
                });
              }
              lastSavedPinnedSigRef.current = JSON.stringify(migrated);
            }
            pinnedNotesHydratedUidRef.current = currentUser.uid;
          } else {
            const newProfile: any = {
              uid: currentUser.uid,
              email: currentUser.email || '',
              role: isUserAdmin(currentUser.email) ? 'admin' : 'user',
              displayName: currentUser.displayName || 'User',
              photoURL: currentUser.photoURL || '',
              authorizedForSecure: isUserAdmin(currentUser.email),
              mainframeId: generateMainframeId()
            };
            await setDoc(doc(db, 'users', currentUser.uid), newProfile);
            authDisplayName = newProfile.displayName || 'Passageiro';
            setProfile({ ...newProfile, email: currentUser.email || '' } as UserProfile);
            lastSavedPinnedSigRef.current = JSON.stringify([]);
            pinnedNotesHydratedUidRef.current = currentUser.uid;
          }
          if (!sessionRestoredRef.current) {
            addOutput(`SISTEMA: Usuário ${authDisplayName} autenticado.`, 'success');
          }
          sessionRestoredRef.current = true;
        } else {
          pinnedNotesHydratedUidRef.current = null;
          lastSavedPinnedSigRef.current = null;
          setProfile(null);
          if (!sessionRestoredRef.current) {
            addOutput('SISTEMA: Terminal desconectado. Digite "entrar" para se conectar.', 'error');
          }
        }
      } catch (error) {
        if (currentUser) {
          handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
        }
      } finally {
        setIsBooting(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // --- Files Real-time Sync ---
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'files'));
    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FileItem));
      if (items.length === 0 && profile?.role === 'admin') {
        try {
          const initialFiles = [
            { name: 'README.txt', type: 'file', content: README_FILE_CONTENT, parentId: 'root', ownerId: user.uid, createdAt: serverTimestamp() },
            { name: 'PESQUISA', type: 'folder', parentId: 'root', ownerId: user.uid, createdAt: serverTimestamp() },
            { name: 'LOGS', type: 'folder', parentId: 'root', ownerId: user.uid, createdAt: serverTimestamp() },
            { name: 'PROJETO_X.enigma', type: 'file', content: 'DADOS CRIPTOGRAFADOS: [RESTRITO]\nDescubra a chave correta para avançar.', parentId: 'root', ownerId: user.uid, createdAt: serverTimestamp(), isEnigma: true, enigmaStage: 1, enigmaSolution: 'PSI-2026', enigmaHint: 'O nome da empresa seguido do ano atual.' }
          ];
          for (const f of initialFiles) {
            await addDoc(collection(db, 'files'), f);
          }
        } catch (error) {
          console.error("Error seeding initial files:", error);
        }
      }

      // Migrate legacy English README.txt in root once when an admin opens the app
      if (isAdmin && !readmeUpdateAttemptedRef.current) {
        const legacyReadme = items.find(
          (f) =>
            f.type === 'file' &&
            f.parentId === 'root' &&
            f.name.toLowerCase() === 'readme.txt' &&
            (f.content || '').includes('WELCOME TO PSI MAINFRAME')
        );
        if (legacyReadme) {
          readmeUpdateAttemptedRef.current = true;
          try {
            await updateDoc(doc(db, 'files', legacyReadme.id), {
              content: README_FILE_CONTENT,
            });
          } catch (error) {
            readmeUpdateAttemptedRef.current = false;
            console.error('Error updating README.txt:', error);
          }
        }
      }

      const hasArgErrorLog = items.some(isArgErrorLogFile);
      let alreadySeededLocally = false;
      let hasPendingBreachLog = false;
      try {
        alreadySeededLocally = localStorage.getItem('psi_arg_log_01_seeded') === 'true';
        hasPendingBreachLog = localStorage.getItem('psi_pending_breach_log') === 'true';
      } catch {
        // ignore storage errors
      }

      if (hasArgErrorLog) {
        try {
          localStorage.setItem('psi_arg_log_01_seeded', 'true');
          localStorage.removeItem('psi_pending_breach_log');
        } catch {
          // ignore storage errors
        }
      } else if (
        !argLogSeedAttemptedRef.current &&
        (isAdmin || hasPendingBreachLog) &&
        !alreadySeededLocally
      ) {
        argLogSeedAttemptedRef.current = true;
        try {
          await setDoc(doc(db, 'files', ARG_ERROR_LOG_ID), {
            name: ARG_ERROR_LOG_NAME,
            type: 'file',
            content: ARG_ERROR_LOG_CONTENT,
            parentId: 'root',
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          try {
            localStorage.setItem('psi_arg_log_01_seeded', 'true');
            localStorage.removeItem('psi_pending_breach_log');
          } catch {
            // ignore storage errors
          }
        } catch (error) {
          argLogSeedAttemptedRef.current = false;
          console.error('Error creating ARG error log:', error);
        }
      }

      const hasArgErrorLog02 = items.some(isArgErrorLog02File);
      let hasPendingError02Log = false;
      try {
        hasPendingError02Log = localStorage.getItem('psi_pending_error_02_log') === 'true';
      } catch {
        // ignore storage errors
      }

      if (hasArgErrorLog02) {
        try {
          localStorage.setItem('psi_arg_log_02_seeded', 'true');
          localStorage.removeItem('psi_pending_error_02_log');
        } catch {
          // ignore storage errors
        }
      } else if (hasPendingError02Log && !argLog02SeedAttemptedRef.current) {
        argLog02SeedAttemptedRef.current = true;
        try {
          await setDoc(doc(db, 'files', ARG_ERROR_LOG_02_ID), {
            name: ARG_ERROR_LOG_02_NAME,
            type: 'file',
            content: ARG_ERROR_LOG_02_CONTENT,
            parentId: 'root',
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          try {
            localStorage.setItem('psi_arg_log_02_seeded', 'true');
            localStorage.removeItem('psi_pending_error_02_log');
          } catch {
            // ignore storage errors
          }
        } catch (error) {
          argLog02SeedAttemptedRef.current = false;
          console.error('Error creating ERRO_02.LOG:', error);
        }
      }

      const hasHiddenFolder = items.some(
        (f) => f.id === ARG_HIDDEN_FOLDER_ID || f.name === ARG_HIDDEN_FOLDER_NAME
      );
      const hasHiddenNote = items.some(
        (f) => f.id === ARG_HIDDEN_NOTE_ID || f.name === ARG_HIDDEN_NOTE_NAME
      );
      let hiddenSampleSeededLocally = false;
      try {
        hiddenSampleSeededLocally = localStorage.getItem('psi_hidden_sample_seeded') === 'true';
      } catch {
        // ignore storage errors
      }

      if (hasHiddenFolder || hasHiddenNote) {
        try {
          localStorage.setItem('psi_hidden_sample_seeded', 'true');
        } catch {
          // ignore storage errors
        }
      } else if (
        isAdmin &&
        !hiddenFolderSeedAttemptedRef.current &&
        !hiddenSampleSeededLocally
      ) {
        hiddenFolderSeedAttemptedRef.current = true;
        try {
          await setDoc(doc(db, 'files', ARG_HIDDEN_FOLDER_ID), {
            name: ARG_HIDDEN_FOLDER_NAME,
            type: 'folder',
            parentId: 'root',
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'files', ARG_HIDDEN_NOTE_ID), {
            name: ARG_HIDDEN_NOTE_NAME,
            type: 'file',
            content: ARG_HIDDEN_NOTE_CONTENT,
            parentId: ARG_HIDDEN_FOLDER_ID,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          try {
            localStorage.setItem('psi_hidden_sample_seeded', 'true');
          } catch {
            // ignore storage errors
          }
        } catch (error) {
          hiddenFolderSeedAttemptedRef.current = false;
          console.error('Error creating sample hidden folder:', error);
        }
      }

      setFiles(items);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'files');
    });
    return () => unsubscribe();
  }, [user, profile?.role, isAdmin]);

  // --- ARG Progress Sync (Own doc for every authenticated user) ---
  useEffect(() => {
    if (!user) {
      setMyArgProgress(null);
      return;
    }

    const progressRef = doc(db, 'arg_progress', user.uid);
    const unsubscribe = onSnapshot(
      progressRef,
      (snap) => {
        if (snap.exists()) {
          const rec = { id: snap.id, ...snap.data() } as ArgProgressRecord;
          setMyArgProgress(rec);
          if (Array.isArray(rec.unlockedDiskIds) && rec.unlockedDiskIds.length > 0) {
            setUnlockedDiskIds((prev) => {
              const merged = Array.from(new Set([...prev, ...rec.unlockedDiskIds!]));
              return merged.length === prev.length ? prev : merged;
            });
          }
        } else {
          setMyArgProgress(null);
        }
      },
      (err) => {
        console.warn('Erro ao sincronizar progresso ARG:', err);
      }
    );

    // Ensure initial breach/activity record exists once logged in
    let facadeUnlocked = false;
    let lastTicketId = '';
    try {
      facadeUnlocked = localStorage.getItem('psi_facade_unlocked') === 'true';
      lastTicketId = localStorage.getItem('psi_last_ticket_id') || '';
    } catch {
      // ignore storage errors
    }

    getDoc(progressRef)
      .then((snap) => {
        const displayName = (profile?.displayName || user.displayName || 'Passageiro').slice(0, 100);
        const email = (user.email || '').slice(0, 150);
        if (!snap.exists()) {
          const payload: Record<string, any> = {
            uid: user.uid,
            displayName,
            email,
            facadeBreached: facadeUnlocked,
            solvedEnigmas: [],
            solvedEnigmaNames: [],
            solvedCount: 0,
            lastActivityAt: serverTimestamp(),
          };
          if (facadeUnlocked) payload.facadeBreachedAt = serverTimestamp();
          if (lastTicketId && lastTicketId.length <= 32) payload.lastTicketId = lastTicketId;
          setDoc(progressRef, payload).catch((e) => console.warn('Falha ao criar arg_progress:', e));
        } else {
          const existing = snap.data() || {};
          const updates: Record<string, any> = {
            uid: user.uid,
            displayName,
            email,
            solvedEnigmas: Array.isArray(existing.solvedEnigmas) ? existing.solvedEnigmas : [],
            solvedCount: typeof existing.solvedCount === 'number' ? existing.solvedCount : 0,
            lastActivityAt: serverTimestamp(),
          };
          if (facadeUnlocked && !existing.facadeBreached) {
            updates.facadeBreached = true;
            updates.facadeBreachedAt = serverTimestamp();
          }
          if (lastTicketId && !existing.lastTicketId && lastTicketId.length <= 32) {
            updates.lastTicketId = lastTicketId;
          }
          setDoc(progressRef, updates, { merge: true }).catch((e) =>
            console.warn('Falha ao atualizar arg_progress:', e)
          );
        }
      })
      .catch(() => {});

    return () => unsubscribe();
  }, [user, profile?.displayName]);

  // --- Admin-only Tickets & Global ARG Progress Sync ---
  useEffect(() => {
    if (!user || !isAdmin) {
      setTickets([]);
      setArgProgressList([]);
      return;
    }

    const unsubTickets = onSnapshot(
      collection(db, 'tickets'),
      (snap) => {
        setTickets(snap.docs.map((d) => ({ id: d.id, ...d.data() } as GoldenTicketRecord)));
      },
      (err) => console.warn('Erro ao listar bilhetes:', err)
    );

    const unsubArg = onSnapshot(
      collection(db, 'arg_progress'),
      (snap) => {
        setArgProgressList(snap.docs.map((d) => ({ id: d.id, ...d.data() } as ArgProgressRecord)));
      },
      (err) => console.warn('Erro ao listar progresso ARG:', err)
    );

    return () => {
      unsubTickets();
      unsubArg();
    };
  }, [user, isAdmin]);

  // --- Live Radio Station Configuration Sync ---
  useEffect(() => {
    if (!user) {
      setRadioConfig(DEFAULT_STATION_RADIO_CONFIG);
      return;
    }
    const configRef = doc(db, RADIO_CONFIG_DOC_COLLECTION, RADIO_CONFIG_DOC_ID);
    const unsub = onSnapshot(
      configRef,
      (snap) => {
        if (snap.exists()) {
          const merged = mergeStationRadioConfig(snap.data());
          setRadioConfig(merged);
          setVintageRadioFilterEnabled(merged.vintageFilterEnabled);
        } else {
          setRadioConfig(DEFAULT_STATION_RADIO_CONFIG);
        }
      },
      (err) => {
        console.warn('Erro ao sincronizar configurações de rádio:', err);
        setRadioConfig(DEFAULT_STATION_RADIO_CONFIG);
      }
    );
    return () => unsub();
  }, [user]);

  // --- Live Terminal Secrets & Indexed Clues Sync ---
  useEffect(() => {
    if (!user) {
      setSecretsConfig(DEFAULT_TERMINAL_SECRETS_CONFIG);
      return;
    }
    const secretsRef = doc(db, TERMINAL_SECRETS_COLLECTION, TERMINAL_SECRETS_DOC_ID);
    const unsub = onSnapshot(
      secretsRef,
      (snap) => {
        if (snap.exists()) {
          setSecretsConfig(mergeTerminalSecretsConfig(snap.data()));
        } else {
          setSecretsConfig(DEFAULT_TERMINAL_SECRETS_CONFIG);
        }
      },
      (err) => {
        console.warn('Erro ao sincronizar comandos e pistas do terminal:', err);
        setSecretsConfig(DEFAULT_TERMINAL_SECRETS_CONFIG);
      }
    );
    return () => unsub();
  }, [user]);

  // --- Live RAM Popup Minigame Config Sync ---
  useEffect(() => {
    if (!user) {
      setRamMinigameConfig(DEFAULT_RAM_MINIGAME_CONFIG);
      return;
    }
    const ramRef = doc(db, RAM_MINIGAME_COLLECTION, RAM_MINIGAME_DOC_ID);
    const unsub = onSnapshot(
      ramRef,
      (snap) => {
        if (snap.exists()) {
          setRamMinigameConfig(mergeRamMinigameConfig(snap.data()));
        } else {
          setRamMinigameConfig(DEFAULT_RAM_MINIGAME_CONFIG);
        }
      },
      (err) => {
        console.warn('Erro ao sincronizar configurações do minigame de RAM:', err);
        setRamMinigameConfig(DEFAULT_RAM_MINIGAME_CONFIG);
      }
    );
    return () => unsub();
  }, [user]);

  // --- Live Floppy Disks / Driver Codes Config Sync ---
  useEffect(() => {
    if (!user) {
      setFloppyConfig(DEFAULT_FLOPPY_DISKS_CONFIG);
      return;
    }
    const floppyRef = doc(db, FLOPPY_DISKS_COLLECTION, FLOPPY_DISKS_DOC_ID);
    const unsub = onSnapshot(
      floppyRef,
      (snap) => {
        if (snap.exists()) {
          setFloppyConfig(mergeFloppyDisksConfig(snap.data()));
        } else {
          setFloppyConfig(DEFAULT_FLOPPY_DISKS_CONFIG);
        }
      },
      (err) => {
        console.warn('Erro ao sincronizar configuração de disquetes:', err);
        setFloppyConfig(DEFAULT_FLOPPY_DISKS_CONFIG);
      }
    );
    return () => unsub();
  }, [user]);

  // --- Real-time Admin Live Broadcast Sync ---
  useEffect(() => {
    if (!user) {
      setLiveBroadcast(null);
      setLiveBroadcastAudioActive(false);
      liveBroadcastInitRef.current = false;
      lastSeenBroadcastIdRef.current = null;
      return;
    }

    const liveRef = doc(db, RADIO_CONFIG_DOC_COLLECTION, LIVE_BROADCAST_DOC_ID);
    const unsub = onSnapshot(
      liveRef,
      (snap) => {
        const payload = snap.exists() ? parseLiveBroadcast(snap.data()) : null;
        if (!liveBroadcastInitRef.current) {
          // Ignore any pre-existing broadcast already active when the user opened the app
          lastSeenBroadcastIdRef.current = payload?.id || null;
          liveBroadcastInitRef.current = true;
          return;
        }

        if (!payload || !payload.active) {
          setLiveBroadcast(null);
          setLiveBroadcastAudioActive(false);
          return;
        }

        if (payload.id !== lastSeenBroadcastIdRef.current) {
          lastSeenBroadcastIdRef.current = payload.id;
          setLiveBroadcast(payload);

          const outType: CommandOutput['type'] =
            payload.severity === 'critical'
              ? 'error'
              : payload.severity === 'warning'
              ? 'output'
              : 'success';
          addOutput(`[TRANSMISSÃO AO VIVO] ${payload.title}`, outType);
          if (payload.message) {
            payload.message
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
              .forEach((line) => addOutput(`  ${line}`, outType));
          }

          if (payload.triggerGlitch) {
            triggerTerminalGlitch(700, 0.85);
          } else {
            playTelemetryWhisper();
          }

          if (payload.audio) {
            const myToken = ++radioTuneTokenRef.current;
            void resolveAudioSourceUrl(payload.audio).then((url) => {
              if (!url || radioTuneTokenRef.current !== myToken) return;
              setLiveBroadcastAudioActive(true);
              playCustomRadioAudio(url, {
                onEnded: () => setLiveBroadcastAudioActive(false),
                onError: () => setLiveBroadcastAudioActive(false),
              });
            });
          } else {
            setLiveBroadcastAudioActive(false);
          }
        }
      },
      (err) => {
        console.warn('Erro ao sincronizar transmissão ao vivo:', err);
      }
    );

    return () => unsub();
  }, [user]);

  // --- Real-time Admin Live ARG Events (CRT Alerts, Narrative Drops & Remote RAM Trigger) ---
  useEffect(() => {
    if (!user) {
      setActiveLiveArgEvent(null);
      setOverlayLiveArgEvent(null);
      liveArgEventInitRef.current = false;
      lastSeenLiveArgEventIdRef.current = null;
      return;
    }

    const evtRef = doc(db, LIVE_ARG_EVENT_COLLECTION, LIVE_ARG_EVENT_DOC_ID);
    const unsub = onSnapshot(
      evtRef,
      (snap) => {
        const payload = snap.exists() ? parseLiveArgEvent(snap.data()) : null;
        if (!liveArgEventInitRef.current) {
          // Avoid replaying stale alerts when opening/reloading the site
          lastSeenLiveArgEventIdRef.current = payload?.id || null;
          setActiveLiveArgEvent(payload?.active ? payload : null);
          liveArgEventInitRef.current = true;
          return;
        }

        if (!payload || !payload.active) {
          setActiveLiveArgEvent(null);
          return;
        }

        setActiveLiveArgEvent(payload);
        if (payload.id === lastSeenLiveArgEventIdRef.current) return;
        lastSeenLiveArgEventIdRef.current = payload.id;

        const isForMe = payload.targetUid === 'all' || payload.targetUid === user.uid;
        if (!isForMe) return;

        if (payload.kind === 'ram_trigger') {
          setView('terminal');
          triggerTerminalGlitch(650, 0.9);
          playPopupAlert();
          addOutput(
            `[INTERFERÊNCIA REMOTA] ${payload.title} — Conexão sob ataque!`,
            'error'
          );
          startRamPopupMinigame(
            payload.ramEnigmaLabel
              ? { id: `remote_${payload.id}`, name: payload.ramEnigmaLabel }
              : null,
            true,
            payload.ramForceTier
          );
          return;
        }

        // crt_alert or narrative_drop
        setOverlayLiveArgEvent(payload);
        setInterceptedTransmissions((prev) =>
          [
            {
              id: payload.id,
              chapterCode: payload.chapterCode,
              title: payload.title,
              message: payload.message,
              clueHint: payload.clueHint,
              severity: payload.severity,
              kind: payload.kind as 'crt_alert' | 'narrative_drop',
              receivedAtMs: Date.now(),
            },
            ...prev.filter((t) => t.id !== payload.id),
          ].slice(0, 20)
        );

        const outType: CommandOutput['type'] =
          payload.severity === 'critical'
            ? 'error'
            : payload.severity === 'warning'
              ? 'output'
              : 'success';
        addOutput(`[${payload.chapterCode}] ${payload.title}`, outType);
        if (payload.message) {
          payload.message
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .forEach((l) => addOutput(`  ${l}`, outType));
        }
        if (payload.clueHint) {
          addOutput(`  PISTA: ${payload.clueHint}`, 'success');
        }

        if (payload.triggerGlitch) {
          triggerTerminalGlitch(payload.severity === 'critical' ? 950 : 650, 0.9);
          playPopupAlert();
        } else {
          playTelemetryWhisper();
        }
      },
      (err) => {
        console.warn('Erro ao sincronizar eventos ao vivo do ARG:', err);
      }
    );

    return () => unsub();
  }, [user]);

  // --- Sync custom ambient loop (real uploaded/linked audio file) ---
  useEffect(() => {
    let cancelled = false;
    const ambientRef = radioConfig.stationAudio?.ambient;
    if (!ambientRef) {
      setCustomAmbientUrl(null);
      return;
    }
    void resolveAudioSourceUrl(ambientRef).then((url) => {
      if (cancelled) return;
      setCustomAmbientUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [radioConfig.stationAudio?.ambient?.sourceType, radioConfig.stationAudio?.ambient?.assetId, radioConfig.stationAudio?.ambient?.url]);

  const recordEnigmaSolved = async (file: FileItem) => {
    if (!user) return;
    try {
      const progressRef = doc(db, 'arg_progress', user.uid);
      const snap = await getDoc(progressRef);
      const existing = snap.exists() ? snap.data() : {};
      const currentIds: string[] = Array.isArray(existing?.solvedEnigmas) ? existing.solvedEnigmas : [];
      const currentNames: string[] = Array.isArray(existing?.solvedEnigmaNames) ? existing.solvedEnigmaNames : [];

      const nextIds = currentIds.includes(file.id) ? currentIds : [...currentIds, file.id];
      const nextNames = currentNames.includes(file.name) ? currentNames : [...currentNames, file.name];

      let lastTicketId = '';
      try {
        lastTicketId = localStorage.getItem('psi_last_ticket_id') || '';
      } catch {
        // ignore storage errors
      }

      const payload: Record<string, any> = {
        uid: user.uid,
        displayName: (profile?.displayName || user.displayName || 'Passageiro').slice(0, 100),
        email: (user.email || '').slice(0, 150),
        facadeBreached: true,
        solvedEnigmas: nextIds,
        solvedEnigmaNames: nextNames,
        solvedCount: nextIds.length,
        lastSolvedAt: serverTimestamp(),
        lastActivityAt: serverTimestamp(),
      };
      if (lastTicketId && lastTicketId.length <= 32) {
        payload.lastTicketId = existing?.lastTicketId || lastTicketId;
      }

      await setDoc(progressRef, payload, { merge: true });
    } catch (err) {
      console.warn('Falha ao registrar enigma resolvido:', err);
    }
  };

  // --- All Users Sync ---
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'users'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile));
      setAllUsers(items);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });
    return () => unsubscribe();
  }, [user]);

  // --- PWA Install Prompt ---
  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstallBtn(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallApp = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      addOutput('SYSTEM: PWA_INSTALLATION_SUCCESSFUL', 'success');
    } else {
      addOutput('SYSTEM: PWA_INSTALLATION_CANCELLED', 'error');
    }
    setDeferredPrompt(null);
    setShowInstallBtn(false);
  };

  useEffect(() => {
    try {
      localStorage.setItem('psi_crt_theme', crtTheme);
    } catch {
      // ignore storage errors
    }
  }, [crtTheme]);

  useEffect(() => {
    try {
      localStorage.setItem('psi_unlocked_files', JSON.stringify(unlockedFileIds));
    } catch {
      // ignore storage errors
    }
  }, [unlockedFileIds]);

  useEffect(() => {
    try {
      localStorage.setItem('psi_inserted_disks', JSON.stringify(unlockedDiskIds));
    } catch {
      // ignore storage errors
    }
  }, [unlockedDiskIds]);

  useEffect(() => {
    try {
      localStorage.setItem('psi_ejected_disks', JSON.stringify(ejectedDiskIds));
    } catch {
      // ignore storage errors
    }
  }, [ejectedDiskIds]);

  useEffect(() => {
    try {
      localStorage.setItem('psi_seen_disk_files', JSON.stringify(seenDiskFileIds));
    } catch {
      // ignore storage errors
    }
  }, [seenDiskFileIds]);

  const hasUnreadDiskFiles = floppyConfig.disks.some(
    (d) =>
      unlockedDiskIds.includes(d.id) &&
      d.files.some((df) => !seenDiskFileIds.includes(`${d.id}:${df.id}`))
  );

  useEffect(() => {
    return () => {
      if (outputTimerRef.current !== null) {
        window.clearTimeout(outputTimerRef.current);
      }
    };
  }, []);

  const clearOutputQueue = () => {
    if (outputTimerRef.current !== null) {
      window.clearTimeout(outputTimerRef.current);
      outputTimerRef.current = null;
    }
    outputQueueRef.current = [];
  };

  const flushOutputQueue = () => {
    if (outputTimerRef.current !== null) {
      window.clearTimeout(outputTimerRef.current);
      outputTimerRef.current = null;
    }
    if (outputQueueRef.current.length === 0) return;
    const pending = outputQueueRef.current;
    outputQueueRef.current = [];
    setHistory(prev => [...prev, ...pending]);
  };

  const pumpOutputQueue = () => {
    if (outputTimerRef.current !== null || outputQueueRef.current.length === 0) return;
    const next = outputQueueRef.current.shift()!;
    setHistory(prev => [...prev, next]);
    if (outputQueueRef.current.length > 0) {
      outputTimerRef.current = window.setTimeout(() => {
        outputTimerRef.current = null;
        pumpOutputQueue();
      }, 26);
    }
  };

  const addOutput = (
    text: string,
    type: CommandOutput['type'] = 'output',
    fileAction?: CommandOutput['fileAction']
  ) => {
    const entry: CommandOutput = {
      id: Math.random().toString(36).slice(2, 11),
      type,
      text,
      timestamp: Date.now(),
      fileAction,
    };
    if (type === 'input') {
      flushOutputQueue();
      setHistory(prev => [...prev, entry]);
      return;
    }
    outputQueueRef.current.push(entry);
    pumpOutputQueue();
  };

  const markFileUnlocked = (fileId: string) => {
    setUnlockedFileIds(prev => (prev.includes(fileId) ? prev : [...prev, fileId]));
  };

  const openDiskFileInViewer = (disk: FloppyDiskDef, diskFile: FloppyDiskFile) => {
    const fileKey = `${disk.id}:${diskFile.id}`;
    setSeenDiskFileIds((prev) => (prev.includes(fileKey) ? prev : [...prev, fileKey]));
    setViewerFile({
      id: `disk:${fileKey}`,
      name: diskFile.name,
      content: diskFile.content,
      parentPath: `/${disk.driveLabel.replace(':', '')}`,
      wasUnlocked: true,
      stamp: diskFile.stamp ?? null,
      audio: diskFile.audio ?? null,
    });
  };

  const handleEjectDisk = (disk: FloppyDiskDef) => {
    setEjectedDiskIds((prev) => (prev.includes(disk.id) ? prev : [...prev, disk.id]));
  };

  const handleReinsertDisk = (disk: FloppyDiskDef) => {
    setEjectedDiskIds((prev) => prev.filter((id) => id !== disk.id));
    pulseHddActivity(420);
  };

  const mountFloppyByCode = (rawCode: string): {
    ok: boolean;
    alreadyMounted?: boolean;
    reinserted?: boolean;
    disk?: FloppyDiskDef;
    message: string;
  } => {
    const matched = findFloppyByDriverCode(floppyConfig.disks, rawCode);
    if (!matched) {
      return {
        ok: false,
        message: 'CÓDIGO DE DRIVER INVÁLIDO: Nenhum disquete corresponde a esta sequência.',
      };
    }

    const alreadyUnlocked = unlockedDiskIds.includes(matched.id);
    if (alreadyUnlocked) {
      if (ejectedDiskIds.includes(matched.id)) {
        handleReinsertDisk(matched);
        return {
          ok: true,
          alreadyMounted: true,
          reinserted: true,
          disk: matched,
          message: `Unidade ${matched.driveLabel} (${matched.label}) reinserida na baia.`,
        };
      }
      return {
        ok: true,
        alreadyMounted: true,
        disk: matched,
        message: `Unidade ${matched.driveLabel} (${matched.label}) já está montada. Acesse seus arquivos na aba ARQUIVOS.`,
      };
    }

    const missingReqs = (matched.requiresDiskIds || []).filter((rid) => !unlockedDiskIds.includes(rid));
    if (missingReqs.length > 0) {
      const labels = missingReqs
        .map((rid) => floppyConfig.disks.find((d) => d.id === rid)?.driveLabel || rid)
        .join(' e ');
      return {
        ok: false,
        message: `DRIVER BLOQUEADO: Monte primeiro a(s) baia(s) ${labels} para liberar este disquete.`,
      };
    }

    const nextDiskIds = Array.from(new Set([...unlockedDiskIds, matched.id]));
    setUnlockedDiskIds(nextDiskIds);
    setEjectedDiskIds((prev) => prev.filter((id) => id !== matched.id));
    pulseHddActivity(650);

    if ((matched.unlockFileIds || []).length > 0) {
      setUnlockedFileIds((prev) => Array.from(new Set([...prev, ...(matched.unlockFileIds || [])])));
    }

    if (matched.triggerGlitch) {
      triggerTerminalGlitch(420, 0.55);
    }

    if (user) {
      const current = myArgProgressRef.current;
      const solvedEnigmas = Array.isArray(current?.solvedEnigmas) ? current!.solvedEnigmas : [];
      const solvedCount = typeof current?.solvedCount === 'number' ? current!.solvedCount : solvedEnigmas.length;
      const prevEvents = Array.isArray(current?.recentEvents) ? current!.recentEvents! : [];
      const nextEvents: ArgEventRecord[] = [
        {
          type: 'disk' as const,
          label: `Inseriu disquete ${matched.driveLabel} (${matched.label})`,
          atMs: Date.now(),
        },
        ...prevEvents,
      ].slice(0, 20);
      setDoc(
        doc(db, 'arg_progress', user.uid),
        {
          uid: user.uid,
          displayName: (profile?.displayName || user.displayName || 'Passageiro').slice(0, 100),
          email: (user.email || '').slice(0, 150),
          solvedEnigmas,
          solvedCount,
          unlockedDiskIds: nextDiskIds,
          recentEvents: nextEvents,
          lastActivityAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }

    return {
      ok: true,
      alreadyMounted: false,
      disk: matched,
      message:
        matched.mountMessage ||
        `Unidade ${matched.driveLabel} (${matched.label}) montada com sucesso.`,
    };
  };

  const getItemFolderPath = (parentId: string): string => {
    if (!parentId || parentId === 'root') return '/';
    const segments: string[] = [];
    let cursor: string | undefined = parentId;
    const guard = new Set<string>();
    while (cursor && cursor !== 'root' && !guard.has(cursor)) {
      guard.add(cursor);
      const folder = files.find(f => f.id === cursor && f.type === 'folder');
      if (!folder) break;
      segments.unshift(folder.name);
      cursor = folder.parentId;
    }
    return '/' + segments.join('/');
  };

  const openFileInViewer = (item: FileItem, wasUnlocked = false) => {
    setViewerFile({
      id: item.id,
      name: item.name,
      content: item.content,
      parentPath: getItemFolderPath(item.parentId),
      isEnigma: item.isEnigma,
      enigmaStage: item.enigmaStage,
      wasUnlocked,
      stamp: item.stamp ?? null,
      audio: item.audio ?? null,
    });
    if (item.isEnigma) {
      const ramCfg = ramMinigameConfigRef.current;
      const solvedIds = myArgProgressRef.current?.solvedEnigmas || [];
      if (
        ramCfg.enabled &&
        ramCfg.triggerOnOpenUnsolved &&
        solvedIds.length >= ramCfg.minSolvedToTrigger &&
        !solvedIds.includes(item.id)
      ) {
        window.setTimeout(() => {
          startRamPopupMinigame({ id: item.id, name: item.name });
        }, 1200);
      }
    }
  };

  const attemptOpenItem = (item: FileItem, inlinePassword?: string) => {
    const isProtected = Boolean(item.password);
    const alreadyUnlocked = !isProtected || unlockedFileIds.includes(item.id);

    if (!alreadyUnlocked) {
      if (inlinePassword !== undefined) {
        if (inlinePassword === item.password) {
          markFileUnlocked(item.id);
          playSuccess();
          addOutput(`SISTEMA: Acesso liberado para "${item.name}".`, 'success');
        } else {
          playError();
          addOutput(`ERRO: Senha incorreta para "${item.name}".`, 'error');
          if (item.passwordHint) {
            addOutput(`PISTA: ${item.passwordHint}`);
          }
          return;
        }
      } else {
        setLockedFile(item);
        addOutput(
          `SISTEMA: ${item.type === 'folder' ? 'A pasta' : 'O arquivo'} "${item.name}" está protegido por senha.`
        );
        if (item.passwordHint) {
          addOutput(`PISTA: ${item.passwordHint}`);
        }
        return;
      }
    }

    if (item.type === 'folder') {
      setCurrentPath(prev => [...prev, item.id]);
      setCurrentDirName(item.name);
      addOutput(`DIRETÓRIO: C:${getItemFolderPath(item.id).replace(/\//g, '\\')}`);
    } else {
      const wasUnlocked = isProtected && (unlockedFileIds.includes(item.id) || inlinePassword === item.password);
      addOutput(`VISOR.EXE: Carregando "${item.name}"...`, 'success');
      openFileInViewer(item, wasUnlocked);
    }
  };

  const scrollTerminalToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const container = terminalContainerRef.current;
    if (!container) return;
    isTerminalAtBottomRef.current = true;
    setIsTerminalAtBottom(true);
    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
  };

  useEffect(() => {
    if (view !== 'terminal' || !isTerminalAtBottomRef.current) return;
    const frameId = requestAnimationFrame(() => {
      const container = terminalContainerRef.current;
      if (!container) return;
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'auto',
      });
    });
    return () => cancelAnimationFrame(frameId);
  }, [history]);

  useEffect(() => {
    if (view !== 'terminal') return;
    const frameId = requestAnimationFrame(() => {
      const container = terminalContainerRef.current;
      if (!container) return;
      const { scrollTop, scrollHeight, clientHeight } = container;
      if (isTerminalAtBottomRef.current) {
        container.scrollTo({ top: scrollHeight, behavior: 'auto' });
        setIsTerminalAtTop(scrollHeight <= clientHeight + 20);
      } else {
        setIsTerminalAtTop(scrollTop < 40);
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [view, isTerminalFullscreen]);

  const handleLogin = async () => {
    console.log("Attempting login...");
    try {
      const result = await signInWithPopup(auth, googleProvider);
      console.log("Login successful:", result.user.email);
      playSuccess();
    } catch (error: any) {
      if (error?.code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError: any) {
          error = redirectError;
        }
      }

      console.error("Login error:", error);
      const message = error?.code === 'auth/unauthorized-domain'
        ? 'Este domínio não está autorizado no Firebase Authentication. Adicione hayato-takahashi-vtbr.github.io em Authentication > Settings > Authorized domains.'
        : error?.code === 'auth/operation-not-allowed'
          ? 'O login com Google está desativado. Ative o provedor Google em Firebase Authentication > Sign-in method.'
          : error?.message || 'Falha ao conectar ao sistema.';
      addOutput(`ERRO DE ACESSO: ${message}`, 'error');
    }
  };

  const handleLogout = async () => {
    pinnedNotesHydratedUidRef.current = null;
    lastSavedPinnedSigRef.current = null;
    setRamMinigameActive(false);
    setRamMinigameTargetEnigma(null);
    ramMinigameActiveRef.current = false;
    stopAllRadioAndCancelPending();
    await signOut(auth);
    setScratchNotes([]);
    try {
      localStorage.removeItem('psi_pinned_notes');
      sessionStorage.removeItem('psi_session_notes');
    } catch {
      // ignore storage errors
    }
    clearOutputQueue();
    setViewerFile(null);
    setLockedFile(null);
    setHistory([]);
    setCurrentPath([]);
    setCurrentDirName('root');
    setView('terminal');
    addOutput('SISTEMA: Sessão encerrada. Conexão segura finalizada.', 'success');
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDisplayName.trim() || !user || !profile) return;

    // Check update limits (2 updates every 7 days)
    const now = new Date();
    const lastResetRaw = profile.lastProfileUpdateReset;
    const parseResetDate = (val: any): Date | null => {
      if (!val) return null;
      if (typeof val.toDate === 'function') return val.toDate();
      if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
      if (typeof val === 'number' || typeof val === 'string') {
        const parsed = new Date(val);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }
      if (typeof val === 'object' && typeof val.seconds === 'number') {
        return new Date(val.seconds * 1000);
      }
      return null;
    };

    const parsedLastReset = parseResetDate(lastResetRaw);
    const lastReset = parsedLastReset ?? new Date(0);
    const diffDays = (now.getTime() - lastReset.getTime()) / (1000 * 60 * 60 * 24);
    
    let currentCount = profile.profileUpdateCount || 0;
    const shouldReset = !parsedLastReset || diffDays >= 7;
    const firestoreReset = shouldReset ? serverTimestamp() : lastResetRaw;
    const localReset = shouldReset ? now : lastResetRaw;

    if (shouldReset) {
      currentCount = 0;
    }

    if (currentCount >= 2 && profile.role !== 'admin') {
      playError();
      addOutput('ERRO: Limite de alterações atingido (máximo 2 a cada 7 dias).', 'error');
      return;
    }

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: newDisplayName.trim(),
        photoURL: newPhotoURL.trim(),
        bio: newBio.trim(),
        profileUpdateCount: currentCount + 1,
        lastProfileUpdateReset: firestoreReset
      });
      setProfile(prev => prev ? { 
        ...prev, 
        displayName: newDisplayName.trim(), 
        photoURL: newPhotoURL.trim(),
        bio: newBio.trim(),
        profileUpdateCount: currentCount + 1,
        lastProfileUpdateReset: localReset
      } : null);
      setIsEditingProfile(false);
      setNewDisplayName('');
      setNewPhotoURL('');
      setNewBio('');
      playSuccess();
      addOutput(`SISTEMA: Perfil atualizado. Novo identificador: ${newDisplayName.trim()}`, 'success');
      addOutput(`INFO: ${2 - (currentCount + 1)} alteração(ões) restante(s) neste período.`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
  };

  const handleAuthorizeUser = async (userId: string, authorize: boolean) => {
    if (profile?.role !== 'admin') return;
    try {
      await updateDoc(doc(db, 'users', userId), {
        authorizedForSecure: authorize
      });
      addOutput(`SYSTEM: User authorization updated.`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}`);
    }
  };


  const getPathString = () => {
    if (currentPath.length === 0) return '/';
    const names = currentPath.map(id => files.find(f => f.id === id)?.name || '???');
    return '/' + names.join('/');
  };

  const executeCommand = async (cmd: string) => {
    // Better parser that handles quotes
    const regex = /[^\s"']+|"([^"]*)"|'([^']*)'/g;
    const parts: string[] = [];
    let match;
    while ((match = regex.exec(cmd.trim())) !== null) {
      parts.push(match[1] || match[2] || match[0]);
    }

    if (parts.length === 0) return;
    const action = parts[0].toLowerCase();
    const args = parts.slice(1);
    const trimmedCmd = cmd.trim();
    if (trimmedCmd) {
      setCommandHistory(prev =>
        prev[prev.length - 1] === trimmedCmd ? prev : [...prev.slice(-49), trimmedCmd]
      );
      setCommandHistoryIndex(-1);
      setCommandDraft('');
    }

    setSuggestions([]);
    setSuggestionIndex(-1);

    addOutput(`${profile?.displayName || 'visitante'}@psi:${getPathString()}$ ${cmd}`, 'input');

    if (!user && !['login', 'entrar', 'help', 'ajuda', 'clear', 'limpar', 'bilhete', 'ticket', 'status', '3301', 'reiniciar', 'reboot'].includes(action)) {
      playError();
      addOutput('ERRO: Autenticação necessária. Digite "entrar" (ou "login") para continuar.', 'error');
      return;
    }

    playCommandExec();
    playDiskSeek();
    pulseHddActivity(480);

    switch (action) {
      case 'ajuda':
      case 'help':
        addOutput('COMANDOS DISPONÍVEIS:');
        addOutput('  entrar / login         - Conectar ao terminal');
        addOutput('  sair / logout          - Encerrar sessão');
        addOutput('  ls [-a]                - Listar arquivos e pastas (-a revela ocultos)');
        addOutput('  tree / arvore [-a]     - Exibir árvore de diretórios');
        addOutput('  buscar / grep [termo] [-a|-n|-c] - Pesquisar arquivos e pistas');
        addOutput('  pistas / clues [termo?] [-a] - Consultar arquivo de pistas');
        addOutput('  decodificar [texto|morse] [-s] - Converter texto e Morse (CW)');
        addOutput('  varrer / scan          - Varrer faixas ativas do receptor');
        addOutput('  operador / whoami      - Crachá e dados da sessão atual');
        addOutput('  cd [pasta] [senha?]    - Entrar em uma pasta (".." para voltar)');
        addOutput('  cat / ler [arq] [senha?] - Exibir arquivo no visor');
        addOutput('  abrir / open [nome] [senha?] - Abrir arquivo ou pasta');
        addOutput('  enigmas / progresso    - Ver registros cifrados e decifrados');
        addOutput('  driver / disquete [cód] - Listar ou inserir disquetes (aba ARQUIVOS)');
        addOutput('  dica / hint [arquivo]  - Ver a dica de um enigma');
        addOutput('  resolver / solve [arquivo] [resposta] - Resolver um enigma');
        addOutput('  hora / date            - Data, hora do sistema e modo CRT');
        addOutput('  freq / radio [valor]   - Sintonizar receptor AM/FM/OC da estação');
        addOutput('  notas / nota [add|rm|limpar] - Bloco temporário desta sessão');
        addOutput('  man [comando]          - Manual técnico de bancada (1977)');
        addOutput('  historico / history [limpar?] - Ver comandos desta sessão');
        addOutput('  status                 - Diagnóstico rápido da conexão PSI');
        addOutput('  bilhete / ticket       - Reemitir passagem dourada para Éden');
        addOutput('  reiniciar / reboot     - Reiniciar a estação');
        addOutput('  pwd                    - Mostrar diretório atual');
        addOutput('  limpar / clear         - Limpar histórico do terminal');
        const publicCustomCmds = secretsConfig.customCommands.filter((c) => !c.hiddenFromHelp);
        if (publicCustomCmds.length > 0) {
          addOutput('COMANDOS DA ESTAÇÃO:');
          publicCustomCmds.forEach((c) => {
            addOutput(`  ${c.command.padEnd(22, ' ')} - ${c.description}`);
          });
        }
        if (profile?.role === 'admin') {
          addOutput('COMANDOS DE ADMINISTRAÇÃO:');
          addOutput('  mkdir [nome]           - Criar pasta');
          addOutput('  touch [nome] [texto]   - Criar arquivo');
          addOutput('  edit [nome] [texto]    - Editar conteúdo do arquivo');
          addOutput('  mv [nome] [pasta]      - Mover arquivo/pasta');
          addOutput('  rm [nome]              - Excluir arquivo ou pasta');
          addOutput('  chmod [nome] [senha] [dica?] - Definir ou remover senha');
          addOutput('  enigma [nome] [solucao] - Definir enigma');
          addOutput('  upload                 - Enviar imagem/arquivo do dispositivo');
          addOutput('  template               - Listar modelos de texto');
          addOutput('  spawn [modelo] [nome]  - Criar arquivo a partir de modelo');
        }
        break;

      case 'limpar':
      case 'clear':
        clearOutputQueue();
        setHistory([]);
        break;

      case 'enigmas':
      case 'progresso': {
        const allEnigmas = files
          .filter(f => f.type === 'file' && f.isEnigma)
          .sort((a, b) => (a.enigmaStage ?? 999) - (b.enigmaStage ?? 999));
        const solvedIds = myArgProgress?.solvedEnigmas || [];
        addOutput('--- REGISTRO DE DECIFRAÇÃO ---');
        addOutput(`Fachada do bilhete: ${myArgProgress?.facadeBreached || hasUnlockedFacade ? 'ROMPIDA' : 'INTACTA'}`);
        addOutput(`Enigmas resolvidos: ${solvedIds.length} / ${allEnigmas.length}`);
        if (allEnigmas.length === 0) {
          addOutput('Nenhum enigma cadastrado no momento.');
        } else {
          allEnigmas.forEach((f, idx) => {
            const stageLabel = `Etapa ${typeof f.enigmaStage === 'number' ? f.enigmaStage : idx + 1}`;
            const isSolved = solvedIds.includes(f.id);
            const lockTag = f.password ? ' [COM SENHA]' : '';
            addOutput(`  ${isSolved ? '[✓]' : '[ ]'} ${stageLabel}: ${f.name}${lockTag}${isSolved ? ' (RESOLVIDO)' : ''}`);
          });
          addOutput('DICA: Use "dica [arquivo]" para obter uma pista ou "resolver [arquivo] [resposta]".');
        }
        addOutput('--- FIM DO RELATÓRIO ---');
        break;
      }

      case 'dica':
      case 'hint': {
        const hintTarget = args[0];
        if (!hintTarget) {
          playError();
          addOutput('USO: dica [nome_do_arquivo]', 'error');
          break;
        }
        const hintFile = files.find(f => f.parentId === getCurrentFolderId() && f.name === hintTarget && f.type === 'file');
        if (!hintFile) {
          playError();
          addOutput(`ERRO: Arquivo "${hintTarget}" não encontrado nesta pasta.`, 'error');
          break;
        }
        if (!hintFile.isEnigma) {
          addOutput(`SISTEMA: "${hintTarget}" não está marcado como enigma.`);
          break;
        }
        if (hintFile.enigmaHint) {
          addOutput(`PISTA (${hintFile.name}): ${hintFile.enigmaHint}`, 'success');
          playSuccess();
        } else {
          addOutput(`SISTEMA: Nenhuma dica adicional registrada para "${hintFile.name}".`);
        }
        break;
      }

      case 'resolver':
      case 'solve':
        const solveName = args[0];
        const solution = args.slice(1).join(' ').trim();
        if (!solveName || !solution) {
          playError();
          addOutput('USO: resolver [arquivo] [resposta]', 'error');
          break;
        }
        const enigmaFile = files.find(f => f.parentId === getCurrentFolderId() && f.name === solveName && f.type === 'file');
        if (!enigmaFile || !enigmaFile.isEnigma) {
          playError();
          addOutput(`ERRO: "${solveName}" não é um enigma nesta pasta.`, 'error');
          break;
        }
        if (enigmaFile.enigmaSolution && solution.toLowerCase() === enigmaFile.enigmaSolution.trim().toLowerCase()) {
          playEnigmaSolved();
          addOutput(`SUCESSO: Enigma "${solveName}" resolvido!`, 'success');
          const prevSolvedCount = (myArgProgressRef.current?.solvedEnigmas || []).length;
          const alreadySolved = (myArgProgressRef.current?.solvedEnigmas || []).includes(enigmaFile.id);
          const nextSolvedCount = alreadySolved ? prevSolvedCount : prevSolvedCount + 1;
          await recordEnigmaSolved(enigmaFile);
          if (enigmaFile.enigmaNextMessage) {
            addOutput(`MENSAGEM DESBLOQUEADA: ${enigmaFile.enigmaNextMessage}`, 'success');
          }
          const ramCfg = ramMinigameConfigRef.current;
          if (
            ramCfg.enabled &&
            ramCfg.triggerOnSolve &&
            !alreadySolved &&
            nextSolvedCount >= ramCfg.minSolvedToTrigger
          ) {
            window.setTimeout(() => {
              startRamPopupMinigame({ id: enigmaFile.id, name: enigmaFile.name });
            }, 900);
          }
        } else {
          playError();
          addOutput('ERRO: Resposta incorreta. Tente novamente.', 'error');
        }
        break;

      case 'enigma':
        if (profile?.role !== 'admin') {
          addOutput('ERROR: Permission denied.', 'error');
          break;
        }
        const eName = args[0];
        const eSol = args.slice(1).join(' ');

        if (!eName || !eSol) {
          addOutput('USO: enigma [arquivo] [solucao]', 'error');
          break;
        }
        const fileToEnigma = files.find(f => f.parentId === getCurrentFolderId() && f.name === eName && f.type === 'file');
        if (fileToEnigma) {
          try {
            await updateDoc(doc(db, 'files', fileToEnigma.id), {
              isEnigma: true,
              enigmaSolution: eSol,
            });
            addOutput(`SISTEMA: Enigma definido para "${eName}". Solução: ${eSol}`, 'success');
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, `files/${fileToEnigma.id}`);
          }
        } else {
          addOutput(`ERROR: File "${eName}" not found.`, 'error');
        }
        break;

      case 'users':
        if (!isAdmin) {
          addOutput('ERROR: Access restricted to administrators.', 'error');
          break;
        }
        if (allUsers.length === 0) {
          addOutput('SYSTEM: No users detected in mainframe.');
        } else {
          addOutput('--- REGISTERED USERS ---');
          allUsers.forEach(u => {
            const idInfo = profile?.role === 'admin' ? ` (ID: ${u.mainframeId})` : '';
            addOutput(`${u.displayName}${idInfo} [${u.role.toUpperCase()}]`);
          });
        }
        break;

      case 'promote':
        if (profile?.role !== 'admin') {
          addOutput('ERROR: Administrative privileges required.', 'error');
          break;
        }
        const promoteTarget = args[0];
        if (!promoteTarget) {
          addOutput('USAGE: promote [partial_uid_or_name]', 'error');
          break;
        }
        const userToPromote = allUsers.find(u => u.displayName.toLowerCase() === promoteTarget.toLowerCase() || u.uid.startsWith(promoteTarget));
        if (userToPromote) {
          try {
            await updateDoc(doc(db, 'users', userToPromote.uid), { role: 'admin' });
            addOutput(`SYSTEM: User "${userToPromote.displayName}" promoted to ADMIN.`, 'success');
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, `users/${userToPromote.uid}`);
          }
        } else {
          addOutput(`ERROR: User "${promoteTarget}" not found.`, 'error');
        }
        break;

      case 'pwd':
        addOutput(`DIRETÓRIO ATUAL: ${getPathString()}`);
        break;

      case 'abrir':
      case 'open': {
        const openName = args[0];
        const openPass = args[1];
        if (!openName) {
          playError();
          addOutput('USO: abrir [nome] [senha opcional]', 'error');
          break;
        }
        const folderItems = files.filter(f => f.parentId === getCurrentFolderId());
        const itemToOpen =
          folderItems.find(f => f.name === openName) ||
          folderItems.find(f => f.name.toLowerCase() === openName.toLowerCase());
        if (!itemToOpen) {
          playError();
          addOutput(`ERRO: "${openName}" não encontrado.`, 'error');
          break;
        }
        attemptOpenItem(itemToOpen, openPass);
        break;
      }

      case 'entrar':
      case 'login':
        if (user) addOutput('SISTEMA: Você já está conectado.');
        else handleLogin();
        break;

      case 'sair':
      case 'logout':
        handleLogout();
        break;

      case 'ls': {
        const showHidden = args.includes('-a') || args.includes('--all');
        const currentId = getCurrentFolderId();
        const allItems = [...files]
          .filter(f => f.parentId === currentId)
          .sort((a, b) => {
            if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
            return a.name.localeCompare(b.name);
          });
        const hiddenCount = allItems.filter(f => f.name.startsWith('.')).length;
        const items = showHidden ? allItems : allItems.filter(f => !f.name.startsWith('.'));

        if (items.length === 0) {
          addOutput('Pasta vazia.');
          if (!showHidden && hiddenCount > 0) {
            addOutput(`(${hiddenCount} item(ns) oculto(s) — tente "ls -a")`);
          }
        } else {
          addOutput(
            `DIRETÓRIO: C:${getPathString().replace(/\//g, '\\')} (${items.length} item(ns)${showHidden ? ', incl. ocultos' : ''}) — clique para abrir`
          );
          items.forEach(item => {
            const isLocked = Boolean(item.password);
            const isUnlocked = isLocked && unlockedFileIds.includes(item.id);
            const isHidden = item.name.startsWith('.');
            const prefix = item.type === 'folder' ? '[PASTA] ' : '        ';
            const suffix = isLocked
              ? isUnlocked
                ? ' (DESBLOQUEADO)'
                : ' (BLOQUEADO)'
              : item.isEnigma
                ? ' (ENIGMA)'
                : isHidden
                  ? ' (OCULTO)'
                  : '';
            addOutput(`${prefix}${item.name}${suffix}`, 'output', {
              id: item.id,
              name: item.name,
              type: item.type,
              locked: isLocked,
              unlocked: isUnlocked,
              isEnigma: item.isEnigma,
              hidden: isHidden,
            });
          });
          if (!showHidden && hiddenCount > 0) {
            addOutput(`(${hiddenCount} item(ns) oculto(s) — tente "ls -a")`);
          }
        }
        break;
      }

      case 'cd': {
        const target = args[0];
        const cdPass = args[1];
        if (!target || target === '/' || target === '~') {
          setCurrentPath([]);
          setCurrentDirName('root');
        } else if (target === '..') {
          if (currentPath.length > 0) {
            const newPath = [...currentPath];
            newPath.pop();
            setCurrentPath(newPath);
            const parentId = newPath.length > 0 ? newPath[newPath.length - 1] : 'root';
            if (parentId === 'root') {
              setCurrentDirName('root');
            } else {
              const parentDir = files.find(f => f.id === parentId);
              setCurrentDirName(parentDir?.name || 'root');
            }
          }
        } else {
          const currentFolders = files.filter(f => f.parentId === getCurrentFolderId() && f.type === 'folder');
          const folder =
            currentFolders.find(f => f.name === target) ||
            currentFolders.find(f => f.name.toLowerCase() === target.toLowerCase());
          if (folder) {
            attemptOpenItem(folder, cdPass);
          } else {
            playError();
            addOutput(`ERRO: Pasta "${target}" não encontrada.`, 'error');
          }
        }
        break;
      }

      case 'ler':
      case 'cat': {
        const fileName = args[0];
        const filePass = args[1];
        if (!fileName) {
          playError();
          addOutput('USO: cat [nome_do_arquivo] [senha opcional]', 'error');
          break;
        }
        const currentFiles = files.filter(f => f.parentId === getCurrentFolderId() && f.type === 'file');
        const file =
          currentFiles.find(f => f.name === fileName) ||
          currentFiles.find(f => f.name.toLowerCase() === fileName.toLowerCase());
        if (file) {
          attemptOpenItem(file, filePass);
        } else {
          playError();
          addOutput(`ERRO: Arquivo "${fileName}" não encontrado.`, 'error');
        }
        break;
      }

      case 'mkdir':
        if (profile?.role !== 'admin') {
          playError();
          addOutput('ERRO: Permissão negada. Apenas administradores.', 'error');
          break;
        }
        const dirName = args[0];
        if (!dirName) {
          playError();
          addOutput('USO: mkdir [nome_da_pasta]', 'error');
          break;
        }
        if (files.some(f => f.parentId === getCurrentFolderId() && f.name === dirName)) {
          playError();
          addOutput(`ERRO: Já existe um item chamado "${dirName}".`, 'error');
          break;
        }
        try {
          await addDoc(collection(db, 'files'), {
            name: dirName,
            type: 'folder',
            parentId: getCurrentFolderId(),
            ownerId: user?.uid,
            createdAt: serverTimestamp()
          });
          playSuccess();
          addOutput(`SISTEMA: Pasta "${dirName}" criada.`);
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'files');
        }
        break;

      case 'touch':
        if (profile?.role !== 'admin') {
          playError();
          addOutput('ERRO: Permissão negada.', 'error');
          break;
        }
        const newFileName = args[0];
        const content = args.slice(1).join(' ');
        if (!newFileName) {
          playError();
          addOutput('USO: touch [nome] [conteúdo...]', 'error');
          break;
        }
        if (files.some(f => f.parentId === getCurrentFolderId() && f.name === newFileName)) {
          playError();
          addOutput(`ERRO: Já existe um item chamado "${newFileName}".`, 'error');
          break;
        }
        try {
          await addDoc(collection(db, 'files'), {
            name: newFileName,
            type: 'file',
            content: content || '',
            parentId: getCurrentFolderId(),
            ownerId: user?.uid,
            createdAt: serverTimestamp()
          });
          playSuccess();
          addOutput(`SISTEMA: Arquivo "${newFileName}" criado.`, 'success');
          addOutput(`DICA: Use "edit ${newFileName} [conteúdo]" para alterá-lo.`);
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'files');
        }
        break;

      case 'edit':
        if (profile?.role !== 'admin') {
          playError();
          addOutput('ERRO: Permissão negada.', 'error');
          break;
        }
        const editName = args[0];
        const newContent = args.slice(1).join(' ');
        if (!editName) {
          playError();
          addOutput('USO: edit [nome] [novo conteúdo...]', 'error');
          break;
        }
        const fileToEdit = files.find(f => f.parentId === getCurrentFolderId() && f.name === editName && f.type === 'file');
        if (fileToEdit) {
          try {
            await updateDoc(doc(db, 'files', fileToEdit.id), { content: newContent });
            playSuccess();
            addOutput(`SISTEMA: Arquivo "${editName}" atualizado.`, 'success');
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, `files/${fileToEdit.id}`);
          }
        } else {
          playError();
          addOutput(`ERRO: Arquivo "${editName}" não encontrado nesta pasta.`, 'error');
        }
        break;

      case 'mv':
        if (profile?.role !== 'admin') {
          playError();
          addOutput('ERRO: Permissão negada.', 'error');
          break;
        }
        const sourceName = args[0];
        const destName = args[1];
        if (!sourceName || !destName) {
          playError();
          addOutput('USO: mv [origem] [pasta_destino]', 'error');
          break;
        }
        const itemToMove = files.find(f => f.parentId === getCurrentFolderId() && f.name === sourceName);
        if (!itemToMove) {
          playError();
          addOutput(`ERRO: Item "${sourceName}" não encontrado.`, 'error');
          break;
        }
        
        let destFolder;
        if (destName === '..') {
          if (currentPath.length > 0) {
            const parentId = currentPath.length > 1 ? currentPath[currentPath.length - 2] : 'root';
            destFolder = { id: parentId };
          } else {
            playError();
            addOutput('ERRO: Você já está na pasta raiz.', 'error');
            break;
          }
        } else if (destName === '/') {
          destFolder = { id: 'root' };
        } else {
          destFolder = files.find(f => f.parentId === getCurrentFolderId() && f.name === destName && f.type === 'folder');
        }

        if (destFolder) {
          try {
            await updateDoc(doc(db, 'files', itemToMove.id), { parentId: destFolder.id });
            playSuccess();
            addOutput(`SISTEMA: "${sourceName}" movido para "${destName}".`, 'success');
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, `files/${itemToMove.id}`);
          }
        } else {
          playError();
          addOutput(`ERRO: Pasta de destino "${destName}" não encontrada.`, 'error');
        }
        break;

      case 'rm':
        if (profile?.role !== 'admin') {
          playError();
          addOutput('ERRO: Permissão negada.', 'error');
          break;
        }
        const rmTarget = args[0];
        const toDelete = files.find(f => f.parentId === getCurrentFolderId() && f.name === rmTarget);
        if (toDelete) {
          try {
            await deleteDoc(doc(db, 'files', toDelete.id));
            playSuccess();
            addOutput(`SISTEMA: "${rmTarget}" removido.`);
          } catch (error) {
            handleFirestoreError(error, OperationType.DELETE, `files/${toDelete.id}`);
          }
        } else {
          playError();
          addOutput(`ERRO: "${rmTarget}" não encontrado.`, 'error');
        }
        break;

      case 'chmod':
        if (profile?.role !== 'admin') {
          playError();
          addOutput('ERRO: Permissão negada.', 'error');
          break;
        }
        const chmodTarget = args[0];
        const pass = args[1];
        const passHint = args.slice(2).join(' ').trim();
        const itemToLock = files.find(f => f.parentId === getCurrentFolderId() && f.name === chmodTarget);
        if (itemToLock) {
          try {
            await updateDoc(doc(db, 'files', itemToLock.id), {
              password: pass || null,
              passwordHint: pass ? passHint || null : null,
            });
            playSuccess();
            addOutput(
              pass
                ? `SISTEMA: Senha definida para "${chmodTarget}"${passHint ? ` (dica salva)` : ''}.`
                : `SISTEMA: Proteção por senha removida de "${chmodTarget}".`,
              'success'
            );
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, `files/${itemToLock.id}`);
          }
        } else {
          playError();
          addOutput(`ERRO: "${chmodTarget}" não encontrado.`, 'error');
        }
        break;

      case 'upload':
        if (!isAdmin) {
          playError();
          addOutput('ERRO: Permissão negada. Apenas administradores.', 'error');
          break;
        }
        fileInputRef.current?.click();
        addOutput('SISTEMA: Abrindo seletor de arquivos...');
        break;

      case 'template':
        addOutput('MODELOS DISPONÍVEIS:');
        Object.keys(TEMPLATES).forEach(t => addOutput(`  - ${t}`));
        break;

      case 'spawn':
        if (profile?.role !== 'admin') {
          playError();
          addOutput('ERRO: Permissão negada.', 'error');
          break;
        }
        const tType = args[0] as keyof typeof TEMPLATES;
        const tName = args[1];
        if (!TEMPLATES[tType] || !tName) {
          playError();
          addOutput('USO: spawn [modelo] [nome_do_arquivo]', 'error');
          break;
        }
        try {
          await addDoc(collection(db, 'files'), {
            name: tName,
            type: 'file',
            content: TEMPLATES[tType],
            parentId: getCurrentFolderId(),
            ownerId: user?.uid,
            createdAt: serverTimestamp()
          });
          playSuccess();
          addOutput(`SISTEMA: Modelo "${tType}" criado como "${tName}".`, 'success');
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'files');
        }
        break;

      case 'bilhete':
      case 'ticket':
        playClick();
        addOutput('SISTEMA: Reabrindo emissora de passagens douradas...');
        addOutput('DICA: Use "Voltar ao Terminal" (ou ESC) para retornar sem perder sua sessão.');
        setShowTicketReissueModal(true);
        break;

      case 'status': {
        triggerTerminalGlitch(340, 0.35);
        const totalFilesCount = files.filter(f => f.type === 'file').length;
        const totalFoldersCount = files.filter(f => f.type === 'folder').length;
        const totalEnigmasCount = files.filter(f => f.type === 'file' && f.isEnigma).length;
        let lastTicket: string | null = null;
        try {
          lastTicket = localStorage.getItem('psi_last_ticket_id');
        } catch {
          // ignore storage errors
        }
        addOutput('================================================');
        addOutput('PSI // DIAGNÓSTICO DE SISTEMA');
        addOutput('================================================');
        addOutput('Entidade ativa:      PSI');
        addOutput('Fachada externa:     ROMPIDA');
        addOutput('Estação de origem:   ZERO (Linha 00)');
        addOutput('Próxima partida:     03:01');
        addOutput('Anomalia residual:   DETECTADA', 'error');
        addOutput(`Diretório atual:     ${getPathString()}`);
        addOutput(`Registros visíveis:  ${totalFilesCount} arquivos / ${totalFoldersCount} pastas`);
        addOutput(`Enigmas cadastrados: ${totalEnigmasCount}`);
        if (lastTicket) {
          addOutput(`Último bilhete:      ${lastTicket}`);
        }
        addOutput('Estado da linha:     OBSERVAÇÃO CONTÍNUA');
        addOutput('================================================');
        break;
      }

      case '3301':
        triggerTerminalGlitch(600, 0.85);
        addOutput('................................................');
        addOutput('[SINAL INTERCEPTADO // 03:01]', 'error');
        addOutput('3301 // 3301 // 3301', 'error');
        addOutput('O expresso não espera quem olha apenas para o trilho.');
        addOutput('Algumas falhas não são erros — são convites.');
        addOutput('Procure nos arquivos da raiz o que ficou para trás.');
        addOutput('[TRANSMISSÃO ENCERRADA]');
        addOutput('................................................');
        break;

      case 'tree':
      case 'arvore': {
        const showHidden = args.includes('-a') || args.includes('--all');
        const startId = getCurrentFolderId();
        const startLabel = startId === 'root' ? 'C:\\' : `C:${getPathString().replace(/\//g, '\\')}`;
        const visited = new Set<string>([startId]);
        let folderCount = 0;
        let fileCount = 0;
        let skippedHidden = 0;

        addOutput(`ÁRVORE DE DIRETÓRIOS: ${startLabel}${showHidden ? ' (incl. ocultos)' : ''}`);
        addOutput('.');

        const walkTree = (parentId: string, prefix: string) => {
          const allChildren = files
            .filter(f => f.parentId === parentId)
            .sort((a, b) => {
              if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
              return a.name.localeCompare(b.name);
            });
          const visibleChildren = showHidden
            ? allChildren
            : allChildren.filter(f => {
                if (f.name.startsWith('.')) {
                  skippedHidden += 1;
                  return false;
                }
                return true;
              });

          visibleChildren.forEach((child, idx) => {
            const isLast = idx === visibleChildren.length - 1;
            const branch = isLast ? '└── ' : '├── ';
            const nextPrefix = prefix + (isLast ? '    ' : '│   ');
            const isLocked = Boolean(child.password);
            const isUnlocked = isLocked && unlockedFileIds.includes(child.id);
            const isHidden = child.name.startsWith('.');
            const tags: string[] = [];
            if (isHidden) tags.push('OCULTO');
            if (isLocked) tags.push(isUnlocked ? 'ABERTO' : 'BLOQ');
            if (child.isEnigma) tags.push('ENIGMA');
            const tagText = tags.length > 0 ? ` [${tags.join(' ')}]` : '';

            if (child.type === 'folder') {
              folderCount += 1;
              addOutput(`${prefix}${branch}${child.name}\\${tagText}`);
              const canEnter = isAdmin || !isLocked || isUnlocked;
              if (canEnter && !visited.has(child.id)) {
                visited.add(child.id);
                walkTree(child.id, nextPrefix);
              }
            } else {
              fileCount += 1;
              addOutput(`${prefix}${branch}${child.name}${tagText}`);
            }
          });
        };

        walkTree(startId, '');
        addOutput(`Resumo: ${folderCount} pasta(s), ${fileCount} arquivo(s).`);
        if (!showHidden && skippedHidden > 0) {
          addOutput(`(${skippedHidden} item(ns) oculto(s) ignorado(s) — tente "tree -a")`);
        }
        break;
      }

      case 'buscar':
      case 'grep': {
        const showHidden = args.includes('-a') || args.includes('--all');
        const namesOnly = args.includes('-n') || args.includes('--nome');
        const contentOnly = args.includes('-c') || args.includes('--conteudo');
        const queryTerms = args.filter(
          (a) => a !== '-a' && a !== '--all' && a !== '-n' && a !== '--nome' && a !== '-c' && a !== '--conteudo'
        );
        const rawQuery = queryTerms.join(' ').trim();
        if (!rawQuery) {
          playError();
          addOutput('USO: buscar [termo] [-a] [-n|-c]  (ex: buscar 47  |  buscar -a nota  |  buscar -c 1977)', 'error');
          break;
        }
        const needle = rawQuery.toLowerCase();
        const matches: Array<{
          item: FileItem;
          pathLabel: string;
          detail: string;
          isLocked: boolean;
          isUnlocked: boolean;
          isHidden: boolean;
        }> = [];
        const visited = new Set<string>(['root']);

        const walkSearch = (parentId: string, parentPath: string, insideHidden: boolean) => {
          const children = files
            .filter(f => f.parentId === parentId)
            .sort((a, b) => a.name.localeCompare(b.name));

          for (const child of children) {
            const isHidden = insideHidden || child.name.startsWith('.');
            if (isHidden && !showHidden) continue;

            const pathLabel = parentPath ? `${parentPath}\\${child.name}` : child.name;
            const isLocked = Boolean(child.password);
            const isUnlocked = isLocked && unlockedFileIds.includes(child.id);
            const nameMatch = !contentOnly && child.name.toLowerCase().includes(needle);

            if (child.type === 'folder') {
              if (nameMatch) {
                matches.push({
                  item: child,
                  pathLabel: `${pathLabel}\\`,
                  detail: 'nome da pasta',
                  isLocked,
                  isUnlocked,
                  isHidden,
                });
              }
              const canEnter = isAdmin || !isLocked || isUnlocked;
              if (canEnter && !visited.has(child.id)) {
                visited.add(child.id);
                walkSearch(child.id, pathLabel, isHidden);
              }
            } else {
              const canReadContent =
                !namesOnly &&
                (isAdmin || !isLocked || isUnlocked) &&
                Boolean(child.content) &&
                !(child.content || '').startsWith('[IMAGE_DATA]');
              let snippet = '';
              if (canReadContent && child.content) {
                const lines = child.content.split(/\r?\n/);
                const lineIdx = lines.findIndex(line => line.toLowerCase().includes(needle));
                if (lineIdx !== -1) {
                  const trimmed = lines[lineIdx].trim();
                  const shortLine = trimmed.length > 52 ? `${trimmed.slice(0, 52)}...` : trimmed;
                  snippet = `L${lineIdx + 1}: ${shortLine}`;
                }
              }

              if (nameMatch || snippet) {
                matches.push({
                  item: child,
                  pathLabel,
                  detail: snippet || 'nome do arquivo',
                  isLocked,
                  isUnlocked,
                  isHidden,
                });
              }
            }
          }
        };

        walkSearch('root', '', false);

        const clueMatches = namesOnly
          ? []
          : secretsConfig.indexedClues.filter((clue) => {
              if (clue.hidden && !showHidden) return false;
              return (
                clue.code.toLowerCase().includes(needle) ||
                clue.keyword.toLowerCase().includes(needle) ||
                clue.title.toLowerCase().includes(needle) ||
                clue.text.toLowerCase().includes(needle) ||
                clue.sourceLabel.toLowerCase().includes(needle)
              );
            });

        const publicStationMatches = contentOnly
          ? []
          : radioConfig.customStations.filter((s) => {
              if (!s.showInDial) return false;
              return (
                s.frequency.toLowerCase().includes(needle) ||
                s.name.toLowerCase().includes(needle) ||
                s.lines.some((l) => l.toLowerCase().includes(needle))
              );
            });

        const totalResults = matches.length + clueMatches.length + publicStationMatches.length;

        if (totalResults === 0) {
          addOutput(`BUSCA: Nenhum resultado para "${rawQuery}"${showHidden ? ' (incl. ocultos)' : ''}.`);
          if (!showHidden) {
            addOutput('DICA: Adicione "-a" para incluir arquivos, pastas e pistas ocultas.');
          }
        } else {
          const capped = matches.slice(0, 40);
          addOutput(
            `BUSCA: ${totalResults} resultado(s) para "${rawQuery}"${showHidden ? ' (incl. ocultos)' : ''} [arq:${matches.length} | pistas:${clueMatches.length} | rádio:${publicStationMatches.length}]`,
            'success'
          );
          capped.forEach(m => {
            addOutput(`${m.pathLabel} — ${m.detail}`, 'output', {
              id: m.item.id,
              name: m.item.name,
              label: m.pathLabel,
              detail: m.detail,
              type: m.item.type,
              locked: m.isLocked,
              unlocked: m.isUnlocked,
              isEnigma: m.item.isEnigma,
              hidden: m.isHidden,
            });
          });
          if (matches.length > capped.length) {
            addOutput(`(... mais ${matches.length - capped.length} arquivo(s) omitido(s) — refine a busca)`);
          }
          clueMatches.forEach((clue) => {
            addOutput(`  [PISTA ${clue.code}${clue.hidden ? ' • OCULTA' : ''}] ${clue.title}: ${clue.text}`);
          });
          publicStationMatches.forEach((s) => {
            addOutput(`  [RÁDIO ${s.frequency} ${s.band}] ${s.name} — sintonize com "freq ${s.frequency}"`);
          });
        }
        break;
      }

      case 'pistas':
      case 'clues': {
        const showHidden = args.includes('-a') || args.includes('--all');
        const filterText = args
          .filter((a) => a !== '-a' && a !== '--all')
          .join(' ')
          .trim()
          .toLowerCase();
        const visibleClues = secretsConfig.indexedClues.filter((clue) => {
          if (clue.hidden && !showHidden) return false;
          if (!filterText) return true;
          return (
            clue.code.toLowerCase().includes(filterText) ||
            clue.keyword.toLowerCase().includes(filterText) ||
            clue.title.toLowerCase().includes(filterText) ||
            clue.text.toLowerCase().includes(filterText) ||
            clue.sourceLabel.toLowerCase().includes(filterText)
          );
        });
        if (visibleClues.length === 0) {
          addOutput(
            filterText
              ? `PISTAS: Nenhum registro para "${filterText}"${showHidden ? ' (incl. ocultos)' : ''}.`
              : 'PISTAS: Nenhum registro disponível no índice.'
          );
          if (!showHidden) {
            addOutput('DICA: Tente "pistas -a" para inspecionar anotações internas.');
          }
          break;
        }
        addOutput(`ARQUIVO DE PISTAS // ${visibleClues.length} REGISTRO(S)${showHidden ? ' (INCL. OCULTOS)' : ''}`, 'success');
        if (showHidden && visibleClues.some((c) => c.hidden)) {
          recordArgEvent('clue', 'Consultou pistas ocultas (pistas -a)');
        }
        visibleClues.forEach((clue) => {
          addOutput(`  [${clue.code}${clue.hidden ? ' • OCULTA' : ''}] ${clue.title} (${clue.sourceLabel})`);
          addOutput(`    "${clue.text}"`);
        });
        if (!showHidden && secretsConfig.indexedClues.some((c) => c.hidden)) {
          addOutput('  [INFO] Existem registros marcados como restritos. Use "pistas -a".');
        }
        break;
      }

      case 'decodificar':
      case 'morse':
      case 'cw': {
        const withSound = args.includes('-s') || args.includes('--som');
        const cleanedArgs = args.filter((a) => a !== '-s' && a !== '--som');
        const payload = cleanedArgs.join(' ').trim();
        if (!payload) {
          playError();
          addOutput('USO: decodificar [texto | código morse] [-s]', 'error');
          addOutput('  Ex.: decodificar .... . .-.. .-.. ---');
          addOutput('  Ex.: decodificar ESTACAO -s');
          break;
        }
        if (looksLikeMorse(payload)) {
          const decoded = decodeFromMorse(payload);
          addOutput(`DECODIFICADOR CW // MORSE -> TEXTO`, 'success');
          addOutput(`  ENTRADA: ${payload}`);
          addOutput(`  SAÍDA:   ${decoded}`);
          if (withSound && decoded) {
            playMorseMessage(decoded, 0.34);
          }
        } else {
          const encoded = encodeToMorse(payload);
          addOutput(`DECODIFICADOR CW // TEXTO -> MORSE`, 'success');
          addOutput(`  ENTRADA: ${payload.toUpperCase()}`);
          addOutput(`  SAÍDA:   ${encoded}`);
          if (withSound) {
            playMorseMessage(payload.toUpperCase(), 0.34);
          }
        }
        break;
      }

      case 'varrer':
      case 'scan':
      case 'rastrear': {
        playRadioTune(false);
        pulseHddActivity(680);
        recordArgEvent('scan', 'Executou varredura de espectro (varrer)');
        addOutput('VARREDURA DE ESPECTRO // RECEPTOR AUXILIAR AM/FM/OC', 'success');
        addOutput(`  [OK] 91.5 FM   — ${radioConfig.chapelName}`);
        addOutput(`  [OK] 98.4 FM   — ${radioConfig.musicName}`);
        addOutput(`  [OK] 101.9 AM  — ${radioConfig.newsName}`);
        addOutput(`  [OK] 103.7 MHz — ${radioConfig.stationName}`);
        radioConfig.customStations
          .filter((s) => s.showInDial)
          .forEach((s) => {
            addOutput(`  [OK] ${s.frequency} ${s.band.padEnd(3, ' ')} — ${s.name}`);
          });
        if (secretsConfig.scanNote) {
          addOutput(`  [OBS] ${secretsConfig.scanNote}`);
        }
        break;
      }

      case 'operador':
      case 'whoami': {
        const solvedCount = myArgProgress?.solvedCount || 0;
        const roleLabel = isAdmin ? 'ADMINISTRADOR // ESTAÇÃO ZERO' : 'OPERADOR // ACESSO LIMITADO';
        addOutput('================================================');
        addOutput('CRACHÁ DE OPERADOR // PSI-DOS v4.20', 'success');
        addOutput(`  NOME:     ${profile?.displayName || user?.displayName || 'Passageiro'}`);
        addOutput(`  ID:       PSI-${profile?.mainframeId || '00000'}`);
        addOutput(`  NÍVEL:    ${roleLabel}`);
        addOutput(`  MONITOR:  ${CRT_THEME_META[crtTheme].title}`);
        const pinnedNotesCount = scratchNotes.filter((n) => n.pinned).length;
        const ramCfg = ramMinigameConfigRef.current;
        const ramDiff = getRamPopupDifficulty(ramPopupAppearances + 1, ramCfg);
        addOutput(`  ENIGMAS:  ${solvedCount} decifrado(s)`);
        addOutput(`  NOTAS:    ${scratchNotes.length} anotação(ões) (${pinnedNotesCount}/${MAX_PINNED_NOTES} fixadas)`);
        addOutput(
          ramCfg.enabled
            ? `  RAM/POP:  ${ramPopupAppearances} alerta(s) • Próx. Nv.${ramDiff.tier} (${ramDiff.label})`
            : `  RAM/POP:  ${ramPopupAppearances} alerta(s) • Desativado pelo ADM`
        );
        addOutput('================================================');
        break;
      }

      case 'hora':
      case 'date': {
        const now = new Date();
        const displayDate = new Date(now);
        displayDate.setFullYear(1977);
        const dateStr = displayDate.toLocaleDateString('pt-BR', {
          weekday: 'long',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });
        const timeStr = now.toLocaleTimeString('pt-BR', { hour12: false });
        const themeInfo = CRT_THEME_META[crtTheme];
        addOutput('RELÓGIO DO SISTEMA // PSI-DOS');
        addOutput(`  Data:            ${dateStr}`);
        addOutput(`  Hora local:      ${timeStr}`);
        addOutput(`  Monitor:         ${themeInfo.title} (${themeInfo.mode})`);
        addOutput('  Próxima partida: 03:01 [SINAL PENDENTE]');
        break;
      }

      case 'historico':
      case 'history': {
        const sub = (args[0] || '').toLowerCase();
        if (sub === 'limpar' || sub === 'clear') {
          setCommandHistory([]);
          setCommandHistoryIndex(-1);
          addOutput('SISTEMA: Histórico de comandos da sessão limpo.', 'success');
          break;
        }
        if (commandHistory.length === 0) {
          addOutput('HISTÓRICO: Nenhum comando registrado nesta sessão.');
        } else {
          const ordered = [...commandHistory].reverse();
          addOutput(`HISTÓRICO DA SESSÃO (${ordered.length} comando(s)) — "historico limpar" para apagar:`);
          ordered.forEach((cmd, idx) => {
            addOutput(`  ${String(idx + 1).padStart(2, '0')}  ${cmd}`);
          });
        }
        break;
      }

      case 'notas':
      case 'nota':
      case 'notes':
      case 'bloco': {
        const sub = (args[0] || '').toLowerCase();
        if (!sub || sub === 'ls' || sub === 'listar') {
          const pinnedCount = scratchNotes.filter((n) => n.pinned).length;
          if (scratchNotes.length === 0) {
            addOutput('NOTAS.TXT: Nenhuma anotação registrada.');
            addOutput(`  Uso: notas add [texto]  |  notas pin [nº]  |  notas rm [nº]  |  notas limpar`);
          } else {
            addOutput(`NOTAS.TXT (${scratchNotes.length} linha(s) • ${pinnedCount}/${MAX_PINNED_NOTES} fixadas na NVRAM):`);
            scratchNotes.forEach((n, idx) => {
              addOutput(`  ${String(idx + 1).padStart(2, '0')}  ${n.pinned ? '[PIN] ' : ''}[${n.time}] ${n.text}`);
            });
          }
          break;
        }
        if (sub === 'pin' || sub === 'fixar' || sub === 'unpin' || sub === 'desafixar') {
          const targetIdx = Number(args[1]) - 1;
          const targetNote = scratchNotes[targetIdx];
          if (!Number.isInteger(targetIdx) || !targetNote) {
            playError();
            addOutput('ERRO: Informe o número válido da anotação (ex.: notas pin 1).', 'error');
            break;
          }
          const ok = togglePinScratchNote(targetNote.id);
          if (!ok) {
            addOutput(`ERRO: Limite de ${MAX_PINNED_NOTES} notas fixadas atingido.`, 'error');
          } else {
            addOutput(
              targetNote.pinned
                ? `NOTAS.TXT: Linha ${String(targetIdx + 1).padStart(2, '0')} desafixada.`
                : `NOTAS.TXT: Linha ${String(targetIdx + 1).padStart(2, '0')} fixada na NVRAM (salva após reinícios).`,
              'success'
            );
          }
          break;
        }
        if (sub === 'limpar' || sub === 'clear') {
          const pinnedCount = scratchNotes.filter((n) => n.pinned).length;
          clearScratchNotes();
          addOutput(
            pinnedCount > 0
              ? `NOTAS.TXT: Notas voláteis apagadas (${pinnedCount} fixada(s) preservada(s)).`
              : 'NOTAS.TXT: Todas as anotações da sessão foram apagadas.'
          );
          break;
        }
        if (sub === 'rm' || sub === 'apagar' || sub === 'del') {
          const targetIdx = Number(args[1]) - 1;
          if (!Number.isInteger(targetIdx) || !removeScratchNoteAt(targetIdx)) {
            playError();
            addOutput('ERRO: Informe o número válido da anotação (ex.: notas rm 1).', 'error');
          } else {
            addOutput(`NOTAS.TXT: Linha ${String(targetIdx + 1).padStart(2, '0')} removida.`);
          }
          break;
        }
        const noteText =
          sub === 'add' || sub === 'nova' || sub === 'novo'
            ? args.slice(1).join(' ')
            : args.join(' ');
        if (!noteText.trim()) {
          playError();
          addOutput('ERRO: Digite o texto da anotação (ex.: notas add 98.4 FM).', 'error');
          break;
        }
        addScratchNote(noteText);
        addOutput(`NOTAS.TXT: Linha adicionada ("${noteText.trim().slice(0, 60)}").`, 'success');
        break;
      }

      case 'freq':
      case 'radio': {
        const rawFreq = args.join('').trim();
        const lowerFreq = rawFreq.toLowerCase();
        if (!rawFreq) {
          radioTuneTokenRef.current += 1;
          stopActiveRadio();
          resetRadioState();
          playRadioTune(false);
          setRadioStripOpen(true);
          addOutput('RECEPTOR AUXILIAR AM/FM/OC // ESTAÇÃO ZERO');
          addOutput('  Antena:    CONECTADA (túnel sul)');
          addOutput('  Emissoras locais sintonizáveis:');
          addOutput(`    91.5 FM   — ${radioConfig.chapelName}`);
          addOutput(`    98.4 FM   — ${radioConfig.musicName}`);
          addOutput(`    101.9 AM  — ${radioConfig.newsName}`);
          addOutput(`    103.7 MHz — ${radioConfig.stationName}`);
          radioConfig.customStations
            .filter((s) => s.showInDial)
            .forEach((s) => {
              addOutput(`    ${s.frequency} ${s.band.padEnd(3, ' ')} — ${s.name}`);
            });
          addOutput('  Uso:       freq [valor]  |  freq parar');
          addOutput('  Dica:      Consulte "man freq" para notas do receptor.');
          break;
        }

        if (lowerFreq === 'parar' || lowerFreq === 'stop' || lowerFreq === 'off' || lowerFreq === 'desligar') {
          stopAllRadioAndCancelPending();
          addOutput('RECEPTOR: Transmissão silenciada. Aguardando nova sintonia.');
          break;
        }

        const key = normalizeFrequencyKey(rawFreq);
        const overloadKey = normalizeFrequencyKey(radioConfig.overloadFreq || '85.2');
        const overloadMatches =
          radioConfig.overloadEnabled &&
          Boolean(overloadKey) &&
          (key === overloadKey || key === `${overloadKey}0`);

        if (overloadMatches) {
          const displayOverload = radioConfig.overloadFreq.trim() || '85.2';
          if (radioOverloadRef.current) {
            addOutput(`SINTONIA ${displayOverload} MHz: Sobrecarga em andamento... aguarde.`);
            break;
          }
          const myToken = ++radioTuneTokenRef.current;
          stopActiveRadio();
          radioOverloadRef.current = true;
          setRadioStripOpen(true);
          setActiveRadioState({
            freqLabel: `${displayOverload} MHz`,
            numericFreq: Number(displayOverload) || 85.2,
            stationName: 'ORIGEM DESCONHECIDA — SOBRECARGA',
            playing: true,
            overload: true,
          });
          playRadioTune(true);
          recordArgEvent('radio', `Sintonizou sobrecarga ${displayOverload} MHz`);
          addOutput(`SINTONIZANDO: ${displayOverload} MHz [PORTADORA FM — ORIGEM DESCONHECIDA]`, 'success');
          addOutput('  [SINTONIA] Loop musical detectado em fita magnética...');
          addOutput('  [ALERTA] Ressonância de rádio acoplada ao relé principal!', 'error');

          if (radioOverloadCleanupRef.current) {
            radioOverloadCleanupRef.current();
          }

          const handleOverloadTrigger = () => {
            setTerminalGlitchPulse(true);
            const existingLog2 = files.find(isArgErrorLog02File)?.name || ARG_ERROR_LOG_02_NAME;
            addOutput(`ERRO CRÍTICO: Sobrecarga na estação! Gravando "${existingLog2}"...`, 'error');
            void ensureErrorLog02();
          };
          const handleOverloadComplete = () => {
            if (radioTuneTokenRef.current !== myToken) return;
            stopAllRadioAndCancelPending();
            void ensureErrorLog02().finally(() => {
              if (radioTuneTokenRef.current !== myToken + 1) return;
              const log2Name = files.find(isArgErrorLog02File)?.name || ARG_ERROR_LOG_02_NAME;
              // Wipe unsaved session state & volatile scratchpad so the auto-reboot feels authentic
              clearVolatileSessionStorage();
              clearOutputQueue();
              setHistory([]);
              setCommandHistory([]);
              setCommandHistoryIndex(-1);
              clearScratchNotes();
              setCurrentPath([]);
              setCurrentDirName('root');
              setView('terminal');
              setViewerFile(null);
              setLockedFile(null);
              sessionRestoredRef.current = false;
              pendingCrashNoticeRef.current = log2Name;
              bootSoundPlayedRef.current = true;
              setBootSequenceDone(false);
            });
          };

          const customOverloadRef = radioConfig.stationAudio?.overload;
          if (customOverloadRef) {
            void resolveAudioSourceUrl(customOverloadRef).then((url) => {
              if (radioTuneTokenRef.current !== myToken) return;
              if (url) {
                radioOverloadCleanupRef.current = playCustomOverloadAudio(
                  url,
                  handleOverloadTrigger,
                  handleOverloadComplete,
                  {
                    durationSec: radioConfig.overloadDurationSec,
                    playUntilEnd: radioConfig.overloadPlayUntilEnd,
                  }
                );
              } else {
                radioOverloadCleanupRef.current = playRadioOverloadLoop(
                  handleOverloadTrigger,
                  handleOverloadComplete
                );
              }
            });
          } else {
            radioOverloadCleanupRef.current = playRadioOverloadLoop(
              handleOverloadTrigger,
              handleOverloadComplete
            );
          }
          break;
        }

        if (key === '915' || key === '9150') {
          const myToken = ++radioTuneTokenRef.current;
          stopActiveRadio();
          playRadioTune(true);
          setActiveRadioState({
            freqLabel: '91.5 FM',
            numericFreq: 91.5,
            stationName: radioConfig.chapelName,
            playing: true,
          });
          addOutput(`SINTONIZANDO: 91.5 FM [${radioConfig.chapelName}]`, 'success');
          addOutput(`  [SINAL] ${radioConfig.chapelSubtitle}`);
          addOutput(`  "${radioConfig.chapelQuote}"`);
          addOutput('  [INFO] Use "freq parar" para silenciar o receptor.');

          const customChapel = radioConfig.stationAudio?.chapel;
          if (customChapel) {
            void resolveAudioSourceUrl(customChapel).then((url) => {
              if (radioTuneTokenRef.current !== myToken) return;
              if (url) {
                playCustomRadioAudio(url, {
                  onEnded: () => {
                    if (radioTuneTokenRef.current === myToken) resetRadioState();
                  },
                  onError: () => {
                    if (radioTuneTokenRef.current === myToken) playChapelRadio(() => resetRadioState());
                  },
                });
              } else {
                playChapelRadio(() => resetRadioState());
              }
            });
          } else {
            playChapelRadio(() => resetRadioState());
          }
          break;
        }

        if (key === '1019' || key === '10190') {
          const myToken = ++radioTuneTokenRef.current;
          stopActiveRadio();
          playRadioTune(true);
          const bulletins = radioConfig.newsBulletins;
          const bulletin = bulletins[newsIndexRef.current % bulletins.length];
          newsIndexRef.current += 1;
          setActiveRadioState({
            freqLabel: '101.9 AM',
            numericFreq: 101.9,
            stationName: radioConfig.newsName,
            playing: true,
          });
          addOutput(`SINTONIZANDO: 101.9 AM [${radioConfig.newsName}]`, 'success');
          addOutput(`  [${bulletin.time} — 1977] ${bulletin.headline}`);
          addOutput(`  "${bulletin.body}"`);
          addOutput('  [INFO] Sintonize 101.9 novamente para o próximo boletim.');

          const customNews = radioConfig.stationAudio?.news;
          if (customNews) {
            void resolveAudioSourceUrl(customNews).then((url) => {
              if (radioTuneTokenRef.current !== myToken) return;
              if (url) {
                playCustomRadioAudio(url, {
                  onEnded: () => {
                    if (radioTuneTokenRef.current === myToken) resetRadioState();
                  },
                  onError: () => {
                    if (radioTuneTokenRef.current === myToken) playNewsRadio(() => resetRadioState());
                  },
                });
              } else {
                playNewsRadio(() => resetRadioState());
              }
            });
          } else {
            playNewsRadio(() => resetRadioState());
          }
          break;
        }

        if (key === '984' || key === '9840') {
          const myToken = ++radioTuneTokenRef.current;
          stopActiveRadio();
          playRadioTune(true);
          const customTracks = radioConfigRef.current.musicAudioTracks || [];

          if (customTracks.length > 0) {
            const playMusicTrackAt = (
              rawIndex: number,
              isAutoAdvance: boolean,
              failedCount = 0
            ) => {
              if (radioTuneTokenRef.current !== myToken) return;
              const cfg = radioConfigRef.current;
              const latestTracks = cfg.musicAudioTracks || [];
              if (latestTracks.length === 0) {
                playSafeMusicRadio(() => resetRadioState());
                return;
              }
              const normalizedIdx = ((rawIndex % latestTracks.length) + latestTracks.length) % latestTracks.length;
              const chosen = latestTracks[normalizedIdx];
              musicTrackIndexRef.current = normalizedIdx + 1;

              setActiveRadioState({
                freqLabel: '98.4 FM',
                numericFreq: 98.4,
                stationName: cfg.musicName,
                playing: true,
              });

              if (isAutoAdvance) {
                addOutput(`[98.4 FM] Próxima faixa: ${chosen.title}`);
              } else {
                addOutput(`SINTONIZANDO: 98.4 FM [${cfg.musicName}]`, 'success');
                addOutput(`  [REPRODUZINDO] ${chosen.title}`);
                addOutput('  [SINAL] Transmissão estéreo estável. Nenhuma interferência detectada.');
                addOutput(
                  '  [INFO] As fitas avançam automaticamente. Use "freq parar" para silenciar.'
                );
              }

              void resolveAudioSourceUrl(chosen).then((url) => {
                if (radioTuneTokenRef.current !== myToken) return;
                if (url) {
                  playCustomRadioAudio(url, {
                    onEnded: () => {
                      if (radioTuneTokenRef.current !== myToken) return;
                      const currentTracks = radioConfigRef.current.musicAudioTracks || [];
                      if (currentTracks.length > 0) {
                        playMusicTrackAt((normalizedIdx + 1) % currentTracks.length, true, 0);
                      } else {
                        resetRadioState();
                      }
                    },
                    onError: () => {
                      if (radioTuneTokenRef.current !== myToken) return;
                      const currentTracks = radioConfigRef.current.musicAudioTracks || [];
                      if (currentTracks.length > 1 && failedCount + 1 < currentTracks.length) {
                        addOutput(
                          `[98.4 FM] Falha em "${chosen.title}". Pulando para a próxima faixa...`,
                          'error'
                        );
                        playMusicTrackAt(
                          (normalizedIdx + 1) % currentTracks.length,
                          true,
                          failedCount + 1
                        );
                      } else {
                        playSafeMusicRadio(() => resetRadioState());
                      }
                    },
                  });
                } else if (latestTracks.length > 1 && failedCount + 1 < latestTracks.length) {
                  playMusicTrackAt((normalizedIdx + 1) % latestTracks.length, true, failedCount + 1);
                } else {
                  playSafeMusicRadio(() => resetRadioState());
                }
              });
            };

            playMusicTrackAt(musicTrackIndexRef.current % customTracks.length, false, 0);
          } else {
            const fallbackTitle =
              radioConfig.musicTracks[musicTrackIndexRef.current % radioConfig.musicTracks.length];
            musicTrackIndexRef.current += 1;
            setActiveRadioState({
              freqLabel: '98.4 FM',
              numericFreq: 98.4,
              stationName: radioConfig.musicName,
              playing: true,
            });
            addOutput(`SINTONIZANDO: 98.4 FM [${radioConfig.musicName}]`, 'success');
            addOutput(`  [REPRODUZINDO] ${fallbackTitle}`);
            addOutput('  [SINAL] Transmissão estéreo estável. Nenhuma interferência detectada.');
            addOutput('  [INFO] Use "freq parar" para silenciar ou sintonize novamente para trocar a fita.');
            playSafeMusicRadio(() => resetRadioState());
          }
          break;
        }

        if (key === '1037' || key === '10370') {
          const myToken = ++radioTuneTokenRef.current;
          stopActiveRadio();
          playRadioTune(true);
          setActiveRadioState({
            freqLabel: '103.7 MHz',
            numericFreq: 103.7,
            stationName: radioConfig.stationName,
            playing: true,
          });
          addOutput(`SINTONIZANDO: 103.7 MHz [${radioConfig.stationName}]`, 'success');
          radioConfig.stationLines.forEach((line) => addOutput(`  ${line}`));

          const customStation = radioConfig.stationAudio?.station;
          if (customStation) {
            void resolveAudioSourceUrl(customStation).then((url) => {
              if (radioTuneTokenRef.current !== myToken) return;
              if (url) {
                playCustomRadioAudio(url, {
                  onEnded: () => {
                    if (radioTuneTokenRef.current === myToken) resetRadioState();
                  },
                  onError: () => {
                    if (radioTuneTokenRef.current === myToken) playStationBeaconRadio(() => resetRadioState());
                  },
                });
              } else {
                playStationBeaconRadio(() => resetRadioState());
              }
            });
          } else {
            playStationBeaconRadio(() => resetRadioState());
          }
          break;
        }

        const matchedCustomStation = radioConfig.customStations.find((s) => {
          const ck = normalizeFrequencyKey(s.frequency);
          return Boolean(ck) && (key === ck || key === `${ck}0`);
        });

        if (matchedCustomStation) {
          const myToken = ++radioTuneTokenRef.current;
          stopActiveRadio();
          setLiveBroadcastAudioActive(false);
          playRadioTune(true);
          recordArgEvent(
            'radio',
            `Sintonizou ${matchedCustomStation.frequency} ${matchedCustomStation.band} (${matchedCustomStation.name})${matchedCustomStation.showInDial ? '' : ' [OCULTA]'}`
          );
          const numericVal = Number(matchedCustomStation.frequency.replace(',', '.').replace(/[^0-9.]/g, ''));
          setActiveRadioState({
            freqLabel: `${matchedCustomStation.frequency} ${matchedCustomStation.band}`,
            numericFreq: Number.isFinite(numericVal) && numericVal > 0 ? numericVal : null,
            stationName: matchedCustomStation.name,
            playing: true,
          });
          const headerType: CommandOutput['type'] =
            matchedCustomStation.tone === 'error' ? 'error' : 'success';
          const lineType: CommandOutput['type'] =
            matchedCustomStation.tone === 'error' ? 'error' : 'output';
          addOutput(
            `SINTONIZANDO: ${matchedCustomStation.frequency} ${matchedCustomStation.band} [${matchedCustomStation.name}]`,
            headerType
          );
          matchedCustomStation.lines.forEach((line) => addOutput(`  ${line}`, lineType));
          if (matchedCustomStation.audio) {
            void resolveAudioSourceUrl(matchedCustomStation.audio).then((url) => {
              if (radioTuneTokenRef.current !== myToken) return;
              if (url) {
                playCustomRadioAudio(url, {
                  loop: Boolean(matchedCustomStation.loopAudio),
                  onEnded: () => {
                    if (radioTuneTokenRef.current === myToken) resetRadioState();
                  },
                  onError: () => {
                    if (radioTuneTokenRef.current !== myToken) return;
                    if (matchedCustomStation.morseText) {
                      playMorseMessage(matchedCustomStation.morseText, 0.34, () => resetRadioState());
                    } else {
                      resetRadioState();
                    }
                  },
                });
              } else if (matchedCustomStation.morseText) {
                playMorseMessage(matchedCustomStation.morseText, 0.34, () => resetRadioState());
              }
            });
            if (matchedCustomStation.morseText) {
              addOutput(`  MORSE (CW): ${encodeToMorse(matchedCustomStation.morseText)}`, 'output');
            }
          } else if (matchedCustomStation.morseText) {
            addOutput(`  MORSE (CW): ${encodeToMorse(matchedCustomStation.morseText)}`, 'output');
            playMorseMessage(matchedCustomStation.morseText, 0.34, () => resetRadioState());
          } else {
            addOutput('  [INFO] Use "freq parar" para silenciar o receptor.');
          }
          break;
        }

        const isSecretKey = (k: string): k is SecretBroadcastKey =>
          k === '0301' || k === '4719' || k === '3301' || k === '1977';

        const secretCfg = isSecretKey(key) ? radioConfig.secretBroadcasts[key] : null;
        const broadcast = secretCfg || RADIO_BROADCASTS[key];
        if (!broadcast) {
          stopActiveRadio();
          playRadioTune(false);
          const numericGuess = Number(rawFreq.replace(',', '.').replace(/[^0-9.]/g, ''));
          setActiveRadioState({
            freqLabel: `${rawFreq}`,
            numericFreq: Number.isFinite(numericGuess) && numericGuess > 0 ? numericGuess : null,
            stationName: 'Apenas estática atmosférica',
            playing: true,
            staticOnly: true,
          });
          addOutput(`SINTONIZANDO: ${rawFreq}...`);
          addOutput('  [CHIADO] Apenas estática atmosférica nesta frequência.');
          break;
        }

        stopActiveRadio();
        playRadioTune(true);
        recordArgEvent('radio', `Interceptou portadora CW: ${broadcast.label}`);
        setActiveRadioState({
          freqLabel: broadcast.label.split(' ')[0] || rawFreq,
          numericFreq: null,
          stationName: broadcast.label,
          playing: true,
        });
        addOutput(`SINTONIZANDO: ${broadcast.label}`, broadcast.tone === 'error' ? 'error' : 'success');
        broadcast.lines.forEach((line) => addOutput(`  ${line}`, broadcast.tone === 'error' ? 'error' : 'output'));
        if (broadcast.morseText) {
          addOutput(`  MORSE (CW): ${encodeToMorse(broadcast.morseText)}`, 'output');
          playMorseMessage(broadcast.morseText, 0.34, () => resetRadioState());
        } else {
          window.setTimeout(() => resetRadioState(), 4000);
        }
        break;
      }

      case 'driver':
      case 'disquete':
      case 'disquetes':
      case 'disco': {
        const sub = (args[0] || '').toLowerCase();
        if (!sub || sub === 'listar' || sub === 'status') {
          addOutput('UNIDADES DE DISQUETE (DRIVERS):');
          if (floppyConfig.disks.length === 0) {
            addOutput('  Nenhuma baia configurada no momento.');
          } else {
            floppyConfig.disks.forEach((d) => {
              const mounted = unlockedDiskIds.includes(d.id);
              addOutput(
                `  [${mounted ? 'MONTADO' : ' VAZIA '}] ${d.driveLabel.padEnd(4, ' ')} ${mounted ? d.label : 'Aguardando código de driver'}${mounted ? ` (${d.files.length} arq.)` : ''}`
              );
            });
          }
          addOutput('  [USO] driver inserir [código]  ou abra a aba ARQUIVOS no topo.');
          break;
        }
        const codeArg =
          sub === 'inserir' || sub === 'montar' || sub === 'mount'
            ? args.slice(1).join(' ').trim()
            : args.join(' ').trim();
        if (!codeArg) {
          addOutput('ERRO: Informe o código do driver. Ex.: driver inserir [código]', 'error');
          break;
        }
        const res = mountFloppyByCode(codeArg);
        if (res.ok) {
          if (res.alreadyMounted && !res.reinserted) {
            playClick();
            addOutput(res.message);
          } else {
            playFloppyInsert();
            addOutput(res.message, 'success');
            if (res.disk) {
              addOutput(
                `  [DISCO] ${res.disk.files.length} arquivo(s) disponível(is) na aba ARQUIVOS > BAIA ${res.disk.driveLabel}.`
              );
            }
          }
        } else {
          playError();
          addOutput(res.message, 'error');
        }
        break;
      }

      case 'man':
      case 'manual': {
        const topic = (args[0] || '').toLowerCase();
        const aliasMap: Record<string, string> = {
          arvore: 'tree',
          grep: 'buscar',
          ler: 'cat',
          open: 'abrir',
          radio: 'freq',
          date: 'hora',
          history: 'historico',
          nota: 'notas',
          notes: 'notas',
          bloco: 'notas',
          clues: 'pistas',
          morse: 'decodificar',
          cw: 'decodificar',
          scan: 'varrer',
          rastrear: 'varrer',
          whoami: 'operador',
          disquete: 'driver',
          disquetes: 'driver',
          disco: 'driver',
          floppy: 'driver',
          progresso: 'enigmas',
          hint: 'dica',
          solve: 'resolver',
          ticket: 'bilhete',
          clear: 'limpar',
          reboot: 'reiniciar',
          manual: 'man',
        };
        const resolved = aliasMap[topic] || topic;
        if (!resolved) {
          addOutput('MANUAL DE OPERAÇÃO PSI-DOS (ED. 1977)');
          addOutput('  Uso: man [comando]');
          addOutput(`  Verbetes: ${Object.keys(MANUAL_PAGES).sort().join(', ')}`);
          break;
        }
        const entry = MANUAL_PAGES[resolved];
        if (!entry) {
          playError();
          addOutput(`ERRO: Não há página de manual para "${topic}". Digite "man" para listar.`, 'error');
          break;
        }
        addOutput('------------------------------------------------');
        addOutput(entry.title, 'success');
        addOutput(`SINOPSE:   ${entry.synopsis}`);
        addOutput(`DESCRIÇÃO: ${entry.description}`);
        if (entry.options && entry.options.length > 0) {
          addOutput('OPÇÕES:');
          entry.options.forEach((opt) => addOutput(`  ${opt}`));
        }
        if (entry.seeAlso) {
          addOutput(`VER TAMBÉM: ${entry.seeAlso}`);
        }
        const techNote = resolved === 'freq' ? radioConfig.overloadHint : entry.technicianNote;
        if (techNote) {
          addOutput(`>> ${techNote}`);
        }
        addOutput('------------------------------------------------');
        break;
      }

      case 'dossie':
      case 'transmissoes':
      case 'capitulos': {
        addOutput('================================================');
        addOutput('DOSSIÊ DE TRANSMISSÕES // ARQUIVO PSI-DOS', 'success');
        addOutput('------------------------------------------------');
        BUILTIN_DOSSIER_ENTRIES.forEach((entry) => {
          addOutput(`[${entry.code}] ${entry.title}`, 'success');
          addOutput(`  ${entry.text}`);
        });
        if (interceptedTransmissions.length === 0) {
          addOutput('------------------------------------------------');
          addOutput('  (Nenhuma transmissão ao vivo interceptada nesta sessão.)');
        } else {
          addOutput('------------------------------------------------');
          addOutput(`INTERCEPTAÇÕES AO VIVO (${interceptedTransmissions.length}):`, 'success');
          interceptedTransmissions.slice(0, 8).forEach((t) => {
            const hhmm = new Date(t.receivedAtMs).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            });
            addOutput(`[${hhmm}] ${t.chapterCode} — ${t.title}`, t.severity === 'critical' ? 'error' : 'output');
            if (t.clueHint) {
              addOutput(`  PISTA: ${t.clueHint}`, 'success');
            }
          });
        }
        addOutput('================================================');
        break;
      }

      case 'ramtest':
      case 'popup': {
        if (!isAdmin) {
          playError();
          addOutput('ERRO: Comando restrito ao administrador.', 'error');
          break;
        }
        const sampleEnigma = viewerFile?.isEnigma
          ? { id: viewerFile.id, name: viewerFile.name }
          : files.find((f) => f.isEnigma) || null;
        startRamPopupMinigame(
          sampleEnigma ? { id: sampleEnigma.id, name: sampleEnigma.name } : null,
          true
        );
        break;
      }

      case 'reiniciar':
      case 'reboot':
        setRamMinigameActive(false);
        setRamMinigameTargetEnigma(null);
        ramMinigameActiveRef.current = false;
        stopAllRadioAndCancelPending();
        addOutput('SISTEMA: Reiniciando PSI-DOS...');
        bootSoundPlayedRef.current = true;
        sessionRestoredRef.current = false;
        try {
          sessionStorage.setItem('psi_session_boot_done', 'false');
        } catch {
          // ignore storage errors
        }
        setBootSequenceDone(false);
        break;

      default: {
        const token = normalizeCommandToken(action);
        const customMatch = secretsConfig.customCommands.find(
          (c) => c.command === token || c.aliases.includes(token)
        );
        if (customMatch) {
          recordArgEvent('secret', `Executou comando "${customMatch.command}"`);
          const msgType: CommandOutput['type'] =
            customMatch.tone === 'error'
              ? 'error'
              : customMatch.tone === 'success'
              ? 'success'
              : 'output';
          if (customMatch.triggerGlitch) {
            triggerTerminalGlitch(560, 0.72);
          } else {
            playSuccess();
          }
          customMatch.lines.forEach((line) => addOutput(line, msgType));
          if (customMatch.audio) {
            const myToken = ++radioTuneTokenRef.current;
            void resolveAudioSourceUrl(customMatch.audio).then((url) => {
              if (radioTuneTokenRef.current !== myToken) return;
              if (url) {
                playCustomRadioAudio(url, {
                  onError: () => {
                    if (radioTuneTokenRef.current === myToken && customMatch.morseText) {
                      playMorseMessage(customMatch.morseText, 0.34);
                    }
                  },
                });
              } else if (customMatch.morseText) {
                playMorseMessage(customMatch.morseText, 0.34);
              }
            });
            if (customMatch.morseText) {
              addOutput(`  MORSE (CW): ${encodeToMorse(customMatch.morseText)}`, 'output');
            }
          } else if (customMatch.morseText) {
            addOutput(`  MORSE (CW): ${encodeToMorse(customMatch.morseText)}`, 'output');
            playMorseMessage(customMatch.morseText, 0.34);
          }
          break;
        }
        playError();
        addOutput(`ERRO: Comando desconhecido "${action}". Digite "ajuda" para ver os comandos.`, 'error');
      }
    }
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockedFile) return;

    if (passwordInput === lockedFile.password) {
      const target = lockedFile;
      markFileUnlocked(target.id);
      playSuccess();
      addOutput(`SISTEMA: Senha correta. Acesso liberado para "${target.name}".`, 'success');
      if (target.type === 'folder') {
        setCurrentPath(prev => [...prev, target.id]);
        setCurrentDirName(target.name);
      } else {
        openFileInViewer(target, true);
      }
      setLockedFile(null);
      setPasswordInput('');
    } else {
      playError();
      addOutput(`ERRO: Senha incorreta para "${lockedFile.name}". Tente novamente.`, 'error');
      setPasswordInput('');
    }
  };

  const handleProfilePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Lower limit to 500KB to ensure base64 fits in 1MB Firestore doc limit
    if (file.size > 500 * 1024) {
      playError();
      addOutput('ERRO: Arquivo muito grande (limite máximo: 500KB).', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setNewPhotoURL(base64);
      playSuccess();
      addOutput('SISTEMA: Foto de perfil carregada.', 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!isAdmin) {
      playError();
      addOutput('ERRO: Permissão negada. Apenas administradores.', 'error');
      e.target.value = '';
      return;
    }

    try {
      const { content, isImage, compressed } = await processUploadFile(file);

      if (isImage) {
        setTerminalUploadBuffer(content.replace('[IMAGE_DATA]', ''));
        addOutput(content);
        addOutput(
          compressed
            ? 'SISTEMA: Imagem otimizada e preparada para o próximo comando.'
            : 'SISTEMA: Imagem preparada para o próximo comando.',
          'success'
        );
      }

      await addDoc(collection(db, 'files'), {
        name: file.name.trim().slice(0, 95),
        type: 'file',
        content,
        parentId: getCurrentFolderId(),
        ownerId: user.uid,
        createdAt: serverTimestamp()
      });
      playSuccess();
      addOutput(`SISTEMA: Arquivo "${file.name}" enviado com sucesso.`, 'success');
    } catch (error: any) {
      playError();
      if (error?.message && !error?.code) {
        addOutput(`ERRO: ${error.message}`, 'error');
      } else {
        handleFirestoreError(error, OperationType.WRITE, 'files');
      }
    } finally {
      e.target.value = '';
    }
  };

  if (!hasUnlockedFacade) {
    return <GoldenTicketFacade onUnlockFacade={handleUnlockFacade} />;
  }

  if (!bootSequenceDone || isEnteringMainframe) {
    return (
      <RetroBootSequence
        crtTheme={crtTheme}
        isWaitingForAuth={isBooting}
        onComplete={() => {
          try {
            sessionStorage.setItem('psi_session_boot_done', 'true');
          } catch {
            // ignore storage errors
          }
          setBootSequenceDone(true);
          setIsEnteringMainframe(false);
          if (pendingRamCrashNoticeRef.current) {
            const info = pendingRamCrashNoticeRef.current;
            pendingRamCrashNoticeRef.current = null;
            addOutput(
              'ALERTA CRÍTICO: Estouro de RAM (640K). Console reiniciado automaticamente.',
              'error'
            );
            if (info.enigmaName) {
              addOutput(
                `AVISO: O progresso do enigma "${info.enigmaName}" foi perdido — refaça-o.`,
                'error'
              );
            }
            if (info.pinnedKept > 0) {
              addOutput(
                `SISTEMA: ${info.pinnedKept} nota(s) fixada(s) em NOTAS.TXT foram preservadas na NVRAM.`,
                'success'
              );
            }
          }
          if (pendingCrashNoticeRef.current) {
            const log2Name = pendingCrashNoticeRef.current;
            pendingCrashNoticeRef.current = null;
            addOutput('AVISO: Reinício não programado detectado. Mensagens da sessão anterior não foram salvas.', 'error');
            addOutput(`SISTEMA: Novo registro disponível na raiz: "${log2Name}".`, 'success');
          }
        }}
      />
    );
  }

  return (
    <div
      onPointerDown={() => unlockAudioEngine()}
      className={`h-[100dvh] w-full bg-[#060807] p-1 sm:p-3 md:p-5 flex items-center justify-center overflow-hidden font-mono ${terminalGlitchPulse ? 'psi-glitch-active' : ''}`}
    >
      {/* Physical 1977 CRT Monitor Outer Housing */}
      <div
        className={`w-full h-full max-w-[1440px] border-2 md:border-[12px] rounded-md md:rounded-[28px] flex flex-col overflow-hidden relative ${
          crtTheme === 'amber'
            ? 'crt-monitor-housing-amber border-[#2c241b]'
            : 'crt-monitor-housing border-zinc-800/95'
        }`}
      >
        {/* Recessed CRT Glass Screen */}
        <div
          data-crt-theme={crtTheme}
          className={`flex-1 min-h-0 text-green-500 font-mono p-2 sm:p-5 md:p-7 selection:bg-green-500 selection:text-black overflow-hidden flex flex-col relative rounded-sm md:rounded-[20px] md:m-2 ${
            crtTheme === 'amber' ? 'crt-monitor-frame-amber crt-amber-glow' : 'crt-monitor-frame crt-phosphor-glow'
          }`}
        >
          {/* Authentic CRT Raster Scanlines, Aperture Grille, Micro-Grain & Curved Glass Reflections */}
          <div className="absolute inset-0 pointer-events-none z-40 opacity-[0.38] crt-overlay rounded-sm md:rounded-[20px]" />
          <div
            className={`absolute inset-0 pointer-events-none z-40 rounded-sm md:rounded-[20px] ${
              crtTheme === 'amber' ? 'crt-glass-reflection-amber' : 'crt-glass-reflection'
            }`}
          />
          <div
            className={`absolute inset-0 pointer-events-none z-40 rounded-sm md:rounded-[20px] ${
              crtTheme === 'amber' ? 'crt-edge-vignette-amber' : 'crt-edge-vignette'
            }`}
          />
          <div className="absolute inset-0 pointer-events-none z-30 opacity-[0.012] animate-flicker bg-green-200 rounded-sm md:rounded-[20px]" />
          <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden rounded-sm md:rounded-[20px]">
            <div className="absolute inset-0 crt-noise-texture opacity-[0.032]" />
            <div className="absolute top-0 left-0 w-full h-[14%] bg-white/[0.018] blur-2xl animate-static-wave" />
            <div className="absolute top-0 left-0 w-full h-[2px] bg-white/[0.045] animate-static-line" />
            <div className="absolute top-0 left-0 w-full h-[3px] bg-green-400/[0.055] animate-scanline" />
          </div>

      {/* Hidden File Input for Admin Uploads */}
      <input 
        type="file" 
        ref={fileInputRef} 
        className="hidden" 
        onChange={handleFileUpload}
        accept="image/*,text/*,.txt,.md,.json,.csv,.log,.enigma,.xml,.ini,.cfg,.yml,.yaml"
      />
      
      <input 
        type="file" 
        ref={profilePhotoInputRef} 
        className="hidden" 
        onChange={handleProfilePhotoUpload}
        accept="image/*"
      />
      
      {/* Etched PSI Phosphor Watermark — anchored inside CRT glass so it never clips or clashes with overlay */}
      <div
        aria-hidden="true"
        className="absolute bottom-5 right-5 sm:bottom-9 sm:right-9 pointer-events-none select-none z-[1] flex flex-col items-end opacity-[0.065]"
      >
        <div className="border border-green-500/40 p-2.5 sm:p-4 flex flex-col items-center gap-1.5 sm:gap-2">
          <PsiTridentIcon className="w-16 h-16 sm:w-28 sm:h-28 text-green-400" />
          <div
            className="text-3xl sm:text-6xl font-black leading-none tracking-[0.28em] text-green-400 pl-[0.28em]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            PSI
          </div>
          <div className="text-[7px] sm:text-[9px] font-mono tracking-[0.34em] uppercase text-green-400/80 border-t border-green-500/35 pt-1 w-full text-center">
            EST. 1977 // MK-IV
          </div>
        </div>
      </div>
      
      {/* Header */}
      <header className="border-b border-green-900/50 sm:border-b-2 sm:border-green-900 pb-2 sm:pb-4 mb-2 sm:mb-4 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-2 sm:gap-4 shrink-0 relative z-20">
        <div className="flex items-center gap-2 sm:gap-4 w-full lg:w-auto">
          <div className="bg-green-900 text-black px-2 py-0.5 sm:px-3 sm:py-1 font-black text-lg sm:text-2xl tracking-tighter shadow-[0_0_15px_rgba(34,197,94,0.3)] border-b-2 sm:border-b-4 border-green-700 active:translate-y-0.5 active:border-b-0 transition-all flex items-center gap-1.5">
            <PsiTridentIcon className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            <span>PSI</span>
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-sm sm:text-2xl font-bold tracking-[0.15em] sm:tracking-[0.25em] uppercase truncate text-green-400 drop-shadow-[0_0_8px_rgba(34,197,94,0.3)]">Terminal_PSI</h1>
            <div className="flex items-center gap-2 overflow-hidden">
              <span className="text-[7px] sm:text-[10px] opacity-40 font-bold truncate uppercase tracking-widest">PSI</span>
              <span className="hidden sm:inline text-[8px] opacity-20">|</span>
              <span className="hidden sm:inline text-[8px] opacity-40 font-mono text-cyan-500 animate-pulse">CONEXÃO_ESTÁVEL_0x84</span>
            </div>
          </div>
        </div>

        {user && (
          <nav className="flex flex-row overflow-x-auto lg:flex-wrap gap-1 sm:gap-3 pb-1 lg:pb-0 scrollbar-hide w-full lg:w-auto no-scrollbar mask-fade-right lg:mask-none">
            {[
              { id: 'terminal' as const, icon: TerminalIcon, label: 'TERMINAL' },
              { id: 'files' as const, icon: HardDrive, label: 'ARQUIVOS' },
              { id: 'profile' as const, icon: UserIcon, label: 'PERFIL' },
            ].map((item) => (
              <button 
                key={item.id}
                onClick={() => {
                  playClick();
                  setView(item.id);
                }} 
                className={`flex items-center gap-1 sm:gap-2 px-1.5 py-1 sm:px-3 sm:py-2 text-[8px] sm:text-xs border transition-all shrink-0 font-bold relative group cursor-pointer ${view === item.id ? 'bg-green-900 text-black border-green-400 shadow-[0_0_10px_rgba(34,197,94,0.2)]' : 'border-green-900/50 hover:border-green-500 hover:bg-green-950/30 text-green-700 hover:text-green-400'}`}
              >
                <item.icon className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 ${view === item.id ? 'text-black' : 'text-green-500/50 group-hover:text-green-400'}`} />
                <span className="tracking-widest">{item.label}</span>
                {item.id === 'files' && hasUnreadDiskFiles && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                    aria-label="Novo arquivo de disquete não lido"
                  />
                )}
                {view === item.id && <motion.div layoutId="nav-active" className="absolute -bottom-1 left-0 w-full h-0.5 bg-green-400 shadow-[0_0_8px_rgba(34,197,94,0.8)]" />}
              </button>
            ))}

            {isAdmin && (
              <button 
                onClick={() => {
                  playClick();
                  setView('admin');
                }} 
                className={`flex items-center gap-1 sm:gap-2 px-2 py-1 sm:px-3 sm:py-2 text-[8px] sm:text-xs border transition-all shrink-0 font-bold cursor-pointer ${view === 'admin' ? 'bg-amber-500 text-black border-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.3)]' : 'border-amber-900/60 hover:border-amber-500 hover:bg-amber-950/30 text-amber-500 hover:text-amber-300'}`}
              >
                <ShieldAlert className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" /> <span className="tracking-widest">ADM</span>
              </button>
            )}
          </nav>
        )}

        <div className="flex flex-col items-end gap-1 w-full lg:w-auto">
          <div className="flex items-center gap-2 sm:gap-3 text-sm w-full lg:w-auto justify-between lg:justify-end">
            {/* CRT Phosphor Color Selector */}
            <div
              className="flex items-center border border-green-900/60 bg-black/50 shrink-0"
              role="group"
              aria-label="Cor do monitor CRT"
            >
              {(['green', 'amber', 'white'] as CrtTheme[]).map((themeKey) => {
                const meta = CRT_THEME_META[themeKey];
                const active = crtTheme === themeKey;
                return (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => {
                      playClick();
                      setCrtTheme(themeKey);
                    }}
                    title={meta.title}
                    aria-label={meta.title}
                    aria-pressed={active}
                    className={`px-1.5 sm:px-2 py-1 text-[8px] sm:text-[9px] font-bold tracking-wider flex items-center gap-1 transition-colors cursor-pointer ${
                      active
                        ? 'bg-green-900 text-black'
                        : 'text-green-600 hover:text-green-300 hover:bg-green-950/40'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dot} ${active ? 'ring-1 ring-black/60' : 'opacity-70'}`} />
                    <span className="hidden sm:inline">{meta.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Ativar rádio e efeitos' : 'Silenciar rádio e efeitos'}
              title={
                isMuted
                  ? 'Ativar rádio e efeitos sonoros'
                  : 'Silenciar rádio e efeitos sonoros (som ambiente permanece ativo)'
              }
              className="flex items-center justify-center p-1.5 sm:px-2.5 sm:py-1.5 border border-green-900/60 text-green-500 hover:border-green-400 hover:bg-green-950/30 transition-colors shrink-0 cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5 opacity-60" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            {user ? (
              <>
                <div className="flex items-center gap-2 sm:gap-3 bg-black/40 px-2 py-1 sm:px-3 sm:py-1.5 border border-green-900/30 rounded-sm group cursor-pointer hover:border-green-500 transition-colors" onClick={() => setView('profile')}>
                  <div className="w-5 h-5 sm:w-6 sm:h-6 bg-green-950 border border-green-900 overflow-hidden shrink-0 group-hover:border-green-500 transition-colors">
                    {profile?.photoURL ? (
                      <img src={profile.photoURL} alt={profile?.displayName || user.displayName || ''} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <UserIcon className="w-3 h-3 sm:w-4 sm:h-4 m-1 text-green-500 opacity-50" />
                    )}
                  </div>
                  <div className="flex flex-col">
                    <span className={`text-[9px] sm:text-[10px] font-black tracking-tight leading-none ${profile?.role === 'admin' ? 'text-amber-500' : 'text-green-400'}`}>
                      {(profile?.displayName || user.displayName || 'Passageiro').toUpperCase()}
                    </span>
                    <span className="text-[7px] sm:text-[8px] opacity-40 font-bold tracking-widest uppercase">
                      {profile?.role === 'admin' ? 'admin' : 'usuário'}
                    </span>
                  </div>
                </div>
                <button 
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 sm:gap-2 hover:bg-red-900/20 px-2 py-1 sm:px-3 sm:py-1.5 border border-red-900/50 text-red-900 hover:text-red-500 transition-all text-[9px] sm:text-[10px] font-black tracking-widest uppercase cursor-pointer"
                >
                  <LogOut className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> <span className="hidden sm:inline">SAIR</span>
                </button>
              </>
            ) : (
              <button 
                onClick={handleLogin}
                className="w-full lg:w-auto flex items-center justify-center gap-2 bg-green-900 text-black px-4 py-1.5 sm:px-6 sm:py-2 border-b-2 sm:border-b-4 border-green-700 active:translate-y-0.5 active:border-b-0 transition-all text-[9px] sm:text-[10px] font-black tracking-[0.2em] uppercase animate-pulse cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> CONECTAR
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative z-10">
        {!user ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center space-y-4 border border-green-900 p-8 bg-green-950/10 max-w-md w-full">
              <PsiTridentIcon className="w-16 h-16 mx-auto text-green-500 animate-pulse" />
              <div className="space-y-2">
                <h2 className="text-xl font-bold tracking-[0.3em] uppercase">Acesso_Restrito</h2>
                <p className="text-[10px] opacity-60 tracking-widest uppercase">Identificação necessária para acessar o terminal da PSI</p>
              </div>
              <div className="h-px bg-green-900 w-full" />
              <button 
                onClick={handleLogin}
                className="w-full bg-green-900 text-black py-2 font-bold text-xs hover:bg-green-800 transition-all uppercase tracking-widest cursor-pointer"
              >
                Conectar ao Terminal
              </button>
            </div>
          </div>
        ) : (
          <>
            {liveBroadcast && liveBroadcast.active && (
              <div
                role="alert"
                data-testid="live-broadcast-banner"
                className={`mb-2 shrink-0 border px-3 py-2 flex items-start justify-between gap-3 relative overflow-hidden ${
                  liveBroadcast.severity === 'critical'
                    ? 'border-red-500/85 bg-red-950/35 text-red-100 shadow-[0_0_18px_rgba(239,68,68,0.28)]'
                    : liveBroadcast.severity === 'warning'
                    ? 'border-amber-500/85 bg-amber-950/30 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.22)]'
                    : 'border-green-400/85 bg-green-950/35 text-green-100 shadow-[0_0_16px_rgba(74,222,128,0.2)]'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2 text-[9px] sm:text-[10px] font-bold tracking-[0.2em] uppercase">
                    <Radio className="w-3.5 h-3.5 animate-pulse shrink-0" />
                    <span className="truncate">{liveBroadcast.title}</span>
                  </div>
                  {liveBroadcast.message && (
                    <p className="text-[10px] sm:text-xs leading-snug opacity-90 whitespace-pre-wrap break-words">
                      {liveBroadcast.message}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {liveBroadcastAudioActive && (
                    <button
                      type="button"
                      onClick={() => {
                        stopActiveRadio();
                        setLiveBroadcastAudioActive(false);
                      }}
                      className="px-2 py-1 border border-current/60 hover:bg-white/10 text-[8px] font-bold uppercase tracking-wider cursor-pointer"
                    >
                      Parar Áudio
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLiveBroadcast(null)}
                    aria-label="Fechar aviso ao vivo"
                    className="p-1 border border-current/40 hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}
            {view === 'terminal' && (
              <div className={`flex-1 min-h-0 flex flex-col overflow-hidden ${isTerminalFullscreen ? 'fixed inset-0 z-[60] bg-black p-4' : 'relative'}`}>
                {isTerminalFullscreen && (
                  <div className="absolute top-4 right-4 z-40 flex gap-2">
                    <button 
                      type="button"
                      onClick={() => setIsTerminalFullscreen(false)}
                      className="bg-green-900 text-black px-3 py-1 text-[10px] font-black uppercase tracking-widest hover:bg-green-500 transition-colors flex items-center gap-2"
                    >
                      <X className="w-3 h-3" /> SAIR DA TELA CHEIA
                    </button>
                  </div>
                )}
                <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden border border-green-900/60 bg-black/55">
                  {/* Retro DOS Status Strip */}
                  <div className="shrink-0 bg-green-950/50 border-b border-green-900/70 px-2.5 sm:px-4 py-1 flex items-center justify-between gap-2 text-[8px] sm:text-[10px] font-mono text-green-400/90 uppercase tracking-widest select-none">
                    <div className="flex items-center gap-2 min-w-0 truncate">
                      <span className="font-bold text-green-300">PSI-DOS v4.20</span>
                      <span className="opacity-35">|</span>
                      <span className="truncate">C:{getPathString().replace(/\//g, '\\')}</span>
                    </div>
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 text-green-500/80">
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setRadioStripOpen((prev) => !prev);
                        }}
                        data-testid="toggle-radio-strip-btn"
                        aria-pressed={radioStripOpen}
                        title="Abrir mostrador do rádio e controles de volume"
                        className={`flex items-center gap-1 px-1.5 py-0.5 border text-[8px] sm:text-[9px] font-bold tracking-wider uppercase cursor-pointer transition-colors ${
                          radioStripOpen || activeRadioState.playing
                            ? activeRadioState.overload
                              ? 'border-red-400 bg-red-950/60 text-red-200 animate-pulse'
                              : 'border-green-400 bg-green-900/50 text-green-100'
                            : 'border-green-900/70 text-green-500 hover:border-green-500 hover:text-green-200'
                        }`}
                      >
                        <Radio className="w-2.5 h-2.5" />
                        <span>{activeRadioState.playing ? activeRadioState.freqLabel : 'RÁDIO'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setScratchpadOpen((prev) => !prev);
                        }}
                        data-testid="toggle-scratchpad-btn"
                        aria-pressed={scratchpadOpen}
                        title="Abrir bloco de notas temporário"
                        className={`flex items-center gap-1 px-1.5 py-0.5 border text-[8px] sm:text-[9px] font-bold tracking-wider uppercase cursor-pointer transition-colors ${
                          scratchpadOpen || scratchNotes.length > 0
                            ? 'border-green-500 bg-green-950/60 text-green-200'
                            : 'border-green-900/70 text-green-500 hover:border-green-500 hover:text-green-200'
                        }`}
                      >
                        <FileText className="w-2.5 h-2.5" />
                        <span>NOTAS{scratchNotes.length > 0 ? `(${scratchNotes.length})` : ''}</span>
                      </button>
                      <span className="hidden md:inline opacity-35">|</span>
                      <span className="hidden md:inline">640K RAM</span>
                      <span className="hidden lg:inline opacity-35">|</span>
                      <span className="hidden lg:inline">80×25 {CRT_THEME_META[crtTheme].mode}</span>
                    </div>
                  </div>
                  <main 
                    ref={terminalContainerRef}
                    onScroll={(e) => {
                      const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
                      const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
                      const atBottom = distanceFromBottom < 80;
                      const atTop = scrollTop < 40;
                      isTerminalAtBottomRef.current = atBottom;
                      setIsTerminalAtBottom(atBottom);
                      setIsTerminalAtTop(atTop);
                    }}
                    className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y mb-2 sm:mb-4 custom-scrollbar pl-1 pr-12 sm:pl-4 sm:pr-16 pt-3 sm:pt-6 pb-8 sm:pb-12 space-y-1 sm:space-y-2 relative"
                  >
                    <AnimatePresence initial={false}>
                      {history.map((item) => (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          className={`
                            ${item.type === 'input' ? 'text-green-400 font-black mt-4 sm:mt-6 border-l-2 border-green-900/50 pl-2 sm:pl-3' : 'pl-5 sm:pl-7'}
                            ${item.type === 'error' ? 'text-red-500 font-bold' : ''}
                            ${item.type === 'success' ? 'text-cyan-400 font-bold' : ''}
                            ${item.type === 'output' ? 'text-green-500/80' : ''}
                            whitespace-pre-wrap break-words text-[10px] sm:text-sm leading-relaxed
                          `}
                        >
                          {item.type === 'input' && (
                            <div className="flex items-center gap-1.5 sm:gap-2 mb-0.5 sm:mb-1">
                              <span className="text-[8px] sm:text-[10px] opacity-40 font-mono tracking-tighter">[{new Date(item.timestamp).toLocaleTimeString([], { hour12: false })}]</span>
                              <ChevronRight className="w-3 h-3 sm:w-4 sm:h-4 text-green-500" />
                              <span className="text-green-500/50 text-[8px] sm:text-[10px] uppercase tracking-widest hidden sm:inline">CONEXÃO_PSI_ATIVA</span>
                            </div>
                          )}
                          
                          {item.fileAction ? (
                            <button
                              type="button"
                              onClick={() => {
                                playClick();
                                const targetItem = files.find(f => f.id === item.fileAction!.id);
                                if (targetItem) {
                                  attemptOpenItem(targetItem);
                                } else {
                                  playError();
                                  addOutput(`ERRO: "${item.fileAction!.name}" não está mais disponível.`, 'error');
                                }
                              }}
                              className="group inline-flex flex-wrap items-center gap-1.5 text-left hover:bg-green-900/35 px-1.5 py-0.5 -ml-1.5 border border-transparent hover:border-green-700/70 transition-colors cursor-pointer max-w-full"
                            >
                              {item.fileAction.type === 'folder' ? (
                                <Folder className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-green-400 shrink-0" />
                              ) : (
                                <FileText className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-green-500/80 shrink-0" />
                              )}
                              <span className="group-hover:text-green-200 underline decoration-green-900/70 group-hover:decoration-green-400 underline-offset-2 break-all">
                                {item.fileAction.label || item.fileAction.name}
                              </span>
                              {item.fileAction.hidden && (
                                <span className="text-[8px] px-1 border border-green-900/80 text-green-500/75 italic uppercase tracking-wider shrink-0">
                                  OCULTO
                                </span>
                              )}
                              {item.fileAction.locked && (
                                item.fileAction.unlocked ? (
                                  <LockOpen className="w-3 h-3 text-cyan-400 shrink-0" aria-label="Desbloqueado" />
                                ) : (
                                  <Lock className="w-3 h-3 text-amber-400 shrink-0" aria-label="Bloqueado" />
                                )
                              )}
                              {item.fileAction.isEnigma && (
                                <span className="text-[8px] px-1 border border-cyan-700/70 text-cyan-300 font-bold uppercase tracking-wider shrink-0">
                                  ENIGMA
                                </span>
                              )}
                              {item.fileAction.detail && (
                                <span className="text-[10px] sm:text-xs text-green-500/70 font-mono truncate max-w-[260px] sm:max-w-[440px]">
                                  — {item.fileAction.detail}
                                </span>
                              )}
                              {item.fileAction.type === 'file' && (
                                <Eye className="w-2.5 h-2.5 opacity-0 group-hover:opacity-70 transition-opacity shrink-0" />
                              )}
                            </button>
                          ) : item.text.startsWith('[IMAGE_DATA]') ? (
                            <div className="my-4 border-2 border-green-900 p-3 bg-green-950/20 inline-block relative group">
                              <div className="absolute top-2 right-2 bg-green-900 text-black text-[8px] px-1.5 py-0.5 font-black uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity">IMAGEM_DECODIFICADA</div>
                              <img 
                                src={item.text.replace('[IMAGE_DATA]', '')} 
                                alt="Decrypted Visual" 
                                className="max-w-full md:max-w-md h-auto grayscale brightness-90 contrast-125 border border-green-900/50 shadow-[0_0_20px_rgba(34,197,94,0.1)]"
                                referrerPolicy="no-referrer"
                              />
                              <div className="text-[9px] mt-2 opacity-40 italic font-mono flex items-center gap-2">
                                <ImageIcon className="w-3 h-3" /> VISUAL_DATA_BUFFER_0x{Math.floor(Math.random() * 0xFFFF).toString(16).toUpperCase()}
                              </div>
                            </div>
                          ) : item.type === 'input' ? (
                            <span className="tracking-wider">{item.text}</span>
                          ) : (
                            <RedactedText text={item.text} />
                          )}
                        </motion.div>
                      ))}
                    </AnimatePresence>
                    <div ref={terminalEndRef} className="h-2 sm:h-4 shrink-0" />
                  </main>

                  {/* Retro CRT Scroll Controls */}
                  <div className="absolute bottom-3 right-1.5 sm:bottom-4 sm:right-3 z-30 flex flex-col items-end gap-1.5 pointer-events-none">
                    {!isTerminalAtBottom && (
                      <button 
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => scrollTerminalToBottom('smooth')}
                        className="pointer-events-auto bg-green-500 text-black px-2 py-1 border border-green-300 text-[9px] font-bold tracking-widest uppercase hover:bg-green-300 cursor-pointer flex items-center gap-1"
                        title="Ir para o final"
                        aria-label="Ir para o final"
                      >
                        <ChevronDown className="w-3.5 h-3.5" /> FIM
                      </button>
                    )}
                    <div className="pointer-events-auto flex flex-col border border-green-800/80 bg-black/95 divide-y divide-green-900/60">
                      <button 
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          if (terminalContainerRef.current) {
                            isTerminalAtBottomRef.current = false;
                            setIsTerminalAtBottom(false);
                            terminalContainerRef.current.scrollTo({ 
                              top: 0, 
                              behavior: 'smooth' 
                            });
                          }
                        }}
                        disabled={isTerminalAtTop}
                        className={`p-1.5 sm:p-2 transition-colors ${isTerminalAtTop ? 'text-green-900 cursor-default' : 'text-green-400 hover:bg-green-500 hover:text-black cursor-pointer'}`}
                        title="Ir para o topo"
                        aria-label="Ir para o topo"
                      >
                        <ChevronUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </button>
                      <button 
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          const el = terminalContainerRef.current;
                          if (el) {
                            const step = Math.max(Math.round(el.clientHeight * 0.7), 220);
                            isTerminalAtBottomRef.current = false;
                            setIsTerminalAtBottom(false);
                            el.scrollBy({ top: -step, behavior: 'smooth' });
                          }
                        }}
                        className="p-1.5 sm:p-2 text-green-500/80 hover:bg-green-500 hover:text-black transition-colors cursor-pointer"
                        title="Subir página"
                        aria-label="Subir página"
                      >
                        <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 opacity-80" />
                      </button>
                      <button 
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          const el = terminalContainerRef.current;
                          if (el) {
                            const step = Math.max(Math.round(el.clientHeight * 0.7), 220);
                            el.scrollBy({ top: step, behavior: 'smooth' });
                          }
                        }}
                        className="p-1.5 sm:p-2 text-green-500/80 hover:bg-green-500 hover:text-black transition-colors cursor-pointer"
                        title="Descer página"
                        aria-label="Descer página"
                      >
                        <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 opacity-80" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Input Area */}
                <div className="relative shrink-0 border-t border-green-900/30 sm:border-t-2 sm:border-green-900/50 pt-2 sm:pt-4 bg-black/40 backdrop-blur-sm px-1.5 sm:px-4 pb-2 sm:pb-4">
                  {lockedFile ? (
                    <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-2 bg-amber-950/15 border border-amber-700/70 p-2.5 sm:p-3">
                      <div className="flex items-center justify-between gap-2 text-[9px] sm:text-[10px] text-amber-300 uppercase tracking-widest">
                        <span className="flex items-center gap-1.5 font-black min-w-0 truncate">
                          <KeyRound className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="truncate">
                            {lockedFile.type === 'folder' ? 'PASTA TRANCADA' : 'ARQUIVO SECRETO'}: {lockedFile.name}
                          </span>
                        </span>
                        {lockedFile.passwordHint && (
                          <span className="hidden sm:inline text-[9px] text-amber-200/75 normal-case tracking-normal truncate max-w-[45%]">
                            Pista: {lockedFile.passwordHint}
                          </span>
                        )}
                      </div>
                      {lockedFile.passwordHint && (
                        <div className="sm:hidden text-[9px] text-amber-200/80 font-mono">
                          Pista: {lockedFile.passwordHint}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <Lock className="w-4 h-4 text-amber-500 animate-pulse shrink-0" />
                        <input
                          autoFocus
                          type="password"
                          value={passwordInput}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            if (nextVal.length < passwordInput.length) {
                              playKeyTick('backspace');
                            } else if (nextVal.endsWith(' ')) {
                              playKeyTick('space');
                            } else if (nextVal.length > passwordInput.length) {
                              playKeyTick('normal');
                            }
                            setPasswordInput(nextVal);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setLockedFile(null);
                              setPasswordInput('');
                              addOutput('SISTEMA: Solicitação de senha cancelada.');
                            } else if (e.key === 'Enter') {
                              playKeyTick('enter');
                            }
                          }}
                          className="flex-1 min-w-[140px] bg-black/70 border border-amber-900 px-2.5 py-1.5 outline-none text-amber-300 placeholder-amber-900/60 text-xs sm:text-sm font-mono tracking-[0.2em] focus:border-amber-400"
                          placeholder="DIGITE A SENHA..."
                        />
                        <button type="submit" className="bg-amber-600 text-black px-3 py-1.5 text-[9px] sm:text-[10px] font-black uppercase tracking-widest hover:bg-amber-400 transition-colors cursor-pointer">
                          DESBLOQUEAR
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              const target = lockedFile;
                              markFileUnlocked(target.id);
                              setLockedFile(null);
                              setPasswordInput('');
                              if (target.type === 'folder') {
                                setCurrentPath(prev => [...prev, target.id]);
                                setCurrentDirName(target.name);
                              } else {
                                openFileInViewer(target, true);
                              }
                            }}
                            className="border border-amber-600/70 text-amber-300 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-widest hover:bg-amber-900/50 transition-colors cursor-pointer"
                            title="Abrir diretamente como administrador"
                          >
                            ADM
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setLockedFile(null);
                            setPasswordInput('');
                            addOutput('SISTEMA: Solicitação de senha cancelada.');
                          }}
                          className="border border-red-900/70 text-red-400 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-widest hover:bg-red-950/40 transition-colors cursor-pointer"
                        >
                          CANCELAR
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-col gap-1.5 sm:gap-2">
                      {/* Barra de atalhos rápidos do terminal (apenas mobile) */}
                      <div
                        className="flex md:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                        aria-label="Atalhos rápidos do terminal"
                      >
                        {(() => {
                          const errorLogFile = files.find(isArgErrorLogFile);
                          const errorLogCmdName = errorLogFile?.name || ARG_ERROR_LOG_NAME;
                          const errorLog02File = files.find(isArgErrorLog02File);
                          const baseChips: Array<{ label: string; cmd: string; prefill?: boolean }> = [
                            { label: 'ls', cmd: 'ls' },
                            { label: 'ls -a', cmd: 'ls -a' },
                            { label: 'pistas', cmd: 'pistas' },
                            { label: 'driver…', cmd: 'driver ', prefill: true },
                            { label: 'buscar…', cmd: 'buscar ', prefill: true },
                            { label: 'varrer', cmd: 'varrer' },
                            { label: 'morse…', cmd: 'decodificar ', prefill: true },
                            { label: 'freq', cmd: 'freq' },
                            { label: 'notas', cmd: 'notas' },
                            { label: 'operador', cmd: 'operador' },
                            { label: 'tree', cmd: 'tree' },
                            { label: 'ajuda', cmd: 'ajuda' },
                            { label: 'man', cmd: 'man' },
                            { label: 'hora', cmd: 'hora' },
                            { label: 'historico', cmd: 'historico' },
                            { label: 'enigmas', cmd: 'enigmas' },
                            { label: 'status', cmd: 'status' },
                            { label: 'bilhete', cmd: 'bilhete' },
                            { label: 'README.txt', cmd: 'cat README.txt' },
                            { label: errorLogCmdName, cmd: `cat ${errorLogCmdName}` },
                          ];
                          if (errorLog02File) {
                            baseChips.push({ label: errorLog02File.name, cmd: `cat ${errorLog02File.name}` });
                          }
                          baseChips.push(
                            { label: 'cd ..', cmd: 'cd ..' },
                            { label: 'reiniciar', cmd: 'reiniciar' },
                            { label: 'limpar', cmd: 'limpar' }
                          );
                          return baseChips;
                        })().map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              playClick();
                              if (chip.prefill) {
                                setInput(chip.cmd);
                                setSuggestions([]);
                                inputRef.current?.focus();
                                return;
                              }
                              isTerminalAtBottomRef.current = true;
                              setIsTerminalAtBottom(true);
                              executeCommand(chip.cmd);
                              setInput('');
                              inputRef.current?.focus();
                            }}
                            className={`shrink-0 px-2.5 py-1.5 sm:px-2 sm:py-1 text-[10px] font-mono uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                              chip.prefill
                                ? 'border-amber-800/70 bg-amber-950/20 text-amber-300 hover:bg-amber-900/40 hover:border-amber-500 active:bg-amber-500 active:text-black'
                                : 'border-green-900/70 bg-green-950/20 text-green-400/90 hover:bg-green-900/40 hover:border-green-500 hover:text-green-200 active:bg-green-500 active:text-black'
                            }`}
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3 group bg-green-950/5 border border-green-900/30 p-1.5 sm:p-3 relative">
                        <div className="absolute top-0 left-0 w-0.5 sm:w-1 h-full bg-green-900/50 group-focus-within:bg-green-500 transition-colors" />
                        
                        {isAdmin && (
                          <button 
                            onClick={() => fileInputRef.current?.click()}
                            className={`p-1 sm:p-1.5 border transition-all shrink-0 ${terminalUploadBuffer ? 'bg-green-500 text-black border-green-400 animate-pulse' : 'border-green-900 text-green-900 hover:border-green-500 hover:text-green-500'}`}
                            title="Upload File / Image"
                          >
                            <ImageIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </button>
                        )}

                        <div className="flex-1 flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <span className="text-green-500 font-black shrink-0 text-[9px] sm:text-xs tracking-tighter opacity-80">
                            <span className="hidden sm:inline">PSI@{profile?.displayName?.toLowerCase().replace(/\s+/g, '_') || 'guest'}:{getPathString()}$</span>
                            <span className="sm:hidden">PSI:~$</span>
                          </span>
                          
                          <div className="flex-1 relative">
                            <input
                              ref={inputRef}
                              autoFocus
                              type="text"
                              value={input}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val.length < input.length) {
                                  playKeyTick('backspace');
                                } else if (val.endsWith(' ')) {
                                  playKeyTick('space');
                                } else if (val.length > input.length) {
                                  playKeyTick('normal');
                                }
                                setInput(val);
                                if (val.trim()) {
                                  const parts = val.split(/\s+/);
                                  const lastPart = parts[parts.length - 1].toLowerCase();
                                  const isCompletingCommand = parts.length === 1 && !val.endsWith(' ');

                                  if (isCompletingCommand) {
                                    const availableCommands = isAdmin ? ALL_COMMANDS : PUBLIC_COMMANDS;
                                    const matches = availableCommands.filter(c => c.startsWith(val.toLowerCase()));
                                    setSuggestions(matches);
                                  } else {
                                    // Completing arguments
                                    const cmd = parts[0].toLowerCase();
                                    const argIndex = val.endsWith(' ') ? parts.length : parts.length - 1;
                                    const currentFolderId = getCurrentFolderId();
                                    const currentFiles = files.filter(f => f.parentId === currentFolderId);
                                    
                                    let matches: string[] = [];
                                    
                                    if (['cd', 'ls', 'cat', 'ler', 'open', 'abrir', 'rm', 'edit', 'mv', 'chmod', 'solve', 'resolver', 'dica', 'hint', 'enigma'].includes(cmd)) {
                                      if (argIndex === 1) {
                                        const fileMatches = currentFiles
                                          .filter(f => f.name.toLowerCase().startsWith(lastPart))
                                          .map(f => f.name);
                                        matches = fileMatches;
                                        if (cmd === 'cd' && '..'.startsWith(lastPart)) {
                                          matches.push('..');
                                        }
                                      }
                                    } else if (cmd === 'spawn') {
                                      if (argIndex === 1) {
                                        const templates = Object.keys(TEMPLATES);
                                        matches = templates.filter(t => t.startsWith(lastPart));
                                      }
                                    } else if (cmd === 'promote') {
                                      if (argIndex === 1) {
                                        const userMatches = allUsers
                                          .filter(u => u.displayName.toLowerCase().startsWith(lastPart))
                                          .map(u => u.displayName);
                                        matches = userMatches;
                                      }
                                    }
                                    
                                    // Prepend the previous parts of the command to the suggestions
                                    const prefix = val.substring(0, val.lastIndexOf(parts[parts.length - 1]));
                                    setSuggestions(matches.map(m => prefix + m));
                                  }
                                  setSuggestionIndex(-1);
                                } else {
                                  setSuggestions([]);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  isTerminalAtBottomRef.current = true;
                                  setIsTerminalAtBottom(true);
                                  executeCommand(input);
                                  setInput('');
                                } else if (e.key === 'Tab') {
                                  e.preventDefault();
                                  if (suggestions.length > 0) {
                                    const nextIndex = (suggestionIndex + 1) % suggestions.length;
                                    setSuggestionIndex(nextIndex);
                                    setInput(suggestions[nextIndex]);
                                  }
                                } else if (e.key === 'ArrowUp') {
                                  if (commandHistory.length === 0) return;
                                  e.preventDefault();
                                  if (commandHistoryIndex === -1) {
                                    setCommandDraft(input);
                                    const nextIdx = commandHistory.length - 1;
                                    setCommandHistoryIndex(nextIdx);
                                    setInput(commandHistory[nextIdx]);
                                  } else if (commandHistoryIndex > 0) {
                                    const nextIdx = commandHistoryIndex - 1;
                                    setCommandHistoryIndex(nextIdx);
                                    setInput(commandHistory[nextIdx]);
                                  }
                                  setSuggestions([]);
                                  setSuggestionIndex(-1);
                                } else if (e.key === 'ArrowDown') {
                                  if (commandHistoryIndex === -1) return;
                                  e.preventDefault();
                                  if (commandHistoryIndex < commandHistory.length - 1) {
                                    const nextIdx = commandHistoryIndex + 1;
                                    setCommandHistoryIndex(nextIdx);
                                    setInput(commandHistory[nextIdx]);
                                  } else {
                                    setCommandHistoryIndex(-1);
                                    setInput(commandDraft);
                                  }
                                  setSuggestions([]);
                                  setSuggestionIndex(-1);
                                }
                              }}
                              className="w-full bg-transparent border-none outline-none text-green-400 placeholder-green-900/40 text-sm font-mono tracking-wider"
                              placeholder="DIGITE UM COMANDO... (ex: ajuda)"
                              spellCheck={false}
                              autoComplete="off"
                            />
                            
                            {/* Autocomplete Suggestions Overlay */}
                            {suggestions.length > 0 && (
                              <div className="absolute bottom-full left-0 mb-2 bg-black border border-green-500 p-2 shadow-[0_0_20px_rgba(0,255,0,0.2)] min-w-[150px] z-50">
                                <div className="text-[8px] opacity-40 mb-1 font-black tracking-widest uppercase">SUGESTÕES:</div>
                                <div className="flex flex-wrap gap-2">
                                  {suggestions.slice(0, 8).map((s, idx) => (
                                    <span 
                                      key={idx} 
                                      className={`text-[10px] px-2 py-0.5 border cursor-pointer transition-all font-bold uppercase tracking-tighter ${idx === suggestionIndex ? 'bg-green-500 text-black border-green-400' : 'border-green-900 text-green-700 hover:border-green-500 hover:text-green-500'}`}
                                      onClick={() => {
                                        setInput(s + ' ');
                                        setSuggestions([]);
                                        inputRef.current?.focus();
                                      }}
                                    >
                                      {s}
                                    </span>
                                  ))}
                                  {suggestions.length > 8 && <span className="text-[8px] opacity-20 self-center">+{suggestions.length - 8} MAIS</span>}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Mobile & touch ergonomics: history arrows + instant send */}
                        <div className="flex sm:hidden items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            disabled={commandHistory.length === 0}
                            onClick={() => {
                              if (commandHistory.length === 0) return;
                              playClick();
                              if (commandHistoryIndex === -1) {
                                setCommandDraft(input);
                                const nextIdx = commandHistory.length - 1;
                                setCommandHistoryIndex(nextIdx);
                                setInput(commandHistory[nextIdx]);
                              } else if (commandHistoryIndex > 0) {
                                const nextIdx = commandHistoryIndex - 1;
                                setCommandHistoryIndex(nextIdx);
                                setInput(commandHistory[nextIdx]);
                              }
                              setSuggestions([]);
                            }}
                            aria-label="Comando anterior"
                            className="p-1.5 border border-green-900/70 text-green-400 disabled:opacity-30 active:bg-green-500 active:text-black cursor-pointer"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            disabled={commandHistoryIndex === -1}
                            onClick={() => {
                              if (commandHistoryIndex === -1) return;
                              playClick();
                              if (commandHistoryIndex < commandHistory.length - 1) {
                                const nextIdx = commandHistoryIndex + 1;
                                setCommandHistoryIndex(nextIdx);
                                setInput(commandHistory[nextIdx]);
                              } else {
                                setCommandHistoryIndex(-1);
                                setInput(commandDraft);
                              }
                              setSuggestions([]);
                            }}
                            aria-label="Próximo comando"
                            className="p-1.5 border border-green-900/70 text-green-400 disabled:opacity-30 active:bg-green-500 active:text-black cursor-pointer"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              if (!input.trim()) return;
                              playKeyTick('enter');
                              isTerminalAtBottomRef.current = true;
                              setIsTerminalAtBottom(true);
                              executeCommand(input);
                              setInput('');
                              setSuggestions([]);
                              inputRef.current?.focus();
                            }}
                            aria-label="Executar comando"
                            className="px-2.5 py-1.5 bg-green-900/80 text-black text-[9px] font-black uppercase tracking-wider active:bg-green-400 cursor-pointer"
                          >
                            OK
                          </button>
                        </div>

                        <div className="hidden sm:flex items-center gap-2.5 text-green-600/80 select-none">
                          <div className="flex flex-col items-end leading-tight">
                            <span className="text-[8px] font-bold tracking-widest uppercase">MODO: {CRT_THEME_META[crtTheme].mode}</span>
                            <span className="text-[8px] tracking-widest uppercase opacity-70">1200 BAUD</span>
                          </div>
                          <span className="inline-block w-2 h-4 bg-green-400 retro-block-cursor" aria-hidden="true" />
                        </div>
                      </div>
                      
                      {terminalUploadBuffer && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="flex items-center justify-between bg-green-900/20 border border-green-500/50 p-2 text-[10px] font-bold"
                        >
                          <div className="flex items-center gap-2 text-green-400">
                            <ImageIcon className="w-3 h-3" />
                            <span className="tracking-widest uppercase">IMAGEM_PRONTA_PARA_ENVIO</span>
                          </div>
                          <button 
                            onClick={() => setTerminalUploadBuffer(null)}
                            className="text-red-500 hover:text-red-400 uppercase tracking-widest"
                          >
                            [CANCELAR]
                          </button>
                        </motion.div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

        {view === 'files' && (
          <PlayerFilesPanel
            files={files}
            disks={floppyConfig.disks}
            unlockedDiskIds={unlockedDiskIds}
            ejectedDiskIds={ejectedDiskIds}
            seenDiskFileIds={seenDiskFileIds}
            unlockedFileIds={unlockedFileIds}
            onInsertDriverCode={(code) => mountFloppyByCode(code)}
            onEjectDisk={(disk) => handleEjectDisk(disk)}
            onReinsertDisk={(disk) => handleReinsertDisk(disk)}
            onOpenFile={(item, wasUnlocked) => openFileInViewer(item, Boolean(wasUnlocked))}
            onOpenDiskFile={(disk, diskFile) => openDiskFileInViewer(disk, diskFile)}
            onUnlockFile={(fileId) => markFileUnlocked(fileId)}
            onSolveEnigmaInTerminal={(fileName) => {
              setView('terminal');
              setInput(`resolver ${fileName} `);
              window.setTimeout(() => inputRef.current?.focus(), 60);
            }}
          />
        )}

        {view === 'profile' && (
          <div className="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-6 md:p-8">
            <div className="max-w-3xl mx-auto space-y-4">
              {previewUser && (
                <button
                  type="button"
                  onClick={() => setPreviewUser(null)}
                  className="text-[10px] text-green-400 hover:text-green-200 flex items-center gap-2 border border-green-900 px-3 py-1 bg-green-950/20 cursor-pointer"
                >
                  <ChevronRight className="w-3 h-3 rotate-180" /> VOLTAR_À_MINHA_FICHA
                </button>
              )}

              {/* 1990s Printed / CRT Passenger Dossier Form */}
              <div className="border-2 border-green-700/80 bg-black/75 dossier-90s-grid relative overflow-hidden">
                {/* Top Form Header Band */}
                <div className="bg-green-900 text-black px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 select-none">
                  <div className="flex items-center gap-2">
                    <PsiTridentIcon className="w-4 h-4 shrink-0" />
                    <span className="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em]">
                      FORMULÁRIO PSI-77 // FICHA DE PASSAGEIRO
                    </span>
                  </div>
                  <span className="text-[8px] sm:text-[9px] font-bold tracking-widest uppercase bg-black text-green-400 px-2 py-0.5 flex items-center gap-1">
                    <Printer className="w-2.5 h-2.5" /> VIA ÚNICA
                  </span>
                </div>

                {/* Perforated dashed divider */}
                <div className="border-b border-dashed border-green-800/80 px-3 sm:px-5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[8px] sm:text-[9px] text-green-500/70 uppercase tracking-widest bg-green-950/20">
                  <span>DEPTO. DE TRANSPORTE E REGISTRO — PSI</span>
                  <span>LINHA 00 // EXPRESSO NOTURNO</span>
                </div>

                <div className="p-4 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row gap-5 items-start">
                    {/* 3x4 Photo Frame */}
                    <div className="shrink-0 space-y-1.5 mx-auto sm:mx-0">
                      <div
                        className={`w-28 h-36 sm:w-32 sm:h-40 bg-green-950/40 border-2 border-green-700/90 p-1 relative group ${!previewUser && isEditingProfile ? 'cursor-pointer' : ''}`}
                        onClick={() => !previewUser && isEditingProfile && profilePhotoInputRef.current?.click()}
                      >
                        <div className="w-full h-full border border-dashed border-green-800/70 overflow-hidden flex items-center justify-center bg-black relative">
                          {(isEditingProfile && newPhotoURL) ? (
                            <img src={newPhotoURL} alt="Pré-visualização" className="w-full h-full object-cover grayscale contrast-125 opacity-80" referrerPolicy="no-referrer" />
                          ) : (previewUser || profile)?.photoURL ? (
                            <img src={(previewUser || profile)?.photoURL} alt="Foto do passageiro" className="w-full h-full object-cover grayscale contrast-115" referrerPolicy="no-referrer" />
                          ) : (
                            <UserIcon className="w-12 h-12 text-green-700 opacity-50" />
                          )}
                          {!previewUser && isEditingProfile && (
                            <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity text-green-300">
                              <Camera className="w-5 h-5" />
                              <span className="text-[8px] font-bold uppercase tracking-widest">Trocar</span>
                            </div>
                          )}
                        </div>
                        <input
                          type="file"
                          ref={profilePhotoInputRef}
                          className="hidden"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onloadend = () => setNewPhotoURL(reader.result as string);
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </div>
                      <div className="text-center text-[8px] tracking-[0.25em] uppercase text-green-600/80 font-bold">
                        FOTO 3×4 // P&amp;B
                      </div>
                    </div>

                    {/* Tabular 90s Form Fields */}
                    <div className="flex-1 w-full min-w-0 border border-green-800/80 divide-y divide-green-900/70 bg-black/60">
                      <div className="p-2.5 sm:p-3 flex flex-col gap-1">
                        <span className="text-[8px] uppercase tracking-[0.22em] text-green-600/80 font-bold">
                          01. NOME DO PASSAGEIRO
                        </span>
                        {isEditingProfile ? (
                          <input
                            type="text"
                            value={newDisplayName}
                            onChange={(e) => setNewDisplayName(e.target.value)}
                            placeholder="DIGITE O NOVO NOME"
                            className="text-base sm:text-xl font-black tracking-tight text-green-300 uppercase bg-black border border-green-700 px-2.5 py-1 outline-none focus:border-green-400 w-full"
                          />
                        ) : (
                          <div className="text-lg sm:text-2xl font-black tracking-tight text-green-300 uppercase truncate">
                            {(previewUser || profile)?.displayName}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 xs:grid-cols-2 divide-y xs:divide-y-0 xs:divide-x divide-green-900/70">
                        <div className="p-2.5 sm:p-3 flex flex-col gap-1">
                          <span className="text-[8px] uppercase tracking-[0.22em] text-green-600/80 font-bold">
                            02. REGISTRO / ID_PSI
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText((previewUser || profile)?.mainframeId || '');
                              playClick();
                              addOutput('SISTEMA: ID_PSI copiado para a área de transferência.', 'success');
                            }}
                            className="text-xs sm:text-sm font-mono font-bold text-green-300 hover:text-green-100 transition-colors flex items-center gap-2 cursor-pointer w-fit"
                          >
                            <span>PSI-{(previewUser || profile)?.mainframeId}</span>
                            <Copy className="w-3 h-3 opacity-50" />
                          </button>
                        </div>

                        <div className="p-2.5 sm:p-3 flex flex-col gap-1">
                          <span className="text-[8px] uppercase tracking-[0.22em] text-green-600/80 font-bold">
                            03. CLASSIFICAÇÃO
                          </span>
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 border-2 text-[9px] font-black tracking-[0.18em] uppercase -rotate-1 inline-block ${
                              (previewUser || profile)?.role === 'admin'
                                ? 'border-amber-500 text-amber-400 bg-amber-950/20'
                                : 'border-green-500 text-green-300 bg-green-950/25'
                            }`}>
                              {(previewUser || profile)?.role === 'admin' ? 'ADMINISTRADOR' : 'PASSAGEIRO'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 xs:grid-cols-2 divide-y xs:divide-y-0 xs:divide-x divide-green-900/70">
                        <div className="p-2.5 sm:p-3 flex flex-col gap-0.5">
                          <span className="text-[8px] uppercase tracking-[0.22em] text-green-600/80 font-bold">
                            04. SITUAÇÃO CADASTRAL
                          </span>
                          <span className="text-[11px] font-bold text-green-400 uppercase tracking-widest">
                            ● ATIVO NO SISTEMA
                          </span>
                        </div>
                        <div className="p-2.5 sm:p-3 flex flex-col gap-0.5">
                          <span className="text-[8px] uppercase tracking-[0.22em] text-green-600/80 font-bold">
                            05. DESTINO DE EMBARQUE
                          </span>
                          <span className="text-[11px] font-bold text-green-300 uppercase tracking-widest">
                            ÉDEN — SETOR 00
                          </span>
                        </div>
                      </div>

                      <div className="p-2.5 sm:p-3 flex flex-col gap-1">
                        <span className="text-[8px] uppercase tracking-[0.22em] text-green-600/80 font-bold">
                          06. OBSERVAÇÕES / BIOGRAFIA
                        </span>
                        {isEditingProfile ? (
                          <textarea
                            value={newBio}
                            onChange={(e) => setNewBio(e.target.value)}
                            placeholder="REGISTRE UMA OBSERVAÇÃO PESSOAL..."
                            rows={3}
                            className="w-full bg-black border border-green-700 px-2.5 py-2 text-green-300 placeholder-green-900/60 outline-none focus:border-green-400 transition-all resize-none text-[11px] font-mono leading-relaxed"
                          />
                        ) : (
                          <div className="text-[11px] text-green-200/80 font-mono leading-relaxed min-h-[2.5rem] whitespace-pre-wrap">
                            {(previewUser || profile)?.bio || '(Sem observações registradas na ficha.)'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Decorative 90s barcode strip + actions */}
                  <div className="pt-3 border-t border-dashed border-green-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 select-none">
                      <div className="flex items-end h-7 gap-[2px] opacity-65" aria-hidden="true">
                        {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 1, 3, 2].map((w, i) => (
                          <div
                            key={i}
                            className="bg-green-500 h-full"
                            style={{ width: `${w * 2}px` }}
                          />
                        ))}
                      </div>
                      <div className="text-[8px] leading-tight text-green-600/80 uppercase tracking-widest font-mono">
                        <div>DOC // {(previewUser || profile)?.mainframeId}-PSI</div>
                        <div>AUTENTICADO VIA REDE</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {!previewUser ? (
                        isEditingProfile ? (
                          <>
                            <button
                              type="button"
                              onClick={handleUpdateProfile}
                              className="bg-green-500 text-black px-4 py-1.5 text-[10px] font-black uppercase tracking-widest hover:bg-green-300 transition-colors flex items-center gap-2 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> SALVAR FICHA
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsEditingProfile(false)}
                              className="border border-green-800 text-green-400 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest hover:bg-green-950/40 transition-colors cursor-pointer"
                            >
                              CANCELAR
                            </button>
                          </>
                        ) : (
                          <>
                            {showInstallBtn && (
                              <button
                                type="button"
                                onClick={handleInstallApp}
                                className="border border-green-500 text-green-300 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest hover:bg-green-500 hover:text-black transition-all flex items-center gap-2 cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" /> INSTALAR APP
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setNewDisplayName(profile?.displayName || '');
                                setNewPhotoURL(profile?.photoURL || '');
                                setNewBio(profile?.bio || '');
                                setIsEditingProfile(true);
                              }}
                              className="bg-green-900 text-black px-4 py-1.5 text-[10px] font-black uppercase tracking-widest hover:bg-green-400 transition-colors flex items-center gap-2 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" /> EDITAR FICHA
                            </button>
                          </>
                        )
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Form footer strip */}
                <div className="bg-green-950/25 border-t border-green-900/70 px-3 sm:px-5 py-1.5 flex items-center justify-between text-[8px] text-green-700 uppercase tracking-widest select-none">
                  <span>USO INTERNO — TERMINAL PSI</span>
                  <span>REV. 1977</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {view === 'admin' && isAdmin && (
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 sm:p-6">
            <div className="w-full max-w-6xl mx-auto space-y-5">
              {/* Compact Admin Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-800/60 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 bg-amber-950/30 border-2 border-amber-500 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5 sm:w-7 sm:h-7 text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-amber-400 uppercase truncate">
                      Painel de Administração
                    </h2>
                    <p className="text-[9px] sm:text-[10px] opacity-60 tracking-[0.18em] font-bold uppercase truncate">
                      Explorador de Arquivos &amp; Controle do ARG
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 bg-amber-950/25 border border-amber-800/50 px-3 py-1.5 self-start sm:self-auto">
                  <div className="w-2 h-2 bg-amber-400 rounded-full" />
                  <span className="text-[9px] font-bold text-amber-300 uppercase tracking-widest">
                    Acesso ADM Ativo
                  </span>
                </div>
              </div>

              {/* Vintage File Explorer (Main Centerpiece) */}
              {user && (
                <AdminFileManager
                  files={files}
                  templates={TEMPLATES}
                  userId={user.uid}
                  onLog={(msg, type) => addOutput(msg, type)}
                />
              )}

              {/* Floppy Disks & Driver Codes Manager */}
              {user && (
                <AdminFloppyPanel
                  config={floppyConfig}
                  files={files}
                  userId={user.uid}
                  onLog={(msg, type) => addOutput(msg, type)}
                />
              )}

              {/* ARG Dashboard & Golden Tickets */}
              <AdminArgDashboard
                tickets={tickets}
                argProgress={argProgressList}
                files={files}
                disks={floppyConfig.disks}
                onLog={(msg, type) => addOutput(msg, type)}
              />

              {/* Visual Users & Role Management */}
              {user && (
                <AdminUsersPanel
                  users={allUsers}
                  currentUserUid={user.uid}
                  protectedEmails={[ADMIN_EMAIL, ...OTHER_ADMINS]}
                  onLog={(msg, type) => addOutput(msg, type)}
                />
              )}

              {/* Live Radio & Clue Configurator */}
              {user && (
                <AdminRadioPanel
                  config={radioConfig}
                  userId={user.uid}
                  activeLiveBroadcast={liveBroadcast}
                  onLog={(msg, type) => addOutput(msg, type)}
                />
              )}

              {/* Configurable Secret Commands & Indexed Search Clues */}
              {user && (
                <AdminSecretsPanel
                  config={secretsConfig}
                  userId={user.uid}
                  onLog={(msg, type) => addOutput(msg, type)}
                />
              )}

              {/* Configurable RAM Popup Minigame Panel */}
              {user && (
                <AdminRamPanel
                  config={ramMinigameConfig}
                  userId={user.uid}
                  argProgress={argProgressList}
                  localAppearances={ramPopupAppearances}
                  onTriggerTest={() => {
                    setView('terminal');
                    const sample = viewerFile?.isEnigma
                      ? { id: viewerFile.id, name: viewerFile.name }
                      : files.find((f) => f.isEnigma) || null;
                    window.setTimeout(() => {
                      startRamPopupMinigame(
                        sample ? { id: sample.id, name: sample.name } : null,
                        true
                      );
                    }, 120);
                  }}
                  onResetLocalAppearances={() => {
                    ramPopupAppearancesRef.current = 0;
                    setRamPopupAppearances(0);
                    try {
                      localStorage.removeItem('psi_ram_popup_appearances');
                    } catch {
                      // ignore storage errors
                    }
                    addOutput('ADM: Contador local de aparições de RAM zerado.', 'success');
                  }}
                  onLog={(msg, type) => addOutput(msg, type)}
                />
              )}

              {/* Live ARG Events & Remote CRT Alerts / RAM Triggers */}
              {user && (
                <AdminLiveEventsPanel
                  userId={user.uid}
                  users={allUsers}
                  activeLiveEvent={activeLiveArgEvent}
                  onPreviewLocal={(evt) => setOverlayLiveArgEvent(evt)}
                  onLog={(msg, type) => addOutput(msg, type)}
                />
              )}

              {/* ADM JSON Config Backup & Selective Restore */}
              {user && (
                <AdminBackupPanel
                  userId={user.uid}
                  radioConfig={radioConfig}
                  secretsConfig={secretsConfig}
                  floppyConfig={floppyConfig}
                  ramConfig={ramMinigameConfig}
                  onLog={(msg, type) => addOutput(msg, type)}
                />
              )}

              {/* Compact Secondary Admin Tools */}
              <div className={`grid grid-cols-1 ${showInstallBtn ? 'md:grid-cols-2' : ''} gap-4`}>
                {/* Fachada do Bilhete */}
                <div className="space-y-2.5 bg-amber-950/10 border border-amber-500/35 p-4 relative overflow-hidden flex flex-col justify-between">
                  <div className="absolute top-0 left-0 w-1 h-full bg-amber-500/70" />
                  <div>
                    <div className="text-[10px] font-bold tracking-[0.2em] uppercase border-b border-amber-900/30 pb-1.5 mb-2 flex items-center gap-2 text-amber-400">
                      <PsiTridentIcon className="w-3.5 h-3.5" /> Fachada do Bilhete
                    </div>
                    <p className="text-[9px] text-amber-200/65 leading-relaxed">
                      Volta este navegador para a tela inicial do bilhete dourado para testar o acesso secreto pelo tridente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        localStorage.removeItem('psi_facade_unlocked');
                      } catch {
                        // ignore storage errors
                      }
                      setHasUnlockedFacade(false);
                    }}
                    className="w-full mt-2 bg-amber-600/20 border border-amber-500/60 text-amber-300 font-bold py-2 text-[9px] hover:bg-amber-500 hover:text-black transition-all uppercase tracking-widest cursor-pointer"
                  >
                    Abrir Fachada (Teste)
                  </button>
                </div>

                {showInstallBtn && (
                  <div className="space-y-2 bg-cyan-950/5 border border-cyan-900/40 p-4 relative overflow-hidden flex flex-col justify-between">
                    <div className="absolute top-0 left-0 w-1 h-full bg-cyan-600" />
                    <div className="text-[10px] font-bold tracking-[0.2em] uppercase text-cyan-400 flex items-center gap-2 border-b border-cyan-900/30 pb-1.5">
                      <Upload className="w-3.5 h-3.5" /> Instalar Aplicativo
                    </div>
                    <button
                      onClick={handleInstallApp}
                      className="w-full bg-cyan-900 text-black font-bold py-2 text-[9px] hover:bg-cyan-800 transition-all uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" /> Instalar Atalho
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    )}
  </div>

      {/* User Profile Preview Modal */}
      <AnimatePresence>
        {previewUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md overflow-y-auto">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="w-full max-w-md bg-black border-2 border-green-500 p-8 relative shadow-[0_0_100px_rgba(0,255,0,0.15)] overflow-hidden"
            >
              <div className="absolute inset-0 pointer-events-none crt-overlay opacity-[0.18]" />
              
              <button 
                onClick={() => setPreviewUser(null)}
                className="absolute top-4 right-4 text-green-900 hover:text-green-500 transition-colors z-10"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="flex flex-col items-center text-center space-y-6 relative z-10">
                <div className="relative group">
                  <div className="absolute -inset-1 bg-green-500 opacity-20 blur group-hover:opacity-40 transition-opacity" />
                  <div className="w-32 h-32 bg-green-950 border-2 border-green-500 overflow-hidden shadow-[0_0_30px_rgba(34,197,94,0.3)] relative">
                    {previewUser.photoURL ? (
                      <img src={previewUser.photoURL} alt={previewUser.displayName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <UserIcon className="w-16 h-16 text-green-500 opacity-50 m-8" />
                    )}
                  </div>
                </div>
                
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold text-green-400 tracking-tighter uppercase">{previewUser.displayName}</h3>
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-[10px] font-bold bg-green-900 text-black px-2 py-0.5 uppercase tracking-widest">{previewUser.role}</span>
                    <span className="text-[10px] opacity-40 font-mono tracking-tighter">UID: {previewUser.uid.slice(0, 8)}...</span>
                  </div>
                </div>

                <div className="w-full bg-green-950/10 border border-green-900/50 p-4 text-xs text-green-100/70 leading-relaxed italic font-mono max-h-32 overflow-y-auto custom-scrollbar relative">
                  <div className="absolute top-0 left-0 w-1 h-full bg-green-900/30" />
                  <Quote className="w-3 h-3 text-green-900 mb-1" />
                  "{previewUser.bio}"
                </div>

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Draggable Radio Control Window */}
      <RadioControlStrip
        open={radioStripOpen}
        onClose={() => setRadioStripOpen(false)}
        radioState={activeRadioState}
        isMuted={isMuted}
        onToggleMute={toggleMute}
        onTunePreset={(freq) => void executeCommand(`freq ${freq}`)}
        onStopRadio={() => void executeCommand('freq parar')}
        stationLabels={{
          chapel: 'Capela',
          music: 'Neblina FM',
          news: 'Corujão AM',
          station: 'Estação',
        }}
        extraPresets={radioConfig.customStations
          .filter((s) => s.showInDial)
          .map((s) => ({
            freq: s.frequency,
            short: `${s.frequency} ${s.band}`,
            title: s.name,
          }))}
        zIndex={focusedWindow === 'radio' ? 78 : 75}
        onFocus={() => setFocusedWindow('radio')}
      />

      {/* Floating Draggable Editable TXT Notepad */}
      <ScratchpadDrawer
        open={scratchpadOpen}
        onClose={() => setScratchpadOpen(false)}
        notes={scratchNotes}
        onAddNote={(txt) => {
          addScratchNote(txt);
        }}
        onUpdateNote={(id, txt) => {
          updateScratchNote(id, txt);
        }}
        onTogglePin={(id) => togglePinScratchNote(id)}
        onRemoveNote={(idx) => {
          removeScratchNoteAt(idx);
        }}
        onClearNotes={clearScratchNotes}
        zIndex={focusedWindow === 'notes' ? 78 : 75}
        onFocus={() => setFocusedWindow('notes')}
      />

      {/* Escalating RAM-Drain Popup Minigame */}
      <RamPopupMinigame
        active={ramMinigameActive}
        appearanceNumber={ramMinigameAppearanceNum}
        config={ramMinigameConfig}
        enigmaName={ramMinigameTargetEnigma?.name || null}
        onWin={handleRamMinigameWin}
        onFail={handleRamMinigameFail}
      />

      {/* Real-Time CRT Emergency Alert / Narrative Intercept Overlay */}
      <LiveCrtEmergencyOverlay
        event={overlayLiveArgEvent}
        onDismiss={() => setOverlayLiveArgEvent(null)}
      />

      {/* Retro File Viewer Modal (VISOR.EXE) */}
      <RetroFileViewer
        file={viewerFile}
        onClose={() => setViewerFile(null)}
        onSolveEnigma={(fileName) => {
          setView('terminal');
          setInput(`resolver ${fileName} `);
          window.setTimeout(() => inputRef.current?.focus(), 60);
        }}
      />

        </div>
        {/* Physical CRT Monitor Bottom Chin with Status LEDs */}
        <div className="shrink-0 bg-zinc-900/95 px-3 sm:px-5 py-1 md:py-1.5 flex items-center justify-between border-t border-zinc-800 text-[8px] sm:text-[9px] text-zinc-500 uppercase tracking-[0.22em] select-none">
          <span className="font-bold text-zinc-400">PSI // MK-IV</span>
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="hidden xs:inline text-zinc-600">CRT {CRT_THEME_META[crtTheme].mode}</span>
            <span className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full transition-colors ${
                  hddLedBusy
                    ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.95)]'
                    : 'bg-amber-900/80 retro-hdd-blink'
                }`}
              />
              HDD
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.9)]" />
              PWR
            </span>
          </div>
        </div>
      </div>
      {showTicketReissueModal && (
        <GoldenTicketFacade
          mode="reissue"
          onUnlockFacade={handleUnlockFacade}
          onClose={() => setShowTicketReissueModal(false)}
        />
      )}
    </div>
  );
}
