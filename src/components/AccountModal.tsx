import {
  AlertCircle,
  Check,
  KeyRound,
  Loader2,
  LogOut,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { AuthUser } from '../types/studio';
import { apiFetch, setMemorySessionToken } from '../utils/apiClient';

interface AccountModalProps {
  open: boolean;
  currentUser: AuthUser;
  r2Prefix?: string;
  onClose: () => void;
  onLogout: () => Promise<void>;
}

export function AccountModal({
  open,
  currentUser,
  r2Prefix,
  onClose,
  onLogout,
}: AccountModalProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Create friend account form (admin only)
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [creating, setCreating] = useState(false);

  // Reset friend password inline
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  // Self password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [myNewPassword, setMyNewPassword] = useState('');
  const [changingOwnPwd, setChangingOwnPwd] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    if (currentUser.role !== 'admin') return;
    setLoadingUsers(true);
    try {
      const res = await apiFetch('/api/admin/users');
      if (res.ok) {
        const data = (await res.json()) as { users?: AuthUser[] };
        setUsers(Array.isArray(data.users) ? data.users : []);
      }
    } finally {
      setLoadingUsers(false);
    }
  }, [currentUser.role]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotice(null);
    setResetTargetId(null);
    setResetPassword('');
    void fetchUsers();
  }, [fetchUsers, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const res = await apiFetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername.trim().toLowerCase(),
          displayName: newDisplayName.trim() || newUsername.trim(),
          password: newPassword,
          role: 'member',
        }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok) {
        setError(data.error || '创建账号失败。');
        return;
      }
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNotice(`已创建朋友账号「${data.user?.displayName || ''}」（@${data.user?.username || ''}）。`);
      await fetchUsers();
    } catch {
      setError('网络异常，创建账号失败。');
    } finally {
      setCreating(false);
    }
  };

  const handleResetUserPassword = async (userId: string) => {
    setError(null);
    setNotice(null);
    setResetting(true);
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: resetPassword }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || '重置密码失败。');
        return;
      }
      setResetTargetId(null);
      setResetPassword('');
      setNotice(`已重置 @${userId} 的登录密码，旧会话已自动失效。`);
    } catch {
      setError('网络异常，重置密码失败。');
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || '删除账号失败。');
        return;
      }
      setNotice(`已移除账号 @${userId}（其已上传至 R2 的历史图片仍保留在对应目录）。`);
      await fetchUsers();
    } catch {
      setError('网络异常，删除账号失败。');
    }
  };

  const handleChangeOwnPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setChangingOwnPwd(true);
    try {
      const res = await apiFetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword: myNewPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok) {
        setError(data.error || '密码修改失败。');
        return;
      }
      if (data.token) {
        setMemorySessionToken(data.token);
      }
      setCurrentPassword('');
      setMyNewPassword('');
      setNotice('登录密码已更新。');
    } catch {
      setError('网络异常，密码修改失败。');
    } finally {
      setChangingOwnPwd(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="账号与隔离空间"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0D]/75 p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5E5E1] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EAEAE6] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#141416]">
              {currentUser.role === 'admin' ? '账号与朋友管理' : '我的账号'}
            </h2>
            <p className="mt-0.5 text-xs text-[#66666D]">
              当前登录：<strong className="text-[#141416]">{currentUser.displayName}</strong>（@
              {currentUser.username}）
              {r2Prefix ? ` · 专属 R2 目录：${r2Prefix}/年/月/日/` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#66666D] transition-colors hover:bg-[#F3F3F0] hover:text-[#141416]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#C83E2B]/30 bg-[#C83E2B]/5 px-3.5 py-2.5 text-xs text-[#A32E1E]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-2.5 text-xs text-[#141416]">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#C83E2B]" />
              <span>{notice}</span>
            </div>
          )}

          {/* Admin: Friend Account Management */}
          {currentUser.role === 'admin' && (
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#141416]">
                <Users className="h-4 w-4 text-[#C83E2B]" />
                <span>朋友账号列表（各账号 R2 图库与本地记录相互隔离）</span>
              </div>

              <form
                onSubmit={(e) => void handleCreateUser(e)}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#EAEAE6] bg-[#FAFAF8] p-4 sm:grid-cols-3"
              >
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="账号 ID（如 alice）"
                  className="rounded-lg border border-[#DCDCD8] bg-white px-3 py-2 text-xs text-[#141416] outline-none focus:border-[#141416]"
                />
                <input
                  type="text"
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="昵称（如 小明）"
                  className="rounded-lg border border-[#DCDCD8] bg-white px-3 py-2 text-xs text-[#141416] outline-none focus:border-[#141416]"
                />
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="初始密码（至少 6 位）"
                  className="rounded-lg border border-[#DCDCD8] bg-white px-3 py-2 text-xs text-[#141416] outline-none focus:border-[#141416]"
                />
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#141416] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-60 sm:col-span-3"
                >
                  {creating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  添加朋友账号
                </button>
              </form>

              {loadingUsers ? (
                <div className="py-6 text-center text-xs text-[#77777F]">正在加载账号列表…</div>
              ) : (
                <div className="divide-y divide-[#EEEEEA] rounded-xl border border-[#E5E5E1]">
                  {users.map((u) => (
                    <div key={u.id} className="space-y-2 px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm font-semibold text-[#141416]">
                            <span className="truncate">{u.displayName}</span>
                            <span className="font-mono text-xs font-normal text-[#77777F]">
                              @{u.username}
                            </span>
                            {u.role === 'admin' && (
                              <span className="font-mono text-[11px] text-[#C83E2B]">管理员</span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-[#77777F]">
                            专属目录：images/{u.id}/YYYY/MM/DD/
                          </div>
                        </div>

                        {!u.isEnvManaged && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setResetTargetId((prev) => (prev === u.id ? null : u.id));
                                setResetPassword('');
                              }}
                              className="rounded-md border border-[#DCDCD8] px-2.5 py-1 text-xs text-[#3F3F46] transition-colors hover:bg-[#F3F3F0]"
                            >
                              重置密码
                            </button>
                            {u.id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(u.id)}
                                aria-label={`删除 ${u.username}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#DCDCD8] text-[#77777F] transition-colors hover:border-[#C83E2B]/40 hover:text-[#C83E2B]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {resetTargetId === u.id && (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="password"
                            value={resetPassword}
                            onChange={(e) => setResetPassword(e.target.value)}
                            placeholder="输入新密码（至少 6 位）"
                            className="flex-1 rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-1.5 text-xs text-[#141416] outline-none focus:border-[#141416] focus:bg-white"
                          />
                          <button
                            type="button"
                            disabled={resetting || resetPassword.length < 6}
                            onClick={() => void handleResetUserPassword(u.id)}
                            className="rounded-lg bg-[#C83E2B] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#B23524] disabled:opacity-50"
                          >
                            {resetting ? '保存中…' : '确认重置'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Self Password Update */}
          {!currentUser.isEnvManaged && (
            <section className="space-y-3 border-t border-[#EEEEEA] pt-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#141416]">
                <KeyRound className="h-4 w-4 text-[#52525B]" />
                <span>修改我的密码</span>
              </div>
              <form
                onSubmit={(e) => void handleChangeOwnPassword(e)}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              >
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="当前密码"
                  className="rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141416] outline-none focus:border-[#141416] focus:bg-white"
                />
                <input
                  type="password"
                  required
                  value={myNewPassword}
                  onChange={(e) => setMyNewPassword(e.target.value)}
                  placeholder="新密码（至少 6 位）"
                  className="rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141416] outline-none focus:border-[#141416] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={changingOwnPwd}
                  className="rounded-lg border border-[#141416] bg-white px-4 py-2 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] disabled:opacity-50"
                >
                  {changingOwnPwd ? '更新中…' : '更新密码'}
                </button>
              </form>
            </section>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#EAEAE6] bg-[#FAFAF8] px-6 py-3.5">
          <span className="text-xs text-[#77777F]">登录状态保存在安全 HttpOnly Cookie 中</span>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD8] bg-white px-3.5 py-2 text-xs font-medium text-[#141416] transition-colors hover:border-[#C83E2B]/50 hover:text-[#C83E2B]"
          >
            <LogOut className="h-3.5 w-3.5" />
            退出登录
          </button>
        </div>
      </div>
    </div>
  );
}
