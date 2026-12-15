import {
  AlertCircle,
  Check,
  History,
  Image as ImageIcon,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import type { DrawingSessionSummary } from '../types/studio';

interface DrawingSessionSidebarProps {
  sessions: DrawingSessionSummary[];
  activeSessionId: string | null;
  isLoadingList: boolean;
  loadingSessionId: string | null;
  isSaving: boolean;
  saveError: string | null;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onNewSession: () => void;
  onSelectSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, newTitle: string) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onRetrySave?: () => void;
  disabled?: boolean;
}

function formatSessionTime(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString('zh-CN', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return date.toLocaleDateString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
  });
}

export function DrawingSessionSidebar({
  sessions,
  activeSessionId,
  isLoadingList,
  loadingSessionId,
  isSaving,
  saveError,
  isCollapsed,
  onToggleCollapse,
  onNewSession,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  onRetrySave,
  disabled = false,
}: DrawingSessionSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const startRename = (session: DrawingSessionSummary) => {
    setConfirmDeleteId(null);
    setEditingId(session.id);
    setEditingTitle(session.title);
  };

  const cancelRename = () => {
    setEditingId(null);
    setEditingTitle('');
  };

  const commitRename = async (sessionId: string) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      cancelRename();
      return;
    }
    setRenamingId(sessionId);
    try {
      await onRenameSession(sessionId, trimmed);
      setEditingId(null);
      setEditingTitle('');
    } finally {
      setRenamingId(null);
    }
  };

  const handleRenameKeyDown = (e: KeyboardEvent<HTMLInputElement>, sessionId: string) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void commitRename(sessionId);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelRename();
    }
  };

  const handleConfirmDelete = async (sessionId: string) => {
    setDeletingId(sessionId);
    try {
      await onDeleteSession(sessionId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const renderSessionListContent = (onPicked?: () => void) => (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#EAEAE6] px-4 py-3.5">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-[#141416] whitespace-nowrap">会话记录</h2>
          <span className="font-mono text-xs tabular-nums text-[#82828A]">{sessions.length}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {!onPicked && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="收起会话栏"
              aria-label="收起会话栏"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#66666D] transition-colors hover:bg-[#F3F3F0] hover:text-[#141416]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
          {onPicked && (
            <button
              type="button"
              onClick={onPicked}
              aria-label="关闭会话抽屉"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#66666D] transition-colors hover:bg-[#F3F3F0] hover:text-[#141416]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Primary New Session Action */}
      <div className="border-b border-[#EAEAE6] p-3.5">
        <button
          type="button"
          onClick={() => {
            onNewSession();
            onPicked?.();
          }}
          disabled={disabled}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#141416] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          新建会话
        </button>

        {isSaving && (
          <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-[#77777F]">
            <Loader2 className="h-3 w-3 animate-spin" />
            正在保存当前进度…
          </p>
        )}

        {saveError && (
          <div
            role="alert"
            className="mt-2 flex items-start justify-between gap-2 rounded-lg border border-[#C83E2B]/30 bg-[#C83E2B]/5 px-2.5 py-2 text-[11px] leading-snug text-[#A32E1E]"
          >
            <div className="flex items-start gap-1.5 min-w-0">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{saveError}</span>
            </div>
            {onRetrySave && (
              <button
                type="button"
                onClick={onRetrySave}
                className="inline-flex shrink-0 items-center gap-0.5 font-medium underline underline-offset-2 hover:text-[#141416]"
              >
                <RefreshCw className="h-3 w-3" />
                重试
              </button>
            )}
          </div>
        )}
      </div>

      {/* Session List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
        {!activeSessionId && (
          <div className="rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2.5">
            <div className="text-xs font-semibold text-[#141416]">当前新画图草稿</div>
            <div className="mt-0.5 text-[11px] text-[#77777F]">
              输入提示词或添加参考图后自动归档
            </div>
          </div>
        )}

        {isLoadingList ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#77777F]">
            <Loader2 className="h-4 w-4 animate-spin" />
            加载会话中…
          </div>
        ) : sessions.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs leading-relaxed text-[#82828A]">
            暂无历史画图会话，开始创作后会自动保存在这里。
          </div>
        ) : (
          sessions.map((session) => {
            const isActive = session.id === activeSessionId;
            const isLoadingThis = loadingSessionId === session.id;
            const isEditing = editingId === session.id;
            const isConfirmingDelete = confirmDeleteId === session.id;

            return (
              <div
                key={session.id}
                className={`group rounded-lg border transition-colors ${
                  isActive
                    ? 'border-[#141416]/25 bg-[#FAFAF8]'
                    : 'border-transparent hover:border-[#EAEAE6] hover:bg-[#FAFAF8]/70'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5 p-2">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => handleRenameKeyDown(e, session.id)}
                      maxLength={60}
                      autoFocus
                      aria-label="编辑会话标题"
                      className="min-w-0 flex-1 rounded-md border border-[#141416] bg-white px-2 py-1 text-xs text-[#141416] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void commitRename(session.id)}
                      disabled={renamingId === session.id}
                      aria-label="确认重命名"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#141416] text-white hover:bg-[#27272A]"
                    >
                      {renamingId === session.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Check className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={cancelRename}
                      aria-label="取消重命名"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#77777F] hover:bg-[#EEEEEA] hover:text-[#141416]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(session.id);
                        onPicked?.();
                      }}
                      disabled={disabled || isLoadingThis}
                      className="flex min-w-0 flex-1 items-start gap-2.5 text-left disabled:opacity-60"
                    >
                      {/* Square Cover Thumbnail */}
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md border border-[#E5E5E1] bg-[#F2F2EE]">
                        {isLoadingThis ? (
                          <div className="flex h-full w-full items-center justify-center">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C83E2B]" />
                          </div>
                        ) : session.coverSrc ? (
                          <img
                            src={session.coverSrc}
                            alt={session.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#A1A1AA]">
                            <ImageIcon className="h-4 w-4" />
                          </div>
                        )}
                      </div>

                      {/* Title & Unboxed Tabular Metadata */}
                      <div className="min-w-0 flex-1">
                        <div
                          className={`truncate text-xs leading-snug ${
                            isActive
                              ? 'font-semibold text-[#141416]'
                              : 'font-medium text-[#27272A]'
                          }`}
                        >
                          {session.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1 font-mono text-[11px] tabular-nums text-[#77777F]">
                          <span>{session.outputCount} 图</span>
                          {session.referenceCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{session.referenceCount} 参</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatSessionTime(session.updatedAt)}</span>
                        </div>
                      </div>
                    </button>

                    {/* Hover Actions */}
                    <div
                      className={`flex shrink-0 items-center gap-0.5 transition-opacity ${
                        isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => startRename(session)}
                        title="重命名会话"
                        aria-label={`重命名 ${session.title}`}
                        className="flex h-6 w-6 items-center justify-center rounded text-[#77777F] transition-colors hover:bg-[#EEEEEA] hover:text-[#141416]"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setConfirmDeleteId(isConfirmingDelete ? null : session.id);
                        }}
                        title="删除会话"
                        aria-label={`删除 ${session.title}`}
                        className="flex h-6 w-6 items-center justify-center rounded text-[#77777F] transition-colors hover:bg-[#C83E2B]/10 hover:text-[#C83E2B]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}

                {isConfirmingDelete && (
                  <div className="flex items-center justify-between gap-2 border-t border-[#EAEAE6] px-2.5 py-2 text-[11px]">
                    <span className="text-[#52525B]">确认删除此会话？</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded px-2 py-0.5 text-[#66666D] hover:text-[#141416]"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmDelete(session.id)}
                        disabled={deletingId === session.id}
                        className="inline-flex items-center gap-1 rounded bg-[#C83E2B] px-2 py-0.5 font-medium text-white hover:bg-[#B23524] disabled:opacity-60"
                      >
                        {deletingId === session.id && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                        删除
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile / Tablet Compact Strip (< xl) */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E5E1] bg-white px-4 py-2.5 xl:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#141416] transition-colors hover:text-[#C83E2B] whitespace-nowrap"
        >
          <History className="h-4 w-4 text-[#66666D]" />
          <span>会话记录</span>
          <span className="font-mono tabular-nums text-[#77777F]">({sessions.length})</span>
        </button>

        <div className="flex items-center gap-2">
          {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#77777F]" />}
          <button
            type="button"
            onClick={onNewSession}
            disabled={disabled}
            className="inline-flex items-center gap-1 rounded-lg bg-[#141416] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-55 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            新建会话
          </button>
        </div>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="画图会话记录"
          className="fixed inset-0 z-50 flex bg-[#0B0B0D]/60 xl:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-[290px] max-w-[85vw] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSessionListContent(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Desktop Collapsible Sidebar (>= xl) */}
      {isCollapsed ? (
        <aside
          aria-label="已收起的会话记录栏"
          className="hidden xl:flex xl:sticky xl:top-24 xl:flex-col xl:items-center xl:gap-2 xl:rounded-2xl xl:border xl:border-[#E5E5E1] xl:bg-white xl:p-2"
        >
          <button
            type="button"
            onClick={onToggleCollapse}
            title="展开会话记录栏"
            aria-label="展开会话记录栏"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] transition-colors hover:bg-[#F3F3F0] hover:text-[#141416]"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onNewSession}
            disabled={disabled}
            title="新建会话（清空提示词与参考图）"
            aria-label="新建会话"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#141416] text-white transition-colors hover:bg-[#27272A] disabled:opacity-55"
          >
            <Plus className="h-4 w-4" />
          </button>
          {sessions.length > 0 && (
            <span
              title={`共 ${sessions.length} 条历史会话`}
              className="mt-1 font-mono text-[11px] tabular-nums text-[#82828A]"
            >
              {sessions.length}
            </span>
          )}
        </aside>
      ) : (
        <aside
          aria-label="画图会话记录"
          className="hidden xl:flex xl:sticky xl:top-24 xl:h-[calc(100vh-8rem)] xl:max-h-[780px] xl:flex-col xl:overflow-hidden xl:rounded-2xl xl:border xl:border-[#E5E5E1] xl:bg-white"
        >
          {renderSessionListContent()}
        </aside>
      )}
    </>
  );
}
