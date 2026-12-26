import * as React from 'react';
import { useState } from 'react';
import { Plus, Trash2, X, FileText } from 'lucide-react';

export interface ScratchNote {
  id: string;
  text: string;
  time: string;
}

interface ScratchpadDrawerProps {
  open: boolean;
  onClose: () => void;
  notes: ScratchNote[];
  onAddNote: (text: string) => void;
  onRemoveNote: (index: number) => void;
  onClearNotes: () => void;
}

export const ScratchpadDrawer: React.FC<ScratchpadDrawerProps> = ({
  open,
  onClose,
  notes,
  onAddNote,
  onRemoveNote,
  onClearNotes,
}) => {
  const [draft, setDraft] = useState('');

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onAddNote(cleaned);
    setDraft('');
  };

  return (
    <section
      aria-label="Bloco de notas temporário da sessão"
      className="border border-green-800/75 bg-black/85 mb-2 sm:mb-3 px-2.5 sm:px-3.5 py-2 sm:py-2.5 shrink-0"
    >
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-green-900/50">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-3.5 h-3.5 text-green-400 shrink-0" />
          <span className="text-[9px] sm:text-[10px] font-bold tracking-[0.18em] uppercase text-green-300 truncate">
            Bloco Temporário ({notes.length})
          </span>
          <span className="text-[8px] text-green-700 hidden sm:inline truncate">
            • Memória volátil (apagado no reinício forçado)
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {notes.length > 0 && (
            <button
              type="button"
              onClick={onClearNotes}
              className="px-1.5 py-0.5 border border-red-900/60 text-red-400 hover:border-red-400 text-[8px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              Limpar
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar bloco de notas"
            className="p-1 border border-green-900/60 text-green-600 hover:text-green-300 hover:border-green-500 cursor-pointer transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      <form onSubmit={submit} className="flex items-center gap-1.5 mb-2">
        <input
          type="text"
          value={draft}
          maxLength={180}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Anotar frequência, código ou pista... (ou use o comando: notas add ...)"
          className="flex-1 min-w-0 bg-black border border-green-900/70 px-2 py-1 text-[10px] sm:text-[11px] text-green-200 placeholder:text-green-800 focus:border-green-400 outline-none"
        />
        <button
          type="submit"
          data-testid="scratchpad-add-btn"
          className="flex items-center gap-1 px-2.5 py-1 border border-green-700/80 text-green-300 hover:bg-green-900 hover:text-black text-[9px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
        >
          <Plus className="w-3 h-3" />
          <span className="hidden xs:inline">Anotar</span>
        </button>
      </form>

      {notes.length === 0 ? (
        <div className="text-[9px] text-green-700 italic py-1">
          Nenhuma anotação nesta sessão. Digite acima ou use &quot;notas add [texto]&quot;.
        </div>
      ) : (
        <ul className="max-h-28 overflow-y-auto custom-scrollbar space-y-1 pr-1">
          {notes.map((note, idx) => (
            <li
              key={note.id}
              className="flex items-start justify-between gap-2 text-[10px] border-l-2 border-green-800/70 pl-2 py-0.5 bg-green-950/15"
            >
              <div className="min-w-0 flex-1 break-words text-green-300">
                <span className="text-green-600 font-bold mr-1.5">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="text-green-700 mr-1.5 text-[9px]">[{note.time}]</span>
                <span>{note.text}</span>
              </div>
              <button
                type="button"
                onClick={() => onRemoveNote(idx)}
                aria-label={`Remover anotação ${idx + 1}`}
                className="p-0.5 text-green-700 hover:text-red-400 cursor-pointer shrink-0 transition-colors"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
