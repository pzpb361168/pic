import {
  AlertCircle,
  ArrowRight,
  Check,
  Download,
  Loader2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import type { GeneratedArtwork } from '../types/studio';

export interface ImageEditTarget {
  imageSrc?: string;
  label: string;
  characterId: string;
  comicPanelId?: string;
}

interface ImageEditModalProps {
  target: ImageEditTarget | null;
  defaultModel: string;
  onClose: () => void;
  onSaveToGallery: (artworks: GeneratedArtwork[]) => void;
  onReplaceComicPanel?: (panelId: string, newImageSrc: string, revisedPrompt?: string) => void;
  onApiNotConfigured: (message: string | null) => void;
}

const QUICK_EDIT_PRESETS = [
  '增强电影级冷色调悬疑光影与阴影层次',
  '保持构图不变，让人物神情更冷静克制',
  '精细化人物面部细节与发丝质感',
  '将背景环境调暗并增加微弱街灯反光',
];

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

async function ensureDataUrl(src: string): Promise<string> {
  if (src.startsWith('data:image/')) return src;
  const response = await fetch(src);
  if (!response.ok) throw new Error('无法读取原始图片数据');
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('图片编码失败'));
    };
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(blob);
  });
}

export function ImageEditModal({
  target,
  defaultModel,
  onClose,
  onSaveToGallery,
  onReplaceComicPanel,
  onApiNotConfigured,
}: ImageEditModalProps) {
  const [sourceSrc, setSourceSrc] = useState<string>('');
  const [editPrompt, setEditPrompt] = useState<string>('');
  const [model, setModel] = useState<string>(defaultModel || 'gpt-image-2.6');
  const [count, setCount] = useState<number>(1);
  const [results, setResults] = useState<Array<{ src: string; revisedPrompt?: string }>>([]);
  const [selectedResultIdx, setSelectedResultIdx] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [replacedNotice, setReplacedNotice] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!target) return;
    setSourceSrc(target.imageSrc || '');
    setEditPrompt('');
    setModel(defaultModel || 'gpt-image-2.6');
    setCount(1);
    setResults([]);
    setSelectedResultIdx(0);
    setError(null);
    setReplacedNotice(false);
  }, [defaultModel, target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSubmitting, onClose, target]);

  if (!target) return null;

  const activeResult = results[selectedResultIdx] || null;

  const loadLocalFile = (file: File) => {
    setError(null);
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError('仅支持 PNG、JPG 或 WebP 格式的图片文件。');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('图片文件不能超过 10 MB。');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceSrc(reader.result);
        setResults([]);
        setReplacedNotice(false);
      }
    };
    reader.onerror = () => setError('读取本地图片失败，请重试。');
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadLocalFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadLocalFile(file);
  };

  const handleSubmitEdit = async () => {
    const trimmedPrompt = editPrompt.trim();
    if (!sourceSrc) {
      setError('请先上传或选择一张需要修改的图片。');
      return;
    }
    if (!trimmedPrompt) {
      setError('请输入修改指令，例如：把墨镜换成红色镜片。');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setReplacedNotice(false);

    try {
      const imageDataUrl = await ensureDataUrl(sourceSrc);
      const response = await fetch('/api/images/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          prompt: trimmedPrompt,
          model: model.trim() || defaultModel || 'gpt-image-2.6',
          n: count,
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        code?: string;
        model?: string;
        createdAt?: number;
        images?: Array<{ src: string; revisedPrompt?: string }>;
      };

      if (!response.ok) {
        if (data.code === 'API_NOT_CONFIGURED') {
          onApiNotConfigured(data.error || null);
        }
        setError(data.error || '改图请求失败，请稍后重试。');
        return;
      }

      const returned = Array.isArray(data.images) ? data.images : [];
      if (returned.length === 0) {
        setError('接口未返回有效的修改后图像。');
        return;
      }

      setResults(returned);
      setSelectedResultIdx(0);

      const createdAt = data.createdAt || Date.now();
      const artworksToSave: GeneratedArtwork[] = returned.map((img, idx) => ({
        id: `edit-${createdAt}-${idx}`,
        src: img.src,
        prompt: `【改图】${trimmedPrompt}`,
        revisedPrompt: img.revisedPrompt,
        characterId: target.characterId,
        characterName: `${target.label}（改图）`,
        model: data.model || model,
        size: 'auto',
        quality: 'auto',
        createdAt: createdAt + idx,
      }));
      onSaveToGallery(artworksToSave);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '网络异常，改图失败。');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadResult = () => {
    if (!activeResult) return;
    const safeName = target.label.replace(/[^\w\u4e00-\u9fa5-]+/g, '_') || 'edited';
    const link = document.createElement('a');
    link.href = activeResult.src;
    link.download = `${safeName}_改图.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleReplacePanel = () => {
    if (!activeResult || !target.comicPanelId || !onReplaceComicPanel) return;
    onReplaceComicPanel(target.comicPanelId, activeResult.src, activeResult.revisedPrompt);
    setReplacedNotice(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`图片修改：${target.label}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0D]/75 p-4 sm:p-6"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#E5E5E1] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAEAE6] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#141416]">
              图片局部修改 · {target.label}
            </h2>
            <p className="mt-0.5 text-xs text-[#66666D]">
              基于 <span className="font-mono">/v1/images/edits</span> 接口，保留原图构图并按指令定向修改，修改结果自动保存至本地画廊
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="关闭改图窗口"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#66666D] transition-colors hover:bg-[#F3F3F0] hover:text-[#141416] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-[1fr_1fr]">
          {/* Left: Source Image + Edit Prompt Controls */}
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#141416]">原始参考图</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] transition-colors hover:text-[#141416]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {sourceSrc ? '更换本地图片' : '选择本地图片'}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => {
                  if (!sourceSrc) fileInputRef.current?.click();
                }}
                className={`flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border transition-colors ${
                  isDragging
                    ? 'border-[#C83E2B] bg-[#C83E2B]/5'
                    : sourceSrc
                      ? 'border-[#E5E5E1] bg-[#141416]'
                      : 'cursor-pointer border-dashed border-[#C8C8C2] bg-[#FAFAF8] hover:border-[#141416]'
                }`}
              >
                {sourceSrc ? (
                  <img
                    src={sourceSrc}
                    alt="待修改原图"
                    referrerPolicy="no-referrer"
                    className="max-h-[300px] max-w-full object-contain"
                  />
                ) : (
                  <div className="px-6 py-10 text-center">
                    <Upload className="mx-auto h-6 w-6 text-[#82828A]" />
                    <p className="mt-3 text-sm font-medium text-[#141416]">
                      点击上传或拖拽本地图片到此处
                    </p>
                    <p className="mt-1 text-xs text-[#77777F]">支持 PNG / JPG / WebP，最大 10 MB</p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="edit-prompt-input" className="block text-xs font-semibold text-[#141416]">
                修改指令
              </label>
              <textarea
                id="edit-prompt-input"
                rows={3}
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                placeholder="描述你希望改动的地方，例如：把墨镜换成红色镜片、将校服外套改成深灰色、增强雨夜反光…"
                className="w-full resize-none rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-2.5 text-sm leading-relaxed text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
              />

              {/* Quick Edit Preset Buttons */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_EDIT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setEditPrompt((prev) => (prev.trim() ? `${prev.trim()}，${preset}` : preset))
                    }
                    className="rounded-md border border-[#E5E5E1] bg-[#FAFAF8] px-2.5 py-1 text-[11px] text-[#52525B] transition-colors hover:border-[#141416] hover:text-[#141416]"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-model-input" className="block text-xs font-medium text-[#52525B]">
                  改图模型
                </label>
                <input
                  id="edit-model-input"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 font-mono text-xs text-[#141416] outline-none focus:border-[#141416] focus:bg-white"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[#52525B]">生成数量</span>
                <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-[#F2F2EE] p-1">
                  {[1, 2].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setCount(num)}
                      className={`rounded-md py-1.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                        count === num
                          ? 'bg-white text-[#141416] shadow-xs'
                          : 'text-[#66666D] hover:text-[#141416]'
                      }`}
                    >
                      {num} 张
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#C83E2B]/30 bg-[#C83E2B]/5 px-3.5 py-2.5 text-xs text-[#A32E1E]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSubmitEdit()}
              disabled={isSubmitting || !sourceSrc}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C83E2B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B23524] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" />
              )}
              {isSubmitting ? '正在修改图像…' : '开始修改图像'}
            </button>
          </div>

          {/* Right: Edited Result Comparison */}
          <div className="flex flex-col justify-between space-y-4 rounded-xl border border-[#EAEAE6] bg-[#F7F7F5] p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#141416]">修改结果预览</span>
              {activeResult && (
                <span className="text-xs text-[#52525B]">已自动存入作品画廊</span>
              )}
            </div>

            <div className="flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-lg bg-[#141416] p-3">
              {isSubmitting ? (
                <div className="text-center text-[#E4E4E7]">
                  <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#C83E2B]" />
                  <p className="mt-3 text-sm font-medium">正在按指令重绘局部细节…</p>
                </div>
              ) : activeResult ? (
                <img
                  src={activeResult.src}
                  alt="修改后的图片"
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] max-w-full rounded object-contain"
                />
              ) : (
                <div className="px-6 text-center text-xs leading-relaxed text-[#9E9EA8]">
                  输入修改指令并点击「开始修改图像」后，修改结果会显示在这里，方便与左侧原图直接对比。
                </div>
              )}
            </div>

            {results.length > 1 && (
              <div className="flex gap-2">
                {results.map((resItem, idx) => (
                  <button
                    key={`res-${idx}`}
                    type="button"
                    onClick={() => setSelectedResultIdx(idx)}
                    className={`h-14 w-14 overflow-hidden rounded-lg border ${
                      selectedResultIdx === idx
                        ? 'border-[#C83E2B] ring-2 ring-[#C83E2B]/25'
                        : 'border-[#DCDCD8] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={resItem.src}
                      alt={`改图候选 ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {activeResult && (
              <div className="space-y-2.5 border-t border-[#E5E5E1] pt-4">
                {target.comicPanelId && onReplaceComicPanel && (
                  <button
                    type="button"
                    onClick={handleReplacePanel}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#141416] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#27272A]"
                  >
                    {replacedNotice ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        已替换到漫画分镜
                      </>
                    ) : (
                      <>
                        <ArrowRight className="h-3.5 w-3.5" />
                        用此结果替换本镜漫画画面
                      </>
                    )}
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSourceSrc(activeResult.src);
                      setEditPrompt('');
                      setResults([]);
                      setReplacedNotice(false);
                    }}
                    className="flex-1 rounded-lg border border-[#DCDCD8] bg-white px-3 py-2 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F0F0EC] whitespace-nowrap"
                  >
                    以此图继续微调
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadResult}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DCDCD8] bg-white px-3.5 py-2 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F0F0EC] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    下载 PNG
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
