import {
  Cloud,
  Download,
  ImagePlus,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  ApiConfigStatus,
  GeneratedArtwork,
  R2CloudImageItem,
} from '../types/studio';
import { R2CloudGallery } from './R2CloudGallery';

type LocalGalleryFilter = 'all' | 'generated' | 'edited';

interface GalleryViewProps {
  artworks: GeneratedArtwork[];
  apiConfig: ApiConfigStatus;
  userId: string;
  onGoToDraw: () => void;
  onOpenLightbox: (artwork: GeneratedArtwork) => void;
  onEditArtwork: (artwork: GeneratedArtwork) => void;
  onEditCloudImage: (item: R2CloudImageItem) => void;
  onUploadToEdit: () => void;
  onUseAsReference: (src: string, name: string) => void;
  onDownload: (artwork: GeneratedArtwork) => void;
  onDelete: (id: string) => void;
}

function isEditedArtwork(artwork: GeneratedArtwork): boolean {
  return artwork.id.startsWith('edit-') || artwork.prompt.startsWith('【改图】');
}

function formatShortDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function GalleryView({
  artworks,
  apiConfig,
  userId,
  onGoToDraw,
  onOpenLightbox,
  onEditArtwork,
  onEditCloudImage,
  onUploadToEdit,
  onUseAsReference,
  onDownload,
  onDelete,
}: GalleryViewProps) {
  const [gallerySource, setGallerySource] = useState<'local' | 'r2'>('local');
  const [localFilter, setLocalFilter] = useState<LocalGalleryFilter>('all');

  const counts = useMemo(() => {
    let edited = 0;
    for (const item of artworks) {
      if (isEditedArtwork(item)) edited += 1;
    }
    return {
      all: artworks.length,
      generated: artworks.length - edited,
      edited,
    };
  }, [artworks]);

  const filteredArtworks = useMemo(() => {
    if (localFilter === 'all') return artworks;
    if (localFilter === 'edited') return artworks.filter((item) => isEditedArtwork(item));
    return artworks.filter((item) => !isEditedArtwork(item));
  }, [artworks, localFilter]);

  const basePrefix = apiConfig.r2Prefix || `images/${userId}`;
  const userR2Path = `${basePrefix}/年/月/日/`;

  return (
    <section className="space-y-8">
      {/* Editorial Header */}
      <div className="flex flex-col justify-between gap-5 border-b border-[#E5E5E1] pb-6 md:flex-row md:items-end">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#141416]">
              作品画廊
            </h1>

            <div className="inline-flex items-center rounded-lg bg-[#EAEAE6] p-1">
              <button
                type="button"
                onClick={() => setGallerySource('local')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  gallerySource === 'local'
                    ? 'bg-white text-[#141416] shadow-xs'
                    : 'text-[#66666D] hover:text-[#141416]'
                }`}
              >
                创作记录
              </button>
              <button
                type="button"
                onClick={() => setGallerySource('r2')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  gallerySource === 'r2'
                    ? 'bg-white text-[#141416] shadow-xs'
                    : 'text-[#66666D] hover:text-[#141416]'
                }`}
              >
                <Cloud className="h-3.5 w-3.5" />
                R2 云端按日归档
              </button>
            </div>

            <button
              type="button"
              onClick={onUploadToEdit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD8] bg-white px-3 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              上传本地图片修改
            </button>
          </div>

          <p className="text-sm text-[#66666D]">
            {apiConfig.r2Configured ? (
              <>
                已开启云端按日归档（
                <span className="font-mono text-xs text-[#141416]">{userR2Path}</span>
                ），当前本地记录{' '}
                <span className="font-mono tabular-nums text-[#141416]">{artworks.length}</span>{' '}
                张作品。
              </>
            ) : (
              <>
                当前已保存{' '}
                <span className="font-mono tabular-nums text-[#141416]">{artworks.length}</span>{' '}
                张作品，点击任意作品可查看大图、设为参考图或继续局部改图。
              </>
            )}
          </p>
        </div>

        {gallerySource === 'local' && artworks.length > 0 && (
          <div className="inline-flex items-center gap-1 self-start rounded-lg bg-[#EAEAE6] p-1 md:self-end">
            {(
              [
                { id: 'all', label: '全部', count: counts.all },
                { id: 'generated', label: '提示词画图', count: counts.generated },
                { id: 'edited', label: '局部改图', count: counts.edited },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLocalFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  localFilter === tab.id
                    ? 'bg-white text-[#141416] shadow-xs'
                    : 'text-[#66666D] hover:text-[#141416]'
                }`}
              >
                {tab.label}
                <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[#82828A]">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Exhibition Content */}
      {gallerySource === 'r2' ? (
        <R2CloudGallery
          r2Configured={Boolean(apiConfig.r2Configured)}
          r2Bucket={apiConfig.r2Bucket}
          r2Prefix={apiConfig.r2Prefix}
          userId={userId}
          onOpenLightbox={onOpenLightbox}
          onEditCloudImage={onEditCloudImage}
          onUseAsReference={(item) =>
            onUseAsReference(item.src, item.key.split('/').pop() || '云端参考图')
          }
        />
      ) : filteredArtworks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5E5E1] bg-white px-6 py-24 text-center">
          <p className="font-display text-2xl font-bold text-[#141416]">
            {artworks.length === 0 ? '暂无已生成的作品' : '当前分类下暂无作品'}
          </p>
          <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#66666D]">
            {artworks.length === 0
              ? '前往「提示词画图」输入画面描述或上传参考图，生成的作品会自动保存在这里并同步至云端。'
              : '可切换上方筛选条件查看全部作品，或返回提示词画图继续创作。'}
          </p>
          <div className="mt-6 flex items-center gap-3">
            {artworks.length > 0 && (
              <button
                type="button"
                onClick={() => setLocalFilter('all')}
                className="rounded-lg border border-[#DCDCD8] bg-white px-4 py-2.5 text-sm font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0]"
              >
                查看全部作品
              </button>
            )}
            <button
              type="button"
              onClick={onGoToDraw}
              className="rounded-lg bg-[#C83E2B] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B23524]"
            >
              前往提示词画图
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredArtworks.map((art) => (
            <figure
              key={art.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#E5E5E1] bg-white"
            >
              <button
                type="button"
                onClick={() => onOpenLightbox(art)}
                className="relative aspect-[4/5] w-full cursor-zoom-in overflow-hidden bg-[#141416]"
              >
                <img
                  src={art.src}
                  alt={art.prompt || art.characterName}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
              </button>

              <figcaption className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#141416]">
                    {art.characterName || '提示词作品'}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[#77777F]">
                    <span>{art.size}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{art.model}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{art.r2DateGroup ? `R2 ${art.r2DateGroup}` : formatShortDate(art.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUseAsReference(art.src, art.characterName || '画廊参考图')}
                    aria-label={`将 ${art.characterName} 设为参考图`}
                    title="设为参考图并去画图"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#3F3F46] transition-colors hover:border-[#141416] hover:text-[#141416]"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditArtwork(art)}
                    aria-label={`修改 ${art.characterName} 图片`}
                    title="局部修改此图"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#3F3F46] transition-colors hover:border-[#C83E2B]/50 hover:text-[#C83E2B]"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownload(art)}
                    aria-label={`下载 ${art.characterName} 图片`}
                    title="下载 PNG"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#3F3F46] transition-colors hover:bg-[#F3F3F0]"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(art.id)}
                    aria-label={`删除 ${art.characterName} 图片`}
                    title="删除记录"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#77777F] transition-colors hover:border-[#C83E2B]/40 hover:text-[#C83E2B]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
