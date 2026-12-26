import {
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from '../firebase';

export const RADIO_ASSETS_COLLECTION = 'radio_assets';
export const MAX_AUDIO_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB
const CHUNK_CHAR_SIZE = 650_000; // safely below Firestore 1 MB document limit

export interface AudioAssetRef {
  sourceType: 'url' | 'upload';
  url?: string;
  assetId?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface CustomAudioTrack extends AudioAssetRef {
  id: string;
  title: string;
}

const blobUrlCache = new Map<string, string>();
const inFlightLoads = new Map<string, Promise<string | null>>();

export const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  const blockSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += blockSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + blockSize)));
  }
  return btoa(parts.join(''));
};

const base64ToUint8Array = (base64: string): Uint8Array => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

/**
 * Uploads an audio file (.mp3, .ogg, .wav, .m4a, .webm, etc.) as chunked
 * base64 documents in Firestore so admins never need extra bucket setup.
 */
export const uploadAudioAsset = async (
  file: File,
  userId: string,
  onProgress?: (current: number, total: number) => void
): Promise<AudioAssetRef> => {
  if (!file) throw new Error('Nenhum arquivo selecionado.');
  if (file.size === 0) throw new Error('O arquivo selecionado está vazio.');
  if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
    throw new Error(
      `Arquivo muito grande (${formatFileSize(file.size)}). Limite de envio direto: 12 MB. Para arquivos maiores, use a opção de link direto (URL).`
    );
  }

  const mimeType = file.type || 'audio/mpeg';
  const buffer = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const chunkCount = Math.max(1, Math.ceil(base64.length / CHUNK_CHAR_SIZE));
  const assetId = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  onProgress?.(0, chunkCount);

  for (let i = 0; i < chunkCount; i++) {
    const start = i * CHUNK_CHAR_SIZE;
    const chunkData = base64.slice(start, start + CHUNK_CHAR_SIZE);
    await setDoc(doc(db, RADIO_ASSETS_COLLECTION, assetId, 'chunks', String(i).padStart(4, '0')), {
      index: i,
      data: chunkData,
    });
    onProgress?.(i + 1, chunkCount);
  }

  await setDoc(doc(db, RADIO_ASSETS_COLLECTION, assetId), {
    assetId,
    fileName: file.name,
    mimeType,
    sizeBytes: file.size,
    chunkCount,
    uploadedBy: userId,
    createdAt: serverTimestamp(),
  });

  // Prime in-memory cache immediately so preview plays with zero re-download
  const localUrl = URL.createObjectURL(file);
  blobUrlCache.set(assetId, localUrl);

  return {
    sourceType: 'upload',
    assetId,
    fileName: file.name,
    mimeType,
    sizeBytes: file.size,
  };
};

/** Deletes an uploaded audio asset and all of its stored chunks from Firestore. */
export const deleteAudioAsset = async (assetId?: string): Promise<void> => {
  if (!assetId) return;
  const cached = blobUrlCache.get(assetId);
  if (cached) {
    try {
      URL.revokeObjectURL(cached);
    } catch {
      // ignore
    }
    blobUrlCache.delete(assetId);
  }

  try {
    const chunksSnap = await getDocs(collection(db, RADIO_ASSETS_COLLECTION, assetId, 'chunks'));
    await Promise.all(chunksSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    console.warn('Falha ao limpar blocos de áudio:', err);
  }

  try {
    await deleteDoc(doc(db, RADIO_ASSETS_COLLECTION, assetId));
  } catch (err) {
    console.warn('Falha ao remover metadados de áudio:', err);
  }
};

/** Resolves a URL or chunked Firestore upload into a playable audio URL (cached in memory). */
export const resolveAudioSourceUrl = async (ref?: AudioAssetRef | null): Promise<string | null> => {
  if (!ref) return null;
  if (ref.sourceType === 'url') {
    const trimmed = ref.url?.trim() || '';
    return trimmed.length > 0 ? trimmed : null;
  }

  const assetId = ref.assetId?.trim();
  if (!assetId) return null;

  const existing = blobUrlCache.get(assetId);
  if (existing) return existing;

  const pending = inFlightLoads.get(assetId);
  if (pending) return pending;

  const task = (async (): Promise<string | null> => {
    try {
      const metaSnap = await getDoc(doc(db, RADIO_ASSETS_COLLECTION, assetId));
      if (!metaSnap.exists()) return null;
      const meta = metaSnap.data() as { chunkCount?: number; mimeType?: string };
      const chunkCount = typeof meta.chunkCount === 'number' ? meta.chunkCount : 0;
      if (chunkCount <= 0) return null;

      const chunkParts: string[] = [];
      for (let i = 0; i < chunkCount; i++) {
        const chunkSnap = await getDoc(
          doc(db, RADIO_ASSETS_COLLECTION, assetId, 'chunks', String(i).padStart(4, '0'))
        );
        if (!chunkSnap.exists()) return null;
        const data = chunkSnap.data()?.data;
        if (typeof data !== 'string') return null;
        chunkParts.push(data);
      }

      const fullBase64 = chunkParts.join('');
      const bytes = base64ToUint8Array(fullBase64);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: meta.mimeType || ref.mimeType || 'audio/mpeg' });
      const objectUrl = URL.createObjectURL(blob);
      blobUrlCache.set(assetId, objectUrl);
      return objectUrl;
    } catch (err) {
      console.warn('Erro ao carregar áudio salvo:', err);
      return null;
    } finally {
      inFlightLoads.delete(assetId);
    }
  })();

  inFlightLoads.set(assetId, task);
  return task;
};
