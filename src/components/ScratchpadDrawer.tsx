import * as React from 'react';
import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  GripHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useDraggableOffset } from '../hooks/useDraggableOffset';

export const MAX_PINNED_NOTES = 5;

export interface ScratchNote {
  id: string;
  text: string;
  time: string;
  pinned?: boolean;
}

interface ScratchpadDrawerProps {
  open: boolean;
  onClose: () => void;
  notes: ScratchNote[];
  onAddNote: (text: string) => void;
  onUpdateNote: (id: string, text: string) => void;
  onTogglePin: (id: string) => boolean;
  onRemoveNote: (index: number) => void;
  onClearNotes: () => void;
  zIndex?: number;
  onFocus?: () => void;
}

export const ScratchpadDrawer: React.FC<ScratchpadDrawerProps> = ({
  open,
  onClose,
  notes,
  onAddNote,
  onUpdateNote,
  onTogglePin,
  onRemoveNote,
  onClearNotes,
  zIndex = 76,
  onFocus,
}) => {
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [copied, setCopied] = useState(false);
  const [pinWarning, setPinWarning] = useState<string | null>(null);

  const { elementRef, offset, isDragging, hasMoved, resetPosition, dragHandleProps } =
    useDraggableOffset<HTMLElement>(8);

  useEffect(() => {
    if (!pinWarning) return;
    const t = window.setTimeout(() => setPinWarning(null), 2600);
    return () => window.clearTimeout(t);
  }, [pinWarning]);

  useEffect(() => {
    if (!open) {
      setEditingId(null);
      setEditingText('');
    }
  }, [open]);

  if (!open) return null;

  const pinnedNotes = notes.filter((n) => n.pinned);
  const volatileNotes = notes.filter((n) => !n.pinned);
  const pinnedCount = pinnedNotes.length;
  const totalChars = notes.reduce((sum, n) => sum + n.text.length, 0);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onAddNote(cleaned);
    setDraft('');
  };

  const startEdit = (note: ScratchNote) => {
    setEditingId(note.id);
    setEditingText(note.text);
  };

  const saveEdit = () => {
    if (!editingId) return;
    const cleaned = editingText.trim().slice(0, 180);
    if (cleaned) {
      onUpdateNote(editingId, cleaned);
    }
    setEditingId(null);
    setEditingText('');
  };

  const handlePinClick = (note: ScratchNote) => {
    const ok = onTogglePin(note.id);
    if (!ok) {
      setPinWarning(`Limite atingido: máximo de ${MAX_PINNED_NOTES} notas fixadas na NVRAM.`);
    }
  };

  const buildTxtPayload = () =>
    notes
      .map((n, idx) => {
        const prefix = `${String(idx + 1).padStart(2, '0')}`;
        const tag = n.pinned ? '[FIXADA]' : '[VOLÁTIL]';
        return `${prefix} [${n.time}] ${tag} ${n.text}`;
      })
      .join('\n');

  const handleCopyAll = async () => {
    if (notes.length === 0) return;
    try {
      await navigator.clipboard.writeText(buildTxtPayload());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleExportTxt = () => {
    if (notes.length === 0) return;
    try {
      const content =
        `PSI-DOS // NOTAS.TXT (EDITOR DE TEXTO)\n` +
        `FIXADAS: ${pinnedCount}/${MAX_PINNED_NOTES} | VOLÁTEIS: ${volatileNotes.length}\n` +
        `--------------------------------------------------\n` +
        `${buildTxtPayload()}\n`;
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'NOTAS_PSI.TXT';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore download errors
    }
  };

  // Show pinned notes first while keeping real index for deletion
  const orderedWithIndex = [
    ...notes.map((note, idx) => ({ note, idx })).filter((item) => item.note.pinned),
    ...notes.map((note, idx) => ({ note, idx })).filter((item) => !item.note.pinned),
  ];

  return (
    <section
      ref={elementRef}
      onPointerDown={() => onFocus?.()}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        zIndex,
      }}
      aria-label="Editor de notas NOTAS.TXT"
      className={`fixed bottom-16 inset-x-2 sm:inset-x-auto sm:bottom-24 sm:left-6 sm:w-[min(94vw,520px)] max-h-[62dvh] sm:max-h-[68dvh] flex flex-col border-2 border-green-500/85 bg-[#040a05]/96 shadow-[0_20px_55px_rgba(0,0,0,0.92)] font-mono text-green-300 overflow-hidden ${
        isDragging ? 'select-none ring-1 ring-green-300/60' : ''
      }`}
    >
      {/* Classic MS-DOS EDIT.COM Draggable Title Bar */}
      <div
        {...dragHandleProps}
        title="Arraste para mover o editor NOTAS.TXT"
        className="shrink-0 bg-green-900 text-black px-2.5 py-1 flex items-center justify-between gap-2 select-none cursor-grab active:cursor-grabbing touch-none"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 shrink-0 opacity-75" />
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[10px] font-black tracking-[0.16em] uppercase truncate">
            EDIT.COM — NOTAS.TXT
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasMoved && (
            <button
              type="button"
              onClick={resetPosition}
              title="Restaurar posição padrão"
              aria-label="Restaurar posição do editor"
              className="p-1 bg-black/80 text-green-300 hover:bg-green-200 hover:text-black transition-colors cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar bloco de notas"
            className="px-1.5 py-0.5 bg-black text-green-300 hover:bg-green-200 hover:text-black text-[9px] font-black uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Classic TXT Editor Menu Strip */}
      <div className="shrink-0 bg-green-950/55 border-b border-green-800/80 px-2.5 py-1 flex flex-wrap items-center justify-between gap-1.5 text-[9px] text-green-300/90 uppercase tracking-wider">
        <div className="flex items-center gap-2">
          <span className="px-1.5 py-0.5 border border-green-600/70 bg-black/60 text-green-200 font-bold text-[8px]">
            GRAVÁVEL (.TXT)
          </span>
          <span
            className={`px-1.5 py-0.5 border text-[8px] font-bold flex items-center gap-1 ${
              pinnedCount > 0
                ? 'border-amber-500/80 bg-amber-950/35 text-amber-300'
                : 'border-green-900/70 text-green-600'
            }`}
          >
            <Pin className="w-2.5 h-2.5" />
            {pinnedCount}/{MAX_PINNED_NOTES}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {notes.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleCopyAll}
                title="Copiar conteúdo de NOTAS.TXT"
                className="px-1.5 py-0.5 border border-green-800/80 hover:border-green-400 text-green-300 hover:bg-green-900/40 text-[8px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                {copied ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                <span className="hidden xs:inline">{copied ? 'OK' : 'COPIAR'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportTxt}
                title="Baixar arquivo NOTAS_PSI.TXT"
                className="px-1.5 py-0.5 border border-green-800/80 hover:border-green-400 text-green-300 hover:bg-green-900/40 text-[8px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Download className="w-2.5 h-2.5" />
                <span className="hidden xs:inline">.TXT</span>
              </button>
            </>
          )}
          {volatileNotes.length > 0 && (
            <button
              type="button"
              onClick={onClearNotes}
              title="Apagar apenas notas não fixadas (voláteis)"
              className="px-1.5 py-0.5 border border-red-900/70 text-red-400 hover:border-red-400 hover:bg-red-950/30 text-[8px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              Limpar
            </button>
          )}
        </div>
      </div>

      {pinWarning && (
        <div className="shrink-0 bg-amber-950/60 border-b border-amber-500/70 px-2.5 py-1 text-[9px] text-amber-200 font-bold">
          {pinWarning}
        </div>
      )}

      {/* TXT Document Body */}
      <div className="flex-1 min-h-[120px] max-h-[38dvh] overflow-y-auto custom-scrollbar bg-[#020603] divide-y divide-green-950/70">
        {notes.length === 0 ? (
          <div className="px-3 py-5 text-[10px] text-green-700 leading-relaxed">
            <div className="flex gap-2">
              <span className="text-green-900 select-none w-5 text-right">01</span>
              <span className="italic">
                ; Arquivo NOTAS.TXT vazio.
              </span>
            </div>
            <div className="flex gap-2">
              <span className="text-green-900 select-none w-5 text-right">02</span>
              <span className="italic">
                ; Único arquivo editável do terminal. Fixe até {MAX_PINNED_NOTES} notas para salvá-las contra reinícios.
              </span>
            </div>
          </div>
        ) : (
          orderedWithIndex.map(({ note, idx }, visualIdx) => {
            const isEditing = editingId === note.id;
            return (
              <div
                key={note.id}
                className={`group flex items-stretch gap-2 px-2 py-1.5 text-[10px] sm:text-[11px] transition-colors ${
                  note.pinned
                    ? 'bg-amber-950/15 hover:bg-amber-950/25'
                    : 'hover:bg-green-950/20'
                }`}
              >
                {/* Line number gutter */}
                <span
                  className={`shrink-0 w-5 text-right pr-1.5 border-r select-none text-[9px] leading-5 ${
                    note.pinned
                      ? 'border-amber-700/60 text-amber-400/90 font-bold'
                      : 'border-green-900/60 text-green-800'
                  }`}
                >
                  {String(visualIdx + 1).padStart(2, '0')}
                </span>

                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editingText}
                        maxLength={180}
                        autoFocus
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            saveEdit();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setEditingId(null);
                            setEditingText('');
                          }
                        }}
                        className="flex-1 min-w-0 bg-black border border-green-400 px-1.5 py-0.5 text-[10px] sm:text-[11px] text-green-100 outline-none"
                      />
                      <button
                        type="button"
                        onClick={saveEdit}
                        aria-label="Salvar edição"
                        className="px-1.5 py-0.5 bg-green-500 text-black text-[9px] font-bold uppercase cursor-pointer"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <div
                      onDoubleClick={() => startEdit(note)}
                      title="Clique duas vezes ou no lápis para editar esta linha"
                      className="break-words leading-relaxed"
                    >
                      {note.pinned && (
                        <span className="inline-block mr-1.5 px-1 py-0 border border-amber-500/70 bg-amber-950/50 text-amber-300 text-[7px] font-black uppercase tracking-wider align-middle">
                          PIN
                        </span>
                      )}
                      <span className="text-green-700 mr-1.5 text-[9px]">[{note.time}]</span>
                      <span className={note.pinned ? 'text-amber-100' : 'text-green-200'}>
                        {note.text}
                      </span>
                    </div>
                  )}
                </div>

                {/* Line actions */}
                {!isEditing && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePinClick(note)}
                      data-testid={`scratchpad-pin-btn-${idx}`}
                      title={
                        note.pinned
                          ? 'Desafixar nota (passa a sumir no reinício)'
                          : `Fixar nota na NVRAM (máx. ${MAX_PINNED_NOTES})`
                      }
                      aria-label={note.pinned ? `Desafixar nota ${idx + 1}` : `Fixar nota ${idx + 1}`}
                      className={`p-1 cursor-pointer transition-colors ${
                        note.pinned
                          ? 'text-amber-300 hover:text-amber-100'
                          : 'text-green-700 hover:text-amber-300'
                      }`}
                    >
                      {note.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(note)}
                      aria-label={`Editar nota ${idx + 1}`}
                      title="Editar linha"
                      className="p-1 text-green-700 hover:text-green-300 cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveNote(idx)}
                      aria-label={`Remover anotação ${idx + 1}`}
                      title="Apagar linha"
                      className="p-1 text-green-700 hover:text-red-400 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Active Editable Input Line */}
      <form
        onSubmit={submit}
        className="shrink-0 flex items-center gap-1.5 px-2 py-1.5 border-t border-green-800/80 bg-black/90"
      >
        <span className="shrink-0 w-5 text-right pr-1.5 border-r border-green-700/70 text-[9px] text-green-500 font-bold select-none">
          {String(notes.length + 1).padStart(2, '0')}
        </span>
        <input
          type="text"
          value={draft}
          maxLength={180}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Escrever nova linha em NOTAS.TXT..."
          className="flex-1 min-w-0 bg-transparent px-1 py-0.5 text-[10px] sm:text-[11px] text-green-200 placeholder:text-green-800 outline-none"
        />
        <button
          type="submit"
          data-testid="scratchpad-add-btn"
          className="flex items-center gap-1 px-2 py-1 border border-green-600/80 bg-green-950/50 text-green-200 hover:bg-green-400 hover:text-black text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
        >
          <Plus className="w-3 h-3" />
          <span className="hidden xs:inline">INSERIR</span>
        </button>
      </form>

      {/* Bottom DOS Status Bar */}
      <div className="shrink-0 bg-green-950/75 border-t border-green-900 px-2.5 py-0.5 flex flex-wrap items-center justify-between gap-2 text-[8px] text-green-400/90 uppercase tracking-widest select-none">
        <span>
          LN:{notes.length}  CH:{totalChars}
        </span>
        <span className={pinnedCount >= MAX_PINNED_NOTES ? 'text-amber-300 font-bold' : 'text-green-500'}>
          PIN:{pinnedCount}/{MAX_PINNED_NOTES} NVRAM • VOL:{volatileNotes.length}
        </span>
      </div>
    </section>
  );
};
