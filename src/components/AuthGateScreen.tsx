import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { AuthUser } from '../types/studio';
import { apiFetch, setMemorySessionToken } from '../utils/apiClient';

interface AuthGateScreenProps {
  needsSetup: boolean;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthGateScreen({ needsSetup, onAuthenticated }: AuthGateScreenProps) {
  const [username, setUsername] = useState(needsSetup ? 'admin' : '');
  const [displayName, setDisplayName] = useState(needsSetup ? '管理员' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim().toLowerCase();
    if (!trimmedUser) {
      setError('请输入账号 ID。');
      return;
    }
    if (!password) {
      setError('请输入密码。');
      return;
    }
    if (needsSetup) {
      if (password.length < 6) {
        setError('管理员密码长度至少需要 6 个字符。');
        return;
      }
      if (password !== confirmPassword) {
        setError('两次输入的密码不一致。');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const payload = needsSetup
        ? { username: trimmedUser, displayName: displayName.trim() || trimmedUser, password }
        : { username: trimmedUser, password };

      const response = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        user?: AuthUser;
        token?: string;
        error?: string;
      };

      if (!response.ok || !data.user) {
        setError(data.error || (needsSetup ? '初始化管理员失败。' : '登录失败，请检查账号或密码。'));
        return;
      }

      if (data.token) {
        setMemorySessionToken(data.token);
      }
      onAuthenticated(data.user);
    } catch {
      setError('无法连接服务端，请稍后重试。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F6F4] px-6 py-12 text-[#141416]">
      <div className="w-full max-w-md space-y-8">
        <div className="space-y-2 text-center">
          <p className="font-mono text-xs tracking-widest uppercase text-[#77777F]">
            INKFRAME STUDIO
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#141416]">
            墨影绘室
          </h1>
          <p className="text-sm text-[#66666D]">
            {needsSetup
              ? '首次启动：请先创建管理员账号以开启多用户隔离与登录保护'
              : '请使用管理员分配的账号登录，进入你的专属创作与云端空间'}
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-5 rounded-2xl border border-[#E5E5E1] bg-white p-7 shadow-xs"
        >
          <div className="flex items-center gap-2 border-b border-[#EEEEEA] pb-4 text-sm font-semibold text-[#141416]">
            {needsSetup ? (
              <>
                <ShieldCheck className="h-4 w-4 text-[#C83E2B]" />
                <span>初始化管理员账号</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4 text-[#C83E2B]" />
                <span>成员登录</span>
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-username" className="block text-xs font-semibold text-[#141416]">
              账号 ID
            </label>
            <input
              id="auth-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="例如 admin 或 alice（小写字母、数字）"
              className="w-full rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
            />
          </div>

          {needsSetup && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-display-name"
                className="block text-xs font-semibold text-[#141416]"
              >
                显示昵称
              </label>
              <input
                id="auth-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="例如：站长 / 管理员"
                className="w-full rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="block text-xs font-semibold text-[#141416]">
              密码
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsSetup ? '至少 6 位字符' : '输入登录密码'}
                className="w-full rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-2.5 pr-10 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                className="absolute inset-y-0 right-2.5 flex items-center text-[#77777F] transition-colors hover:text-[#141416]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {needsSetup && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-confirm-password"
                className="block text-xs font-semibold text-[#141416]"
              >
                确认密码
              </label>
              <input
                id="auth-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="再次输入密码"
                className="w-full rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#C83E2B]/30 bg-[#C83E2B]/5 px-3.5 py-2.5 text-xs leading-relaxed text-[#A32E1E]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C83E2B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B23524] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {needsSetup
              ? submitting
                ? '正在初始化…'
                : '创建管理员并进入工作台'
              : submitting
                ? '登录中…'
                : '登录进入工作台'}
          </button>

          {needsSetup && (
            <p className="text-xs leading-relaxed text-[#77777F]">
              创建完成后，初始化入口会自动锁定；你可以在右上角「账号管理」里随时为朋友们开设独立账号，每个人的 R2 云端目录与本地记录相互隔离。
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
