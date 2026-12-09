import { Check, Copy, Download, Trash2, Wand2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GeneratedArtwork } from '../types/studio';

interface ArtworkLightboxProps {
  artwork: GeneratedArtwork | null;
  onClose: () => void;
  onDownload: (artwork: GeneratedArtwork) => void;
  onEdit: (artwork: GeneratedArtwork) => void;
  onDelete: (id: string) => void;
}

export function ArtworkLightbox({
  artwork,
  onClose,
  onDownload,
  onEdit,
  onDelete,
}: ArtworkLightboxProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!artwork) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [artwork, onClose]);

  if (!artwork) return null;

  const formattedTime = new Date(artwork.createdAt).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(artwork.prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${artwork.characterName} 图像预览`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0D]/90 p-4 sm:p-8"
      onClick={onClose}
    >
      <div
        className="relative grid max-h-[92vh] w-full max-w-6xl grid-cols-1 overflow-hidden rounded-2xl border border-white/10 bg-[#141416] text-[#F5F5F2] lg:grid-cols-[1fr_340px]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭大图预览"
          className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#141416]/85 text-white transition-colors hover:bg-white/15"
        >
          <X className="h-4 w-4" />
        </button>

        {/* High-res Image Stage */}
        <div className="flex max-h-[60vh] items-center justify-center bg-[#09090B] p-6 lg:max-h-[92vh]">
          <img
            src={artwork.src}
            alt={`${artwork.characterName} 角色插画`}
            referrerPolicy="no-referrer"
            className="max-h-[54vh] max-w-full rounded-lg object-contain lg:max-h-[84vh]"
          />
        </div>

        {/* Metadata & Actions */}
        <div className="flex flex-col justify-between gap-6 overflow-y-auto border-t border-white/10 p-6 lg:border-l lg:border-t-0">
          <div className="space-y-5 pr-8">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                {artwork.characterName}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[#A1A1AA]">
                <span>{artwork.model}</span>
                <span aria-hidden="true">·</span>
                <span>{artwork.size}</span>
                <span aria-hidden="true">·</span>
                <span>{artwork.quality}</span>
                <span aria-hidden="true">·</span>
                <span>{formattedTime}</span>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#A1A1AA]">本次生图提示词</span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1.5 text-xs text-[#E4E4E7] transition-colors hover:text-white"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? '已复制' : '复制'}
                </button>
              </div>
              <p className="text-sm leading-relaxed text-[#D4D4D8]">{artwork.prompt}</p>
            </div>

            {artwork.revisedPrompt && artwork.revisedPrompt !== artwork.prompt && (
              <div className="space-y-2 border-t border-white/10 pt-5">
                <span className="text-xs font-medium text-[#A1A1AA]">模型改写后的提示词</span>
                <p className="text-xs leading-relaxed text-[#A1A1AA]">{artwork.revisedPrompt}</p>
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-t border-white/10 pt-5">
            <button
              type="button"
              onClick={() => {
                onEdit(artwork);
                onClose();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/15 whitespace-nowrap"
            >
              <Wand2 className="h-4 w-4" />
              局部修改此图
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onDownload(artwork)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#C83E2B] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B23524] whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                下载图片
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(artwork.id);
                  onClose();
                }}
                aria-label="删除这张作品"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-[#A1A1AA] transition-colors hover:border-red-400/50 hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
