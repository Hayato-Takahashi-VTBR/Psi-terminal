import * as React from 'react';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit2,
  Eye,
  FilePlus,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from '../firebase';
import { AudioSlotEditor } from './AudioSlotEditor';
import { deleteAudioAsset, type AudioAssetRef } from '../utils/audioAssetStore';
import { FILE_STAMP_OPTIONS, type FileStamp } from './RetroFileViewer';
import { stopActiveRadio } from '../utils/soundEngine';

export interface AdminFileItem {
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

interface AdminFileManagerProps {
  files: AdminFileItem[];
  templates: Record<string, string>;
  userId: string;
  onLog?: (message: string, type?: 'output' | 'error' | 'success') => void;
}

type StatusState = { text: string; type: 'success' | 'error' | 'info' } | null;
type FilterMode = 'all' | 'folders' | 'files' | 'enigmas' | 'locked';

const MAX_FIRESTORE_CONTENT_CHARS = 700_000;

const TEXT_EXTENSIONS = [
  '.txt',
  '.md',
  '.json',
  '.csv',
  '.log',
  '.enigma',
  '.xml',
  '.ini',
  '.cfg',
  '.yml',
  '.yaml',
  '.html',
  '.js',
  '.ts',
];

const isTextFile = (file: File) => {
  if (file.type.startsWith('text/') || file.type === 'application/json' || file.type === 'application/xml') {
    return true;
  }
  const lower = file.name.toLowerCase();
  return TEXT_EXTENSIONS.some((ext) => lower.endsWith(ext));
};

const sanitizeFileName = (name: string) => name.trim().slice(0, 95);

const formatBytes = (content?: string): string => {
  if (!content) return '0 B';
  const bytes = new Blob([content]).size;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getFileTypeTag = (item: AdminFileItem): string => {
  if (item.type === 'folder') return '<DIR>';
  if (item.isEnigma) return 'ENIGMA';
  if (item.content?.startsWith('[IMAGE_DATA]')) return 'IMG';
  const ext = item.name.includes('.') ? item.name.split('.').pop()?.toUpperCase() : '';
  return ext ? ext.slice(0, 6) : 'ARQ';
};

const formatDateShort = (value: any): string => {
  if (!value) return '--/--/--';
  try {
    const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
    if (Number.isNaN(date.getTime())) return '--/--/--';
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = String(date.getFullYear()).slice(-2);
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${d}/${m}/${y} ${hh}:${mm}`;
  } catch {
    return '--/--/--';
  }
};

const readFileAsText = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler arquivo de texto'));
    reader.readAsText(file, 'UTF-8');
  });

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler arquivo'));
    reader.readAsDataURL(file);
  });

const compressImageDataUrl = (dataUrl: string, maxDim = 1280, quality = 0.82): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas indisponível'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Falha ao decodificar imagem'));
    img.src = dataUrl;
  });

export const processUploadFile = async (
  file: File
): Promise<{ content: string; isImage: boolean; compressed: boolean }> => {
  if (file.type.startsWith('image/')) {
    let dataUrl = await readFileAsDataUrl(file);
    let compressed = false;

    if (dataUrl.length > 550_000) {
      dataUrl = await compressImageDataUrl(dataUrl, 1280, 0.82);
      compressed = true;
    }
    if (dataUrl.length > MAX_FIRESTORE_CONTENT_CHARS) {
      dataUrl = await compressImageDataUrl(dataUrl, 960, 0.65);
      compressed = true;
    }
    if (dataUrl.length > MAX_FIRESTORE_CONTENT_CHARS) {
      dataUrl = await compressImageDataUrl(dataUrl, 720, 0.52);
      compressed = true;
    }
    if (dataUrl.length > MAX_FIRESTORE_CONTENT_CHARS) {
      throw new Error(`Imagem "${file.name}" excede o limite de armazenamento após compressão.`);
    }

    return { content: `[IMAGE_DATA]${dataUrl}`, isImage: true, compressed };
  }

  if (isTextFile(file)) {
    const text = await readFileAsText(file);
    if (text.length > MAX_FIRESTORE_CONTENT_CHARS) {
      throw new Error(`Arquivo de texto "${file.name}" excede o limite de 700KB.`);
    }
    return { content: text, isImage: false, compressed: false };
  }

  const dataUrl = await readFileAsDataUrl(file);
  if (dataUrl.length > MAX_FIRESTORE_CONTENT_CHARS) {
    throw new Error(`Arquivo "${file.name}" excede o limite de ~500KB para envio direto.`);
  }
  return { content: dataUrl, isImage: false, compressed: false };
};

export const AdminFileManager: React.FC<AdminFileManagerProps> = ({
  files,
  templates,
  userId,
  onLog,
}) => {
  const [browseFolderId, setBrowseFolderId] = useState<string>('root');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({ root: true });
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [status, setStatus] = useState<StatusState>(null);

  // Direct upload options (compact strip)
  const [showUploadOptions, setShowUploadOptions] = useState(false);
  const [uploadPassword, setUploadPassword] = useState('');
  const [uploadPasswordHint, setUploadPasswordHint] = useState('');
  const [uploadCustomName, setUploadCustomName] = useState('');

  // Quick create modal/panel
  const [createMode, setCreateMode] = useState<'none' | 'folder' | 'text'>('none');
  const [newName, setNewName] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordHint, setNewPasswordHint] = useState('');
  const [newIsEnigma, setNewIsEnigma] = useState(false);
  const [newEnigmaSolution, setNewEnigmaSolution] = useState('');
  const [newEnigmaStage, setNewEnigmaStage] = useState('');
  const [newEnigmaHint, setNewEnigmaHint] = useState('');
  const [newEnigmaNextMessage, setNewEnigmaNextMessage] = useState('');

  // Inspector / Edit / Delete
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editParentId, setEditParentId] = useState('root');
  const [editContent, setEditContent] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editPasswordHint, setEditPasswordHint] = useState('');
  const [editIsEnigma, setEditIsEnigma] = useState(false);
  const [editEnigmaSolution, setEditEnigmaSolution] = useState('');
  const [editEnigmaStage, setEditEnigmaStage] = useState('');
  const [editEnigmaHint, setEditEnigmaHint] = useState('');
  const [editEnigmaNextMessage, setEditEnigmaNextMessage] = useState('');
  const [editStamp, setEditStamp] = useState<FileStamp>('none');
  const [editAudio, setEditAudio] = useState<AudioAssetRef | null>(null);
  const [activeAudioPreviewId, setActiveAudioPreviewId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchTargetFolderId, setBatchTargetFolderId] = useState<string>('root');
  const [isBatchBusy, setIsBatchBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const folderMap = useMemo(() => {
    const map = new Map<string, AdminFileItem>();
    files.filter((f) => f.type === 'folder').forEach((f) => map.set(f.id, f));
    return map;
  }, [files]);

  const allFolders = useMemo(
    () => files.filter((f) => f.type === 'folder').sort((a, b) => a.name.localeCompare(b.name)),
    [files]
  );

  const getDosPath = (folderId: string): string => {
    if (folderId === 'root') return 'C:\\PSI';
    const parts: string[] = [];
    let current = folderMap.get(folderId);
    const seen = new Set<string>();
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      parts.unshift(current.name.toUpperCase());
      current = current.parentId !== 'root' ? folderMap.get(current.parentId) : undefined;
    }
    return 'C:\\PSI\\' + parts.join('\\');
  };

  const getFolderPathSlash = (folderId: string): string => {
    if (folderId === 'root') return '/';
    const parts: string[] = [];
    let current = folderMap.get(folderId);
    const seen = new Set<string>();
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      parts.unshift(current.name);
      current = current.parentId !== 'root' ? folderMap.get(current.parentId) : undefined;
    }
    return '/' + parts.join('/');
  };

  const currentFolderParentId = useMemo(() => {
    if (browseFolderId === 'root') return null;
    return folderMap.get(browseFolderId)?.parentId || 'root';
  }, [browseFolderId, folderMap]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? files.filter((f) => f.name.toLowerCase().includes(q))
      : files.filter((f) => f.parentId === browseFolderId);

    return base
      .filter((f) => {
        if (filterMode === 'folders') return f.type === 'folder';
        if (filterMode === 'files') return f.type === 'file';
        if (filterMode === 'enigmas') return Boolean(f.isEnigma);
        if (filterMode === 'locked') return Boolean(f.password);
        return true;
      })
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [files, browseFolderId, searchQuery, filterMode]);

  const selectedItem = useMemo(
    () => files.find((f) => f.id === selectedItemId) || null,
    [files, selectedItemId]
  );

  const stats = useMemo(
    () => ({
      totalFiles: files.filter((f) => f.type === 'file').length,
      totalFolders: files.filter((f) => f.type === 'folder').length,
      totalEnigmas: files.filter((f) => f.isEnigma).length,
      totalLocked: files.filter((f) => Boolean(f.password)).length,
    }),
    [files]
  );

  const report = (text: string, type: 'success' | 'error' | 'info') => {
    setStatus({ text, type });
    onLog?.(`SISTEMA: ${text}`, type === 'info' ? 'output' : type);
  };

  const isDescendantFolder = (possibleDescendantId: string, ancestorId: string): boolean => {
    let curr = folderMap.get(possibleDescendantId);
    const seen = new Set<string>();
    while (curr && !seen.has(curr.id)) {
      if (curr.id === ancestorId) return true;
      seen.add(curr.id);
      curr = curr.parentId !== 'root' ? folderMap.get(curr.parentId) : undefined;
    }
    return false;
  };

  const navigateToFolder = (folderId: string) => {
    setBrowseFolderId(folderId);
    setSelectedItemId(null);
    setEditingItemId(null);
    setConfirmDeleteId(null);
    setSearchQuery('');
    setExpandedFolders((prev) => ({ ...prev, [folderId]: true }));
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const list = Array.from(fileList);
    if (list.length === 0) return;

    setIsUploading(true);
    let successCount = 0;
    const errors: string[] = [];
    let compressedCount = 0;
    let lastCreatedName = '';

    for (const file of list) {
      try {
        const { content, compressed } = await processUploadFile(file);
        if (compressed) compressedCount++;

        const chosenName =
          list.length === 1 && uploadCustomName.trim()
            ? sanitizeFileName(uploadCustomName)
            : sanitizeFileName(file.name);

        if (!chosenName) throw new Error('Nome de arquivo inválido.');

        const payload: Record<string, any> = {
          name: chosenName,
          type: 'file',
          content,
          parentId: browseFolderId,
          ownerId: userId,
          createdAt: serverTimestamp(),
        };
        if (uploadPassword.trim()) {
          payload.password = uploadPassword.trim();
          if (uploadPasswordHint.trim()) {
            payload.passwordHint = uploadPasswordHint.trim();
          }
        }

        await addDoc(collection(db, 'files'), payload);
        lastCreatedName = chosenName;
        successCount++;
      } catch (err: any) {
        errors.push(err?.message || `Erro ao enviar "${file.name}".`);
      }
    }

    setIsUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';

    if (successCount > 0) {
      setUploadCustomName('');
      const compNote = compressedCount > 0 ? ` (${compressedCount} imagem otimizada)` : '';
      const errNote = errors.length > 0 ? ` | ${errors.length} falha(s)` : '';
      const msg =
        successCount === 1
          ? `Arquivo "${lastCreatedName}" enviado para ${getDosPath(browseFolderId)}${compNote}.`
          : `${successCount} arquivo(s) enviado(s) para ${getDosPath(browseFolderId)}${compNote}${errNote}.`;
      report(msg, errors.length > 0 ? 'info' : 'success');
    } else if (errors.length > 0) {
      report(errors[0], 'error');
    }
  };

  const resetCreateForm = () => {
    setCreateMode('none');
    setNewName('');
    setNewContent('');
    setNewPassword('');
    setNewPasswordHint('');
    setNewIsEnigma(false);
    setNewEnigmaSolution('');
    setNewEnigmaStage('');
    setNewEnigmaHint('');
    setNewEnigmaNextMessage('');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = sanitizeFileName(newName);
    if (!cleanedName) {
      report('Informe um nome válido.', 'error');
      return;
    }

    const exists = files.some(
      (f) => f.parentId === browseFolderId && f.name.toLowerCase() === cleanedName.toLowerCase()
    );
    if (exists) {
      report(`Já existe "${cleanedName}" nesta pasta.`, 'error');
      return;
    }

    if (createMode === 'text' && newIsEnigma && !newEnigmaSolution.trim()) {
      report('Informe a solução do enigma antes de salvar.', 'error');
      return;
    }

    try {
      const payload: Record<string, any> = {
        name: cleanedName,
        type: createMode === 'folder' ? 'folder' : 'file',
        parentId: browseFolderId,
        ownerId: userId,
        createdAt: serverTimestamp(),
      };
      if (createMode === 'text') payload.content = newContent;
      if (newPassword.trim()) {
        payload.password = newPassword.trim();
        if (newPasswordHint.trim()) payload.passwordHint = newPasswordHint.trim();
      }
      if (createMode === 'text' && newIsEnigma) {
        payload.isEnigma = true;
        payload.enigmaSolution = newEnigmaSolution.trim();
        const stageNum = Number.parseInt(newEnigmaStage, 10);
        payload.enigmaStage = Number.isFinite(stageNum) && stageNum > 0 ? stageNum : null;
        payload.enigmaHint = newEnigmaHint.trim() || null;
        payload.enigmaNextMessage = newEnigmaNextMessage.trim() || null;
      }

      const ref = await addDoc(collection(db, 'files'), payload);
      if (createMode === 'folder') {
        setExpandedFolders((prev) => ({ ...prev, [browseFolderId]: true, [ref.id]: true }));
      } else {
        setSelectedItemId(ref.id);
      }
      report(
        `${createMode === 'folder' ? 'Pasta' : 'Arquivo'} "${cleanedName}" criado em ${getDosPath(browseFolderId)}.`,
        'success'
      );
      resetCreateForm();
    } catch (err: any) {
      report(err?.message || 'Erro ao criar item.', 'error');
    }
  };

  const startEditing = (item: AdminFileItem) => {
    setSelectedItemId(item.id);
    setEditingItemId(item.id);
    setEditName(item.name);
    setEditParentId(item.parentId);
    setEditContent(item.content || '');
    setEditPassword(item.password || '');
    setEditPasswordHint(item.passwordHint || '');
    setEditIsEnigma(Boolean(item.isEnigma));
    setEditEnigmaSolution(item.enigmaSolution || '');
    setEditEnigmaStage(typeof item.enigmaStage === 'number' ? String(item.enigmaStage) : '');
    setEditEnigmaHint(item.enigmaHint || '');
    setEditEnigmaNextMessage(item.enigmaNextMessage || '');
    setEditStamp(item.stamp && item.stamp !== 'none' ? item.stamp : 'none');
    setEditAudio(item.audio || null);
    if (activeAudioPreviewId) {
      stopActiveRadio();
      setActiveAudioPreviewId(null);
    }
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (item: AdminFileItem) => {
    const cleanedName = sanitizeFileName(editName);
    if (!cleanedName) {
      report('O nome não pode ficar vazio.', 'error');
      return;
    }
    if (item.type === 'folder' && (editParentId === item.id || isDescendantFolder(editParentId, item.id))) {
      report('Não é possível mover uma pasta para dentro dela mesma.', 'error');
      return;
    }
    if (item.type === 'file' && editIsEnigma && !editEnigmaSolution.trim()) {
      report('Defina a solução do enigma.', 'error');
      return;
    }

    try {
      const updates: Record<string, any> = {
        name: cleanedName,
        parentId: editParentId,
        password: editPassword.trim() || null,
        passwordHint: editPassword.trim() ? editPasswordHint.trim() || null : null,
      };
      if (item.type === 'file') {
        if (!item.content?.startsWith('[IMAGE_DATA]')) {
          updates.content = editContent;
        }
        const stageNum = Number.parseInt(editEnigmaStage, 10);
        updates.isEnigma = editIsEnigma;
        updates.enigmaSolution = editIsEnigma ? editEnigmaSolution.trim() : null;
        updates.enigmaStage = editIsEnigma && Number.isFinite(stageNum) && stageNum > 0 ? stageNum : null;
        updates.enigmaHint = editIsEnigma ? editEnigmaHint.trim() || null : null;
        updates.enigmaNextMessage = editIsEnigma ? editEnigmaNextMessage.trim() || null : null;
        updates.stamp = editStamp && editStamp !== 'none' ? editStamp : null;
        updates.audio = editAudio || null;
      }

      await updateDoc(doc(db, 'files', item.id), updates);
      if (activeAudioPreviewId) {
        stopActiveRadio();
        setActiveAudioPreviewId(null);
      }
      setEditingItemId(null);
      report(`"${cleanedName}" atualizado.`, 'success');
    } catch (err: any) {
      report(err?.message || 'Erro ao salvar alterações.', 'error');
    }
  };

  const collectDescendants = (folderId: string): string[] => {
    const result: string[] = [];
    const children = files.filter((f) => f.parentId === folderId);
    for (const child of children) {
      result.push(child.id);
      if (child.type === 'folder') result.push(...collectDescendants(child.id));
    }
    return result;
  };

  const handleDeleteItem = async (item: AdminFileItem) => {
    try {
      const toDeleteIds = item.type === 'folder' ? [...collectDescendants(item.id), item.id] : [item.id];
      for (const id of toDeleteIds) {
        const target = files.find((f) => f.id === id);
        if (target?.audio?.sourceType === 'upload' && target.audio.assetId) {
          void deleteAudioAsset(target.audio.assetId);
        }
        await deleteDoc(doc(db, 'files', id));
      }
      if (activeAudioPreviewId) {
        stopActiveRadio();
        setActiveAudioPreviewId(null);
      }
      if (selectedItemId && toDeleteIds.includes(selectedItemId)) setSelectedItemId(null);
      if (editingItemId && toDeleteIds.includes(editingItemId)) setEditingItemId(null);
      if (toDeleteIds.includes(browseFolderId)) setBrowseFolderId('root');
      setConfirmDeleteId(null);
      report(
        item.type === 'folder' && toDeleteIds.length > 1
          ? `Pasta "${item.name}" e ${toDeleteIds.length - 1} item(ns) removidos.`
          : `"${item.name}" excluído.`,
        'success'
      );
    } catch (err: any) {
      report(err?.message || 'Erro ao excluir item.', 'error');
    }
  };

  const toggleBatchSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const makeCopyName = (originalName: string, parentId: string): string => {
    const existing = new Set(
      files.filter((f) => f.parentId === parentId).map((f) => f.name.toLowerCase())
    );
    const dotIndex = originalName.lastIndexOf('.');
    const hasExt = dotIndex > 0;
    const base = hasExt ? originalName.slice(0, dotIndex) : originalName;
    const ext = hasExt ? originalName.slice(dotIndex) : '';
    let candidate = `${base}_copia${ext}`;
    let counter = 2;
    while (existing.has(candidate.toLowerCase())) {
      candidate = `${base}_copia${counter}${ext}`;
      counter++;
    }
    return sanitizeFileName(candidate);
  };

  const handleDuplicateItem = async (item: AdminFileItem) => {
    try {
      const newNameCandidate = makeCopyName(item.name, item.parentId);
      const payload: Record<string, any> = {
        name: newNameCandidate,
        type: item.type,
        parentId: item.parentId,
        ownerId: userId,
        createdAt: serverTimestamp(),
      };
      if (item.type === 'file') payload.content = item.content || '';
      if (item.password) payload.password = item.password;
      if (item.passwordHint) payload.passwordHint = item.passwordHint;
      if (item.isEnigma) {
        payload.isEnigma = true;
        payload.enigmaSolution = item.enigmaSolution || '';
        if (typeof item.enigmaStage === 'number') payload.enigmaStage = item.enigmaStage;
        if (item.enigmaHint) payload.enigmaHint = item.enigmaHint;
        if (item.enigmaNextMessage) payload.enigmaNextMessage = item.enigmaNextMessage;
      }
      if (item.stamp && item.stamp !== 'none') {
        payload.stamp = item.stamp;
      }
      if (item.audio?.sourceType === 'url') {
        payload.audio = item.audio;
      }

      const ref = await addDoc(collection(db, 'files'), payload);
      setSelectedItemId(ref.id);
      report(`"${item.name}" duplicado como "${newNameCandidate}".`, 'success');
    } catch (err: any) {
      report(err?.message || 'Erro ao duplicar item.', 'error');
    }
  };

  const handleBatchMove = async () => {
    if (selectedIds.length === 0) return;
    setIsBatchBusy(true);
    let moved = 0;
    let skipped = 0;
    try {
      for (const id of selectedIds) {
        const item = files.find((f) => f.id === id);
        if (!item) continue;
        if (item.parentId === batchTargetFolderId) {
          skipped++;
          continue;
        }
        if (
          item.type === 'folder' &&
          (batchTargetFolderId === item.id || isDescendantFolder(batchTargetFolderId, item.id))
        ) {
          skipped++;
          continue;
        }
        await updateDoc(doc(db, 'files', item.id), { parentId: batchTargetFolderId });
        moved++;
      }
      setSelectedIds([]);
      const destLabel = getDosPath(batchTargetFolderId);
      report(
        `${moved} item(ns) movido(s) para ${destLabel}${skipped > 0 ? ` (${skipped} ignorado(s))` : ''}.`,
        moved > 0 ? 'success' : 'info'
      );
    } catch (err: any) {
      report(err?.message || 'Erro ao mover itens em lote.', 'error');
    } finally {
      setIsBatchBusy(false);
    }
  };

  const handleBatchDuplicate = async () => {
    if (selectedIds.length === 0) return;
    setIsBatchBusy(true);
    let count = 0;
    try {
      for (const id of selectedIds) {
        const item = files.find((f) => f.id === id);
        if (!item || item.type === 'folder') continue;
        await handleDuplicateItem(item);
        count++;
      }
      setSelectedIds([]);
      if (count === 0) {
        report('Selecione ao menos um arquivo para duplicar em lote.', 'info');
      }
    } finally {
      setIsBatchBusy(false);
    }
  };

  const handleDownloadFile = (item: AdminFileItem) => {
    if (item.type !== 'file') return;
    const raw = item.content || '';
    const link = document.createElement('a');
    if (raw.startsWith('[IMAGE_DATA]')) {
      link.href = raw.replace('[IMAGE_DATA]', '');
    } else if (raw.startsWith('data:')) {
      link.href = raw;
    } else {
      const blob = new Blob([raw], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = item.name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return;
    }
    link.download = item.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderTree = (parentId: string, depth: number) => {
    const children = files
      .filter((f) => f.type === 'folder' && f.parentId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name));

    return children.map((folder) => {
      const hasSubfolders = files.some((f) => f.type === 'folder' && f.parentId === folder.id);
      const isExpanded = Boolean(expandedFolders[folder.id]);
      const isActive = browseFolderId === folder.id;
      const itemCount = files.filter((f) => f.parentId === folder.id).length;

      return (
        <div key={folder.id}>
          <div
            className={`flex items-center gap-1 pr-2 py-1 text-[10px] font-mono cursor-pointer transition-colors border-l-2 ${
              isActive
                ? 'bg-amber-500 text-black font-bold border-amber-200'
                : 'border-transparent text-amber-300/85 hover:bg-amber-950/50 hover:text-amber-200'
            }`}
            style={{ paddingLeft: `${Math.min(depth * 12 + 6, 48)}px` }}
            onClick={() => navigateToFolder(folder.id)}
          >
            {hasSubfolders ? (
              <button
                type="button"
                aria-label={isExpanded ? 'Recolher pasta' : 'Expandir pasta'}
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedFolders((prev) => ({ ...prev, [folder.id]: !prev[folder.id] }));
                }}
                className="shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
              >
                {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              </button>
            ) : (
              <span className="w-3 shrink-0" />
            )}
            {isActive || isExpanded ? (
              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Folder className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate flex-1">{folder.name}</span>
            <span className={`text-[8px] shrink-0 ${isActive ? 'text-black/70' : 'text-amber-500/50'}`}>
              ({itemCount})
            </span>
          </div>
          {hasSubfolders && isExpanded && renderTree(folder.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <div className="lg:col-span-3 border-2 border-amber-700/70 bg-[#0b0906] font-mono text-amber-200 flex flex-col overflow-hidden">
      {/* Hidden Direct File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        accept="image/*,text/*,.txt,.md,.json,.csv,.log,.enigma,.xml,.ini,.cfg,.yml,.yaml,.html,.js,.ts"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleUploadFiles(e.target.files);
          }
        }}
      />

      {/* Classic DOS Window Title Bar */}
      <div className="bg-amber-600 text-[#120c02] px-3 py-1.5 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-black uppercase tracking-widest border-b-2 border-amber-800">
        <div className="flex items-center gap-2 min-w-0">
          <HardDrive className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">EXPLORADOR DE ARQUIVOS — {getDosPath(browseFolderId)}</span>
        </div>
        <span className="hidden sm:inline text-[9px] font-bold opacity-80 shrink-0">
          {stats.totalFolders} DIR // {stats.totalFiles} ARQ // {stats.totalLocked} BLOQ
        </span>
      </div>

      {/* Classic Toolbar Strip */}
      <div className="bg-[#17120b] border-b border-amber-800/70 px-2.5 py-2 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={browseFolderId === 'root'}
          onClick={() => navigateToFolder(currentFolderParentId || 'root')}
          className="px-2.5 py-1.5 border border-amber-700/70 bg-black/60 text-amber-300 hover:bg-amber-500 hover:text-black disabled:opacity-30 disabled:cursor-not-allowed text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
        >
          <ArrowUp className="w-3 h-3" /> Subir
        </button>

        <button
          type="button"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="px-3 py-1.5 border border-amber-300 bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-50 text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Upload className={`w-3.5 h-3.5 ${isUploading ? 'animate-bounce' : ''}`} />
          {isUploading ? 'Enviando...' : 'Enviar Arquivo(s)'}
        </button>

        <button
          type="button"
          onClick={() => {
            if (createMode === 'folder') resetCreateForm();
            else {
              resetCreateForm();
              setCreateMode('folder');
            }
          }}
          className={`px-2.5 py-1.5 border text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
            createMode === 'folder'
              ? 'bg-amber-400 text-black border-amber-200'
              : 'border-amber-700/70 bg-black/60 text-amber-300 hover:bg-amber-900/50'
          }`}
        >
          <FolderPlus className="w-3 h-3" /> Nova Pasta
        </button>

        <button
          type="button"
          onClick={() => {
            if (createMode === 'text') resetCreateForm();
            else {
              resetCreateForm();
              setCreateMode('text');
            }
          }}
          className={`px-2.5 py-1.5 border text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
            createMode === 'text'
              ? 'bg-amber-400 text-black border-amber-200'
              : 'border-amber-700/70 bg-black/60 text-amber-300 hover:bg-amber-900/50'
          }`}
        >
          <FilePlus className="w-3 h-3" /> Novo Texto
        </button>

        <button
          type="button"
          onClick={() => setShowUploadOptions((prev) => !prev)}
          className={`px-2.5 py-1.5 border text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
            showUploadOptions
              ? 'bg-amber-900/70 text-amber-100 border-amber-500'
              : 'border-amber-800/70 bg-black/40 text-amber-400/80 hover:border-amber-500'
          }`}
        >
          <Lock className="w-3 h-3" /> Opções de Envio
        </button>

        <button
          type="button"
          onClick={() => {
            setSearchQuery('');
            setFilterMode('all');
            setStatus(null);
          }}
          title="Limpar filtros"
          className="px-2 py-1.5 border border-amber-800/70 bg-black/40 text-amber-400/80 hover:bg-amber-900/40 text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors ml-auto"
        >
          <RefreshCw className="w-3 h-3" /> Atualizar
        </button>
      </div>

      {/* Optional compact upload options */}
      {showUploadOptions && (
        <div className="bg-[#120e08] border-b border-amber-800/60 px-3 py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[10px]">
          <div className="flex items-center gap-2">
            <label className="text-[9px] uppercase tracking-wider text-amber-400/70 shrink-0">Nome (1 arq.):</label>
            <input
              type="text"
              value={uploadCustomName}
              onChange={(e) => setUploadCustomName(e.target.value)}
              placeholder="Manter nome original"
              className="flex-1 bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[9px] uppercase tracking-wider text-amber-400/70 shrink-0">Senha:</label>
            <input
              type="text"
              value={uploadPassword}
              onChange={(e) => setUploadPassword(e.target.value)}
              placeholder="Livre se ficar vazio"
              className="flex-1 bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[9px] uppercase tracking-wider text-amber-400/70 shrink-0">Dica senha:</label>
            <input
              type="text"
              value={uploadPasswordHint}
              onChange={(e) => setUploadPasswordHint(e.target.value)}
              placeholder="Opcional"
              className="flex-1 bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
            />
          </div>
        </div>
      )}

      {/* Address & Search Bar */}
      <div className="bg-black/70 border-b border-amber-900/70 px-2.5 py-2 flex flex-col md:flex-row md:items-center gap-2">
        <div className="flex items-center gap-1.5 flex-1 min-w-0 bg-[#0d0a06] border border-amber-800/70 px-2 py-1">
          <span className="text-[9px] uppercase text-amber-500/70 font-bold shrink-0">CAMINHO:</span>
          <span className="text-[10px] text-amber-200 font-bold truncate">{getDosPath(browseFolderId)}</span>
          <span className="hidden sm:inline text-[9px] text-amber-600/70 ml-auto shrink-0">
            ({getFolderPathSlash(browseFolderId)})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 sm:flex-none">
            <Search className="w-3 h-3 text-amber-600 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Localizar..."
              className="w-full sm:w-40 bg-black border border-amber-800/80 pl-6 pr-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
            />
          </div>
          {(
            [
              ['all', 'Todos'],
              ['folders', 'Pastas'],
              ['files', 'Arq.'],
              ['enigmas', 'Enigmas'],
              ['locked', 'Bloq.'],
            ] as Array<[FilterMode, string]>
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterMode(mode)}
              className={`px-2 py-1 text-[8px] font-bold uppercase border cursor-pointer transition-colors ${
                filterMode === mode
                  ? 'bg-amber-500 text-black border-amber-300'
                  : 'border-amber-900/70 text-amber-500/80 hover:border-amber-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Status notification */}
      {status && (
        <div
          className={`flex items-center justify-between gap-2 px-3 py-1.5 text-[10px] font-bold border-b ${
            status.type === 'success'
              ? 'bg-green-950/60 border-green-700 text-green-300'
              : status.type === 'error'
              ? 'bg-red-950/60 border-red-700 text-red-300'
              : 'bg-amber-950/60 border-amber-700 text-amber-200'
          }`}
        >
          <span className="truncate">{status.text}</span>
          <button type="button" onClick={() => setStatus(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Quick Create Form (Folder or Text File) */}
      {createMode !== 'none' && (
        <form onSubmit={handleCreateSubmit} className="bg-[#141009] border-b-2 border-amber-600/80 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
              {createMode === 'folder' ? '[ NOVA PASTA ]' : '[ NOVO ARQUIVO DE TEXTO ]'} em {getDosPath(browseFolderId)}
            </div>
            <button type="button" onClick={resetCreateForm} className="text-amber-500 hover:text-amber-200 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="text-[8px] uppercase font-bold text-amber-400/70">Nome</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={createMode === 'folder' ? 'Ex: SETOR_02' : 'Ex: relatorio.txt'}
                className="w-full bg-black border border-amber-800 px-2.5 py-1.5 text-[11px] outline-none focus:border-amber-400 text-amber-200"
                autoFocus
              />
            </div>
            <div className="space-y-1">
              <label className="text-[8px] uppercase font-bold text-amber-400/70">Senha (opcional)</label>
              <input
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Deixe vazio para livre"
                className="w-full bg-black border border-amber-800 px-2.5 py-1.5 text-[11px] outline-none focus:border-amber-400 text-amber-200"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[8px] uppercase font-bold text-amber-400/70">Dica da senha (opcional)</label>
              <input
                type="text"
                value={newPasswordHint}
                onChange={(e) => setNewPasswordHint(e.target.value)}
                placeholder="Ex: Número no log de erro"
                className="w-full bg-black border border-amber-800 px-2.5 py-1.5 text-[11px] outline-none focus:border-amber-400 text-amber-200"
              />
            </div>
          </div>

          {createMode === 'text' && (
            <>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[8px] uppercase font-bold text-amber-400/70">Conteúdo</label>
                  <div className="flex flex-wrap gap-1">
                    {Object.keys(templates).map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() => setNewContent(templates[tpl])}
                        className="text-[8px] px-1.5 py-0.5 border border-amber-800 text-amber-400 hover:bg-amber-500 hover:text-black uppercase cursor-pointer"
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  rows={4}
                  placeholder="Digite o conteúdo..."
                  className="w-full bg-black border border-amber-800 p-2 text-[11px] outline-none focus:border-amber-400 text-green-300 font-mono resize-y"
                />
              </div>

              <div className="border border-purple-900/50 bg-purple-950/15 p-2.5 space-y-2">
                <label className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider text-purple-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newIsEnigma}
                    onChange={(e) => setNewIsEnigma(e.target.checked)}
                    className="accent-purple-500"
                  />
                  <Sparkles className="w-3 h-3 text-purple-400" /> Marcar este arquivo como enigma do ARG
                </label>
                {newIsEnigma && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <label className="text-[8px] uppercase text-purple-300/70">Etapa (nº)</label>
                      <input
                        type="number"
                        min={1}
                        value={newEnigmaStage}
                        onChange={(e) => setNewEnigmaStage(e.target.value)}
                        placeholder="Ex: 2"
                        className="w-full bg-black border border-purple-900 px-2 py-1 text-[10px] text-purple-200 outline-none focus:border-purple-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] uppercase text-purple-300/70">Solução</label>
                      <input
                        type="text"
                        value={newEnigmaSolution}
                        onChange={(e) => setNewEnigmaSolution(e.target.value)}
                        placeholder="Resposta correta"
                        className="w-full bg-black border border-purple-900 px-2 py-1 text-[10px] text-purple-200 outline-none focus:border-purple-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] uppercase text-purple-300/70">Dica (comando &quot;dica&quot;)</label>
                      <input
                        type="text"
                        value={newEnigmaHint}
                        onChange={(e) => setNewEnigmaHint(e.target.value)}
                        placeholder="Pista opcional"
                        className="w-full bg-black border border-purple-900 px-2 py-1 text-[10px] text-purple-200 outline-none focus:border-purple-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] uppercase text-purple-300/70">Mensagem ao acertar</label>
                      <input
                        type="text"
                        value={newEnigmaNextMessage}
                        onChange={(e) => setNewEnigmaNextMessage(e.target.value)}
                        placeholder="Próximo passo"
                        className="w-full bg-black border border-purple-900 px-2 py-1 text-[10px] text-purple-200 outline-none focus:border-purple-400"
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetCreateForm}
              className="px-3 py-1 border border-amber-800 text-amber-400 text-[9px] font-bold uppercase cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1 bg-amber-500 text-black text-[9px] font-black uppercase hover:bg-amber-400 flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Salvar
            </button>
          </div>
        </form>
      )}

      {/* Split-Pane Vintage File Explorer Body */}
      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] min-h-[340px]">
        {/* Left Pane: Classic Folder Tree */}
        <div className="border-b md:border-b-0 md:border-r-2 border-amber-800/70 bg-[#0d0a06] flex flex-col">
          <div className="px-2.5 py-1 bg-amber-950/50 border-b border-amber-800/60 text-[9px] font-bold uppercase tracking-widest text-amber-400">
            Árvore de Pastas
          </div>
          <div className="flex-1 overflow-y-auto custom-scrollbar py-1 max-h-[180px] md:max-h-[360px]">
            <div
              onClick={() => navigateToFolder('root')}
              className={`flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold cursor-pointer border-l-2 transition-colors ${
                browseFolderId === 'root'
                  ? 'bg-amber-500 text-black border-amber-200'
                  : 'border-transparent text-amber-300 hover:bg-amber-950/50'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate flex-1">C:\PSI</span>
              <span className={`text-[8px] ${browseFolderId === 'root' ? 'text-black/70' : 'text-amber-500/50'}`}>
                ({files.filter((f) => f.parentId === 'root').length})
              </span>
            </div>
            {renderTree('root', 1)}
          </div>
        </div>

        {/* Right Pane: Classic Table + Direct Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDragging(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) {
              handleUploadFiles(e.dataTransfer.files);
            }
          }}
          className={`flex flex-col relative bg-black/50 transition-colors ${
            isDragging ? 'ring-2 ring-inset ring-amber-400 bg-amber-950/25' : ''
          }`}
        >
          {/* Drop Overlay */}
          {isDragging && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80 border-2 border-dashed border-amber-400 pointer-events-none p-4 text-center">
              <Upload className="w-8 h-8 text-amber-400 mb-2 animate-bounce" />
              <div className="text-xs font-black text-amber-300 uppercase tracking-widest">
                Solte para enviar diretamente
              </div>
              <div className="text-[10px] text-amber-500/80 mt-1">
                Destino: {getDosPath(browseFolderId)}
              </div>
            </div>
          )}

          {/* Batch action bar (shown when 1+ items checked) */}
          {selectedIds.length > 0 && (
            <div className="bg-amber-900/35 border-b border-amber-500/70 px-2.5 py-2 flex flex-wrap items-center gap-2 text-[9px] text-amber-200">
              <span className="font-black uppercase tracking-wider shrink-0">
                {selectedIds.length} selecionado(s)
              </span>
              <div className="flex items-center gap-1.5 flex-1 min-w-[190px]">
                <FolderInput className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <select
                  value={batchTargetFolderId}
                  onChange={(e) => setBatchTargetFolderId(e.target.value)}
                  className="bg-black border border-amber-700 px-2 py-1 text-[9px] text-amber-200 outline-none focus:border-amber-400 max-w-[190px] flex-1"
                >
                  <option value="root">C:\PSI (raiz)</option>
                  {allFolders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {getDosPath(folder.id)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isBatchBusy}
                  onClick={handleBatchMove}
                  className="px-2 py-1 bg-amber-500 text-black font-black uppercase tracking-wider hover:bg-amber-400 cursor-pointer disabled:opacity-50"
                >
                  Mover
                </button>
              </div>
              <button
                type="button"
                disabled={isBatchBusy}
                onClick={handleBatchDuplicate}
                className="px-2 py-1 border border-amber-600 text-amber-200 hover:bg-amber-800/40 font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer disabled:opacity-50"
                title="Duplicar arquivos selecionados"
              >
                <Copy className="w-3 h-3" /> Duplicar
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-1 border border-amber-900 text-amber-400 hover:text-amber-200 uppercase cursor-pointer"
              >
                Limpar
              </button>
            </div>
          )}

          {/* Classic Column Header */}
          <div className="grid grid-cols-[24px_1fr_60px_62px_90px] sm:grid-cols-[26px_1fr_70px_72px_66px_118px] items-center px-2.5 py-1 bg-amber-950/50 border-b border-amber-800/60 text-[9px] font-bold uppercase tracking-wider text-amber-400">
            <input
              type="checkbox"
              aria-label="Selecionar todos"
              checked={visibleItems.length > 0 && visibleItems.every((it) => selectedIds.includes(it.id))}
              onChange={(e) => {
                if (e.target.checked) {
                  setSelectedIds(visibleItems.map((it) => it.id));
                } else {
                  setSelectedIds([]);
                }
              }}
              className="accent-amber-500 cursor-pointer"
            />
            <span>Nome</span>
            <span>Tipo</span>
            <span className="hidden sm:inline text-right">Tamanho</span>
            <span className="text-center">Acesso</span>
            <span className="text-right">Ações</span>
          </div>

          {/* Rows */}
          <div className="flex-1 overflow-y-auto custom-scrollbar max-h-[340px] divide-y divide-amber-950/60">
            {/* Classic ".." parent row */}
            {!searchQuery.trim() && browseFolderId !== 'root' && (
              <div
                onClick={() => navigateToFolder(currentFolderParentId || 'root')}
                className="grid grid-cols-[1fr_62px_68px_90px] sm:grid-cols-[1fr_72px_74px_66px_118px] items-center px-2.5 py-1.5 text-[10px] text-amber-400/80 hover:bg-amber-950/40 cursor-pointer"
              >
                <span className="flex items-center gap-2 font-bold">
                  <ArrowUp className="w-3.5 h-3.5" /> ..
                </span>
                <span className="text-[9px] opacity-70">&lt;DIR&gt;</span>
                <span className="hidden sm:inline text-right opacity-40">—</span>
                <span className="text-center opacity-40">—</span>
                <span className="text-right text-[8px] opacity-50">SUBIR</span>
              </div>
            )}

            {visibleItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-4 text-center space-y-2">
                <Upload className="w-6 h-6 text-amber-700" />
                <div className="text-[10px] uppercase tracking-widest text-amber-500/60">
                  Diretório vazio
                </div>
                <div className="text-[9px] text-amber-600/70">
                  Arraste arquivos do computador para cá ou clique em &quot;Enviar Arquivo(s)&quot;.
                </div>
              </div>
            ) : (
              visibleItems.map((item) => {
                const isSelected = selectedItemId === item.id;
                const isImage = item.content?.startsWith('[IMAGE_DATA]');

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedItemId(item.id)}
                    onDoubleClick={() => {
                      if (item.type === 'folder') navigateToFolder(item.id);
                      else setSelectedItemId(item.id);
                    }}
                    className={`grid grid-cols-[24px_1fr_60px_62px_90px] sm:grid-cols-[26px_1fr_70px_72px_66px_118px] items-center px-2.5 py-1.5 text-[10px] cursor-pointer transition-colors ${
                      selectedIds.includes(item.id)
                        ? 'bg-amber-500/25 text-amber-100'
                        : isSelected
                        ? 'bg-amber-500/20 text-amber-100'
                        : 'text-amber-300/90 hover:bg-amber-950/35'
                    }`}
                  >
                    {/* Batch Checkbox */}
                    <div onClick={(e) => e.stopPropagation()} className="flex items-center">
                      <input
                        type="checkbox"
                        aria-label={`Selecionar ${item.name}`}
                        checked={selectedIds.includes(item.id)}
                        onChange={() => toggleBatchSelect(item.id)}
                        className="accent-amber-500 cursor-pointer"
                      />
                    </div>

                    {/* Name */}
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      {item.type === 'folder' ? (
                        <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      ) : isImage ? (
                        <ImageIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      ) : item.isEnigma ? (
                        <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-green-400/80 shrink-0" />
                      )}
                      <span className={`truncate font-bold ${item.name.startsWith('.') ? 'opacity-75 italic' : ''}`}>
                        {item.name}
                      </span>
                      {item.name.startsWith('.') && (
                        <span className="text-[7px] px-1 border border-zinc-600 text-zinc-300 uppercase shrink-0">
                          Oculto
                        </span>
                      )}
                      {searchQuery.trim() && (
                        <span className="hidden lg:inline text-[8px] opacity-40 truncate">
                          ({getFolderPathSlash(item.parentId)})
                        </span>
                      )}
                    </div>

                    {/* Type */}
                    <span
                      className={`text-[9px] font-bold truncate ${
                        item.type === 'folder'
                          ? 'text-amber-400'
                          : item.isEnigma
                          ? 'text-purple-300'
                          : isImage
                          ? 'text-cyan-300'
                          : 'text-green-400/80'
                      }`}
                    >
                      {getFileTypeTag(item)}
                    </span>

                    {/* Size */}
                    <span className="hidden sm:inline text-right text-[9px] opacity-65 tabular-nums">
                      {item.type === 'folder'
                        ? `${files.filter((f) => f.parentId === item.id).length} it.`
                        : formatBytes(item.content)}
                    </span>

                    {/* Access */}
                    <span className="text-center">
                      {item.password ? (
                        <span className="text-[8px] px-1 py-0.5 bg-red-950/60 border border-red-800 text-red-300 font-bold uppercase">
                          Senha
                        </span>
                      ) : (
                        <span className="text-[8px] opacity-45 uppercase">Livre</span>
                      )}
                    </span>

                    {/* Actions */}
                    <div
                      className="flex items-center justify-end gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.type === 'folder' ? (
                        <button
                          type="button"
                          onClick={() => navigateToFolder(item.id)}
                          title="Abrir pasta"
                          className="p-1 border border-amber-800/70 text-amber-400 hover:bg-amber-500 hover:text-black cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedItemId(selectedItemId === item.id ? null : item.id)}
                          title="Visualizar"
                          className="p-1 border border-amber-800/70 text-amber-400 hover:bg-amber-500 hover:text-black cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        title="Editar"
                        className="p-1 border border-amber-800/70 text-amber-400 hover:bg-amber-500 hover:text-black cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      {confirmDeleteId === item.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item)}
                          className="px-1.5 py-0.5 bg-red-600 text-black text-[8px] font-black uppercase cursor-pointer"
                        >
                          OK
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          title="Excluir"
                          className="p-1 border border-red-900/70 text-red-400 hover:bg-red-950/60 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Bottom Inspector / Editor Pane */}
      {selectedItem && (
        <div className="border-t-2 border-amber-700/70 bg-[#120e08] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-900/50 pb-2">
            <div className="min-w-0">
              <div className="text-[10px] font-black text-amber-300 uppercase tracking-wider truncate">
                {selectedItem.type === 'folder' ? 'PASTA' : 'INSPETOR'}: {selectedItem.name}
              </div>
              <div className="text-[9px] text-amber-500/70">
                {getFolderPathSlash(selectedItem.parentId)} • {getFileTypeTag(selectedItem)} •{' '}
                {selectedItem.type === 'folder'
                  ? `${files.filter((f) => f.parentId === selectedItem.id).length} item(ns)`
                  : formatBytes(selectedItem.content)}{' '}
                • {formatDateShort(selectedItem.createdAt)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedItem.type === 'file' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(selectedItem.content || '');
                      report(`Conteúdo de "${selectedItem.name}" copiado.`, 'info');
                    }}
                    className="px-2 py-1 border border-amber-800 text-amber-300 hover:bg-amber-900/40 text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> Copiar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadFile(selectedItem)}
                    className="px-2 py-1 border border-amber-800 text-amber-300 hover:bg-amber-900/40 text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" /> Baixar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateItem(selectedItem)}
                    className="px-2 py-1 border border-amber-800 text-amber-300 hover:bg-amber-900/40 text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> Duplicar
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  editingItemId === selectedItem.id ? setEditingItemId(null) : startEditing(selectedItem)
                }
                className={`px-2 py-1 border text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                  editingItemId === selectedItem.id
                    ? 'bg-amber-500 text-black border-amber-300'
                    : 'border-amber-800 text-amber-300 hover:bg-amber-900/40'
                }`}
              >
                <Edit2 className="w-3 h-3" /> {editingItemId === selectedItem.id ? 'Fechar Edição' : 'Editar'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeAudioPreviewId) {
                    stopActiveRadio();
                    setActiveAudioPreviewId(null);
                  }
                  setSelectedItemId(null);
                  setEditingItemId(null);
                }}
                className="p-1 border border-amber-900 text-amber-500 hover:text-amber-200 cursor-pointer"
                title="Fechar inspetor"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {editingItemId === selectedItem.id ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="text-[8px] uppercase text-amber-400/70">Nome</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] uppercase text-amber-400/70">Pasta</label>
                  <select
                    value={editParentId}
                    onChange={(e) => setEditParentId(e.target.value)}
                    className="w-full bg-black border border-amber-800 p-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                  >
                    <option value="root">C:\PSI (raiz)</option>
                    {allFolders
                      .filter(
                        (f) =>
                          f.id !== selectedItem.id &&
                          !(selectedItem.type === 'folder' && isDescendantFolder(f.id, selectedItem.id))
                      )
                      .map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {getDosPath(folder.id)}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] uppercase text-amber-400/70">Senha (vazio = livre)</label>
                  <input
                    type="text"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    className="w-full bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] uppercase text-amber-400/70">Dica da senha (opcional)</label>
                  <input
                    type="text"
                    value={editPasswordHint}
                    onChange={(e) => setEditPasswordHint(e.target.value)}
                    placeholder="Pista exibida no prompt"
                    className="w-full bg-black border border-amber-800 px-2 py-1 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {selectedItem.type === 'file' && !selectedItem.content?.startsWith('[IMAGE_DATA]') && (
                <div className="space-y-1">
                  <label className="text-[8px] uppercase text-amber-400/70">Conteúdo</label>
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    rows={5}
                    className="w-full bg-black border border-amber-800 p-2 text-[10px] text-green-300 font-mono outline-none focus:border-amber-400 resize-y"
                  />
                </div>
              )}

              {selectedItem.type === 'file' && (
                <div className="border border-purple-900/50 bg-purple-950/15 p-2.5 space-y-2">
                  <label className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider text-purple-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editIsEnigma}
                      onChange={(e) => setEditIsEnigma(e.target.checked)}
                      className="accent-purple-500"
                    />
                    <Sparkles className="w-3 h-3 text-purple-400" /> Marcar como enigma do ARG
                  </label>
                  {editIsEnigma && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <div className="space-y-1">
                        <label className="text-[8px] uppercase text-purple-300/70">Etapa (nº)</label>
                        <input
                          type="number"
                          min={1}
                          value={editEnigmaStage}
                          onChange={(e) => setEditEnigmaStage(e.target.value)}
                          className="w-full bg-black border border-purple-900 px-2 py-1 text-[10px] text-purple-200 outline-none focus:border-purple-400"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] uppercase text-purple-300/70">Solução</label>
                        <input
                          type="text"
                          value={editEnigmaSolution}
                          onChange={(e) => setEditEnigmaSolution(e.target.value)}
                          className="w-full bg-black border border-purple-900 px-2 py-1 text-[10px] text-purple-200 outline-none focus:border-purple-400"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] uppercase text-purple-300/70">Dica</label>
                        <input
                          type="text"
                          value={editEnigmaHint}
                          onChange={(e) => setEditEnigmaHint(e.target.value)}
                          className="w-full bg-black border border-purple-900 px-2 py-1 text-[10px] text-purple-200 outline-none focus:border-purple-400"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] uppercase text-purple-300/70">Mensagem ao acertar</label>
                        <input
                          type="text"
                          value={editEnigmaNextMessage}
                          onChange={(e) => setEditEnigmaNextMessage(e.target.value)}
                          className="w-full bg-black border border-purple-900 px-2 py-1 text-[10px] text-purple-200 outline-none focus:border-purple-400"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selectedItem.type === 'file' && (
                <div className="border border-amber-900/55 bg-black/50 p-2.5 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                    <div className="space-y-1">
                      <label className="text-[8px] uppercase text-amber-400/80 tracking-wider">
                        Selo de classificação (VISOR.EXE)
                      </label>
                      <select
                        value={editStamp}
                        onChange={(e) => setEditStamp(e.target.value as FileStamp)}
                        className="w-full bg-black border border-amber-800 p-1.5 text-[10px] text-amber-200 outline-none focus:border-amber-400"
                      >
                        {FILE_STAMP_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-[8px] text-amber-500/70 leading-relaxed">
                      Dica: combine selos com trechos <span className="text-amber-300">||censurados||</span> e uma gravação anexa.
                    </p>
                  </div>
                  <AudioSlotEditor
                    label="Gravação anexa (opcional)"
                    description="Exibe a barra GRAVAÇÃO ANEXA no leitor VISOR.EXE quando o arquivo for aberto."
                    value={editAudio}
                    userId={userId}
                    onChange={setEditAudio}
                    previewId={`file_audio_${selectedItem.id}`}
                    activePreviewId={activeAudioPreviewId}
                    onPreviewStateChange={setActiveAudioPreviewId}
                  />
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (activeAudioPreviewId) {
                      stopActiveRadio();
                      setActiveAudioPreviewId(null);
                    }
                    setEditingItemId(null);
                  }}
                  className="px-3 py-1 border border-amber-800 text-amber-400 text-[9px] font-bold uppercase cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveEdit(selectedItem)}
                  className="px-3 py-1 bg-amber-500 text-black text-[9px] font-black uppercase flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" /> Salvar
                </button>
              </div>
            </div>
          ) : (
            selectedItem.type === 'file' && (
              <div className="space-y-2">
                {((selectedItem.stamp && selectedItem.stamp !== 'none') || selectedItem.audio) && (
                  <div className="flex flex-wrap items-center gap-2 text-[9px] uppercase tracking-wider">
                    {selectedItem.stamp && selectedItem.stamp !== 'none' && (
                      <span className="px-2 py-0.5 border border-amber-700/70 bg-amber-950/25 text-amber-300 font-bold">
                        Selo: {selectedItem.stamp}
                      </span>
                    )}
                    {selectedItem.audio && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-green-800/80 bg-green-950/25 text-green-300">
                        <Volume2 className="w-3 h-3" />
                        Áudio anexo: {selectedItem.audio.fileName || 'fita_anexa'}
                      </span>
                    )}
                  </div>
                )}
                {selectedItem.isEnigma && (
                  <div className="text-[9px] text-purple-200 bg-purple-950/20 border border-purple-800/50 px-2.5 py-1.5 flex flex-wrap gap-x-4 gap-y-1">
                    {typeof selectedItem.enigmaStage === 'number' && (
                      <span>
                        Etapa: <strong>#{selectedItem.enigmaStage}</strong>
                      </span>
                    )}
                    <span>
                      Solução: <strong>{selectedItem.enigmaSolution}</strong>
                    </span>
                    {selectedItem.enigmaHint && <span>Dica: {selectedItem.enigmaHint}</span>}
                    {selectedItem.enigmaNextMessage && (
                      <span className="text-cyan-300">Ao acertar: {selectedItem.enigmaNextMessage}</span>
                    )}
                  </div>
                )}
                {selectedItem.content?.startsWith('[IMAGE_DATA]') ? (
                  <img
                    src={selectedItem.content.replace('[IMAGE_DATA]', '')}
                    alt={selectedItem.name}
                    className="max-h-56 w-auto border border-amber-800/60 bg-black"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <pre className="text-[10px] text-green-300/95 bg-black border border-amber-900/50 p-2.5 whitespace-pre-wrap break-words max-h-48 overflow-y-auto custom-scrollbar">
                    {selectedItem.content || '(Arquivo vazio)'}
                  </pre>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* Classic Bottom Status Bar */}
      <div className="bg-amber-950/60 border-t border-amber-800/70 px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[9px] text-amber-300/80 uppercase tracking-wider">
        <span>{visibleItems.length} item(ns) listado(s)</span>
        <span className="truncate">Arraste arquivos para o painel direito para enviar direto</span>
      </div>
    </div>
  );
};
