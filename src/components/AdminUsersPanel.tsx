import * as React from 'react';
import { useMemo, useState } from 'react';
import { Copy, Check, Search, Shield, ShieldOff, User as UserIcon, Users } from 'lucide-react';
import { db, doc, updateDoc } from '../firebase';

export interface AdminUserRecord {
  uid: string;
  email: string;
  role: 'admin' | 'user';
  displayName: string;
  photoURL?: string;
  mainframeId: string;
  bio?: string;
}

interface AdminUsersPanelProps {
  users: AdminUserRecord[];
  currentUserUid: string;
  protectedEmails: string[];
  onLog?: (msg: string, type?: 'output' | 'error' | 'success') => void;
}

type RoleFilter = 'all' | 'admin' | 'user';

export const AdminUsersPanel: React.FC<AdminUsersPanelProps> = ({
  users,
  currentUserUid,
  protectedEmails,
  onLog,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const protectedSet = useMemo(
    () => new Set(protectedEmails.map((e) => e.toLowerCase())),
    [protectedEmails]
  );

  const stats = useMemo(() => {
    const admins = users.filter((u) => u.role === 'admin' || protectedSet.has((u.email || '').toLowerCase())).length;
    return {
      total: users.length,
      admins,
      members: Math.max(0, users.length - admins),
    };
  }, [users, protectedSet]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        const isEffAdmin = u.role === 'admin' || protectedSet.has((u.email || '').toLowerCase());
        if (roleFilter === 'admin' && !isEffAdmin) return false;
        if (roleFilter === 'user' && isEffAdmin) return false;
        if (!q) return true;
        return (
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.mainframeId || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aAdmin = a.role === 'admin' ? 0 : 1;
        const bAdmin = b.role === 'admin' ? 0 : 1;
        if (aAdmin !== bAdmin) return aAdmin - bAdmin;
        return (a.displayName || '').localeCompare(b.displayName || '');
      });
  }, [users, searchQuery, roleFilter, protectedSet]);

  const handleToggleRole = async (target: AdminUserRecord) => {
    const emailLower = (target.email || '').toLowerCase();
    if (target.uid === currentUserUid) {
      setStatus({ text: 'Você não pode alterar seu próprio cargo.', type: 'error' });
      return;
    }
    if (protectedSet.has(emailLower)) {
      setStatus({ text: 'Esta conta é administradora principal e não pode ser rebaixada.', type: 'error' });
      return;
    }

    const nextRole: 'admin' | 'user' = target.role === 'admin' ? 'user' : 'admin';
    setBusyUid(target.uid);
    setStatus(null);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        role: nextRole,
        authorizedForSecure: nextRole === 'admin',
      });
      const msg =
        nextRole === 'admin'
          ? `${target.displayName} promovido(a) para ADMINISTRADOR.`
          : `${target.displayName} rebaixado(a) para PASSAGEIRO.`;
      setStatus({ text: msg, type: 'success' });
      onLog?.(`SISTEMA: ${msg}`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Erro ao atualizar cargo do usuário.';
      setStatus({ text: msg, type: 'error' });
      onLog?.(`ERRO: ${msg}`, 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="border-2 border-amber-700/70 bg-[#0d0a06] font-mono overflow-hidden">
      {/* Header strip */}
      <div className="bg-amber-950/55 border-b border-amber-800/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-[11px] sm:text-xs font-black uppercase tracking-[0.18em] text-amber-300">
            Registro de Usuários // ADM
          </span>
        </div>
        <div className="flex items-center gap-2 text-[9px] uppercase tracking-widest text-amber-400/80">
          <span>{stats.total} TOTAL</span>
          <span className="opacity-35">|</span>
          <span className="text-amber-300">{stats.admins} ADM</span>
          <span className="opacity-35">|</span>
          <span>{stats.members} PASSAG.</span>
        </div>
      </div>

      {/* Controls */}
      <div className="px-3 py-2 border-b border-amber-900/60 bg-black/50 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-amber-600 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nome, e-mail ou ID..."
            className="w-full bg-black border border-amber-900/80 pl-7 pr-2.5 py-1 text-[10px] text-amber-200 placeholder-amber-800/70 outline-none focus:border-amber-400"
          />
        </div>
        <div className="flex items-center gap-1">
          {([
            ['all', 'Todos'],
            ['admin', 'Admins'],
            ['user', 'Passageiros'],
          ] as [RoleFilter, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRoleFilter(key)}
              className={`px-2 py-1 text-[9px] font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                roleFilter === key
                  ? 'bg-amber-500 text-black border-amber-400'
                  : 'border-amber-900/70 text-amber-400/80 hover:border-amber-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {status && (
        <div
          className={`px-3 py-1.5 text-[10px] border-b flex items-center justify-between gap-2 ${
            status.type === 'error'
              ? 'bg-red-950/50 border-red-800 text-red-300'
              : 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
          }`}
        >
          <span>{status.text}</span>
          <button
            type="button"
            onClick={() => setStatus(null)}
            className="text-[9px] uppercase opacity-70 hover:opacity-100 cursor-pointer"
          >
            [OK]
          </button>
        </div>
      )}

      {/* User Rows */}
      <div className="max-h-[320px] overflow-y-auto custom-scrollbar divide-y divide-amber-950/70">
        {filteredUsers.length === 0 ? (
          <div className="py-10 text-center text-[10px] uppercase tracking-widest text-amber-600/70">
            Nenhum usuário encontrado.
          </div>
        ) : (
          filteredUsers.map((u) => {
            const isProtected = protectedSet.has((u.email || '').toLowerCase());
            const isEffectiveAdmin = u.role === 'admin' || isProtected;
            const isSelf = u.uid === currentUserUid;
            const isBusy = busyUid === u.uid;

            return (
              <div
                key={u.uid}
                className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-amber-950/25 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 border border-amber-800/80 bg-black overflow-hidden shrink-0 flex items-center justify-center">
                    {u.photoURL ? (
                      <img
                        src={u.photoURL}
                        alt={u.displayName}
                        className="w-full h-full object-cover grayscale contrast-110"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <UserIcon className="w-4 h-4 text-amber-600/60" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-amber-200 truncate">
                        {u.displayName || 'Sem nome'}
                      </span>
                      <span
                        className={`text-[8px] px-1.5 py-0.5 border font-black uppercase tracking-wider ${
                          isEffectiveAdmin
                            ? 'border-amber-500/80 bg-amber-950/50 text-amber-300'
                            : 'border-amber-900/70 text-amber-500/80'
                        }`}
                      >
                        {isEffectiveAdmin ? 'ADMIN' : 'PASSAGEIRO'}
                      </span>
                      {isSelf && (
                        <span className="text-[8px] text-amber-500/70 uppercase tracking-wider">(você)</span>
                      )}
                      {isProtected && !isSelf && (
                        <span className="text-[8px] text-amber-400/70 uppercase tracking-wider">(principal)</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[9px] text-amber-500/65 flex-wrap">
                      <span className="truncate max-w-[220px]">{u.email || '—'}</span>
                      <span className="opacity-35">•</span>
                      <button
                        type="button"
                        onClick={() => handleCopyId(u.mainframeId)}
                        className="inline-flex items-center gap-1 hover:text-amber-300 cursor-pointer"
                        title="Copiar ID_PSI"
                      >
                        <span>PSI-{u.mainframeId}</span>
                        {copiedId === u.mainframeId ? (
                          <Check className="w-2.5 h-2.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-2.5 h-2.5 opacity-60" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                  {isSelf || isProtected ? (
                    <span className="text-[9px] uppercase tracking-wider text-amber-600/60 px-2 py-1 border border-amber-950">
                      Protegido
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleRole(u)}
                      className={`px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider border flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                        u.role === 'admin'
                          ? 'border-red-900/80 text-red-300 hover:bg-red-950/50'
                          : 'border-amber-600/80 text-amber-300 hover:bg-amber-500 hover:text-black'
                      }`}
                    >
                      {u.role === 'admin' ? (
                        <>
                          <ShieldOff className="w-3 h-3" />
                          {isBusy ? 'Salvando...' : 'Rebaixar'}
                        </>
                      ) : (
                        <>
                          <Shield className="w-3 h-3" />
                          {isBusy ? 'Salvando...' : 'Promover ADM'}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
