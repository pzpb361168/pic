import { User } from 'lucide-react';
import type { AuthUser, WorkspaceTab } from '../types/studio';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  onPrimaryAction: () => void;
  currentUser: AuthUser;
  onOpenAccount: () => void;
  artworkCount: number;
  comicDoneCount: number;
  comicTotalCount: number;
  isBusy: boolean;
}

export function TopBar({
  activeTab,
  onTabChange,
  onPrimaryAction,
  currentUser,
  onOpenAccount,
  artworkCount,
  comicDoneCount,
  comicTotalCount,
  isBusy,
}: TopBarProps) {
  const ctaLabel =
    activeTab === 'draw'
      ? isBusy
        ? '绘图中…'
        : '开始画图'
      : activeTab === 'comic'
        ? isBusy
          ? '绘制漫画中…'
          : '一键生成整章'
        : isBusy
          ? '生成中…'
          : '立即生成';

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E5E1] bg-[#F6F6F4]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-6 px-6 lg:px-10">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onTabChange('draw')}
          className="font-display text-lg font-bold tracking-tight text-[#141416] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C83E2B]"
        >
          墨影绘室
        </button>

        {/* Zone 2: 5 Clean Single-Line Navigation Links */}
        <nav aria-label="主导航" className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
          <button
            type="button"
            onClick={() => onTabChange('draw')}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'draw'
                ? 'text-[#141416]'
                : 'text-[#66666D] hover:text-[#141416]'
            }`}
          >
            提示词画图
            {activeTab === 'draw' && (
              <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#141416]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('comic')}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'comic'
                ? 'text-[#141416]'
                : 'text-[#66666D] hover:text-[#141416]'
            }`}
          >
            章节漫画
            {comicDoneCount > 0 && (
              <span className="ml-1.5 font-mono text-xs tabular-nums text-[#77777F]">
                {comicDoneCount}/{comicTotalCount}
              </span>
            )}
            {activeTab === 'comic' && (
              <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#141416]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('studio')}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'studio'
                ? 'text-[#141416]'
                : 'text-[#66666D] hover:text-[#141416]'
            }`}
          >
            角色生图
            {activeTab === 'studio' && (
              <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#141416]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('characters')}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'characters'
                ? 'text-[#141416]'
                : 'text-[#66666D] hover:text-[#141416]'
            }`}
          >
            角色档案
            {activeTab === 'characters' && (
              <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#141416]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('gallery')}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'gallery'
                ? 'text-[#141416]'
                : 'text-[#66666D] hover:text-[#141416]'
            }`}
          >
            作品画廊
            {artworkCount > 0 && (
              <span className="ml-1.5 font-mono text-xs tabular-nums text-[#77777F]">
                {artworkCount}
              </span>
            )}
            {activeTab === 'gallery' && (
              <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#141416]" />
            )}
          </button>
        </nav>

        {/* Zone 3: Account + Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenAccount}
            title={currentUser.role === 'admin' ? '账号与朋友管理' : '我的账号'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD8] bg-white px-3 py-2 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F0F0EC] whitespace-nowrap shrink-0"
          >
            <User className="h-3.5 w-3.5 text-[#52525B]" />
            <span className="max-w-[88px] truncate">{currentUser.displayName}</span>
          </button>

          <button
            type="button"
            onClick={onPrimaryAction}
            disabled={isBusy}
            className="rounded-lg bg-[#C83E2B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#B23524] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C83E2B]"
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </header>
  );
}
