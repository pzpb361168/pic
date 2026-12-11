import {
  AlertCircle,
  Cloud,
  Download,
  Folder,
  ImagePlus,
  Loader2,
  RefreshCw,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { GeneratedArtwork, R2CloudImageItem } from '../types/studio';
import { apiFetch } from '../utils/apiClient';

interface R2CloudGalleryProps {
  r2Configured: boolean;
  r2Bucket?: string | null;
  r2Prefix?: string;
  userId?: string;
  onOpenLightbox: (artwork: GeneratedArtwork) => void;
  onEditCloudImage: (item: R2CloudImageItem) => void;
  onUseAsReference?: (item: R2CloudImageItem) => void;
}

function formatDateHeading(dateGroup: string): string {
  const parts = dateGroup.split('/');
  if (parts.length === 3) {
    return `${parts[0]} 年 ${parts[1]} 月 ${parts[2]} 日`;
  }
  return dateGroup;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function R2CloudGallery({
  r2Configured,
  r2Bucket,
  r2Prefix = 'images',
  userId,
  onOpenLightbox,
  onEditCloudImage,
  onUseAsReference,
}: R2CloudGalleryProps) {
  const scopedPrefix =
    userId && !r2Prefix.endsWith(`/${userId}`) && r2Prefix !== userId
      ? `${r2Prefix}/${userId}`
      : r2Prefix;
  const [items, setItems] = useState<R2CloudImageItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchList = useCallback(async () => {
    if (!r2Configured) return;
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch('/api/r2/list');
      const data = (await response.json()) as {
        configured?: boolean;
        items?: R2CloudImageItem[];
        error?: string;
      };
      if (!response.ok) {
        setError(data.error || '无法读取 R2 云端图片列表。');
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      setError('网络异常，无法读取 R2 云端图库。');
    } finally {
      setLoading(false);
    }
  }, [r2Configured]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, R2CloudImageItem[]>();
    for (const item of items) {
      const list = map.get(item.dateGroup) || [];
      list.push(item);
      map.set(item.dateGroup, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [items]);

  const handleDownload = (item: R2CloudImageItem) => {
    const filename = item.key.split('/').pop() || 'r2_image.png';
    const link = document.createElement('a');
    link.href = item.src;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toArtwork = (item: R2CloudImageItem): GeneratedArtwork => ({
    id: `r2-${item.key}`,
    src: item.src,
    prompt: `云端路径：${item.key}`,
    characterId: 'r2',
    characterName: item.key.split('/').pop() || item.key,
    model: 'R2',
    size: 'auto',
    quality: 'auto',
    createdAt: item.lastModified,
    r2Key: item.key,
    r2DateGroup: item.dateGroup,
    r2PublicUrl: item.publicUrl || undefined,
  });

  if (!r2Configured) {
    return (
      <div className="rounded-2xl border border-[#E5E5E1] bg-white p-8">
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="flex items-center gap-2.5 text-base font-bold text-[#141416]">
            <Cloud className="h-5 w-5 text-[#C83E2B]" />
            <span>尚未在 AI Studio Secrets 中配置 Cloudflare R2 环境变量</span>
          </div>
          <p className="text-sm leading-relaxed text-[#52525B]">
            为防止对象存储密钥泄露，R2 凭据仅从服务端 Secrets 读取。请在 AI Studio 右侧{' '}
            <strong className="font-semibold text-[#141416]">Secrets</strong> 面板中添加以下变量，保存并刷新后，所有新生成和修改的图片都会自动按{' '}
            <code className="rounded bg-[#F2F2EE] px-1.5 py-0.5 font-mono text-xs text-[#141416]">
              {r2Prefix}/年/月/日/
            </code>{' '}
            目录归档到你的 R2 存储桶：
          </p>
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#EAEAE6] bg-[#FAFAF8] p-4 font-mono text-xs text-[#141416] sm:grid-cols-2">
            <div>R2_ENDPOINT_URL</div>
            <div>R2_ACCESS_KEY_ID</div>
            <div>R2_SECRET_ACCESS_KEY</div>
            <div>R2_BUCKET</div>
            <div>R2_REGION（如 auto）</div>
            <div>R2_PREFIX（如 images）</div>
            <div className="sm:col-span-2 text-[#77777F]">R2_PUBLIC_BASE_URL（可选，留空也可由服务端安全代理访问）</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E5E1] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#52525B]">
          <Cloud className="h-4 w-4 text-[#C83E2B]" />
          <span>
            存储桶：<strong className="font-mono text-[#141416]">{r2Bucket}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            分组规则：
            <code className="ml-1 rounded bg-[#F2F2EE] px-1.5 py-0.5 font-mono text-[11px] text-[#141416]">
              {scopedPrefix}/YYYY/MM/DD/
            </code>
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">共 {items.length} 张云端图片</span>
        </div>

        <button
          type="button"
          onClick={() => void fetchList()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F0F0EC] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? '同步中…' : '刷新云端列表'}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#C83E2B]/30 bg-[#C83E2B]/5 px-4 py-3 text-xs text-[#A32E1E]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E5E5E1] bg-white py-20 text-sm text-[#66666D]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#C83E2B]" />
          正在读取 Cloudflare R2 按年月日归档的图片…
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E5E1] bg-white px-6 py-20 text-center">
          <p className="font-display text-lg font-bold text-[#141416]">云端存储桶暂无图片</p>
          <p className="mt-2 text-xs text-[#66666D]">
            接下来在「提示词画图」或「局部改图」中生成的图片，都会自动上传到{' '}
            <span className="font-mono">{scopedPrefix}/年/月/日/</span> 目录中。
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByDate.map(([dateGroup, dateItems]) => (
            <div key={dateGroup} className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5E5E1] pb-2.5">
                <div className="flex items-center gap-2">
                  <Folder className="h-4 w-4 text-[#C83E2B]" />
                  <h2 className="font-display text-lg font-bold text-[#141416]">
                    {formatDateHeading(dateGroup)}
                  </h2>
                  <span className="font-mono text-xs text-[#77777F]">
                    ({scopedPrefix}/{dateGroup}/)
                  </span>
                </div>
                <span className="font-mono text-xs tabular-nums text-[#77777F]">
                  {dateItems.length} 张
                </span>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {dateItems.map((item) => {
                  const filename = item.key.split('/').pop() || item.key;
                  return (
                    <figure
                      key={item.key}
                      className="flex flex-col overflow-hidden rounded-2xl border border-[#E5E5E1] bg-white"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenLightbox(toArtwork(item))}
                        className="relative aspect-[3/4] w-full cursor-zoom-in overflow-hidden bg-[#141416]"
                      >
                        <img
                          src={item.src}
                          alt={filename}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 hover:scale-[1.02]"
                        />
                      </button>
                      <figcaption className="flex items-center justify-between gap-2 px-4 py-3">
                        <div className="min-w-0">
                          <div className="truncate font-mono text-xs font-semibold text-[#141416]">
                            {filename}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#77777F]">
                            {item.dateGroup}
                            {item.size > 0 ? ` · ${formatFileSize(item.size)}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onUseAsReference && (
                            <button
                              type="button"
                              onClick={() => onUseAsReference(item)}
                              title="设为参考图并去画图"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#3F3F46] transition-colors hover:border-[#141416] hover:text-[#141416]"
                            >
                              <ImagePlus className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditCloudImage(item)}
                            title="局部改图"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#3F3F46] transition-colors hover:border-[#C83E2B]/50 hover:text-[#C83E2B]"
                          >
                            <Wand2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(item)}
                            title="下载原图"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#3F3F46] transition-colors hover:bg-[#F3F3F0]"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
