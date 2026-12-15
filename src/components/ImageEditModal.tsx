import {
  AlertCircle,
  ArrowRight,
  ArrowUpLeft,
  Check,
  Copy,
  Download,
  Eraser,
  GripVertical,
  ImagePlus,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import type { GeneratedArtwork } from '../types/studio';
import { apiFetch } from '../utils/apiClient';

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

interface ReferenceImageItem {
  id: string;
  src: string;
  name: string;
}

interface EditOptimizeDraft {
  originalPrompt: string;
  optimizedPrompt: string;
  highlights: string[];
  providerLabel: string;
  model: string;
  referenceCount: number;
}

const QUICK_EDIT_PRESETS = [
  '增强电影级冷色调悬疑光影与阴影层次',
  '保持构图不变，让人物神情更冷静克制',
  '精细化人物面部细节与发丝质感',
  '将背景环境调暗并增加微弱街灯反光',
];

const REFERENCE_EDIT_PRESETS = [
  '将图1中的服饰替换为图2的服装款式与配色',
  '把图2中的物品/配饰自然融合到图1对应位置',
  '保持图1构图不变，参考图2的画风与光影色调重绘',
];

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_REFERENCE_IMAGES = 4;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const INTERNAL_EDIT_DRAG_MIME = 'application/x-inkframe-edit-drag';

type EditDragSource = { kind: 'main' } | { kind: 'ref'; index: number };

async function ensureDataUrl(src: string): Promise<string> {
  if (src.startsWith('data:image/')) return src;
  const response = src.startsWith('/api/') ? await apiFetch(src) : await fetch(src);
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

function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      reject(new Error('仅支持 PNG、JPG 或 WebP 格式的图片文件。'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error('单张图片文件不能超过 10 MB。'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('读取本地图片失败，请重试。'));
    };
    reader.onerror = () => reject(new Error('读取本地图片失败，请重试。'));
    reader.readAsDataURL(file);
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
  const [referenceImages, setReferenceImages] = useState<ReferenceImageItem[]>([]);
  const [editPrompt, setEditPrompt] = useState<string>('');
  const [model, setModel] = useState<string>(defaultModel || 'gpt-image-2.6');
  const [count, setCount] = useState<number>(1);
  const [results, setResults] = useState<Array<{ src: string; revisedPrompt?: string }>>([]);
  const [selectedResultIdx, setSelectedResultIdx] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [replacedNotice, setReplacedNotice] = useState<boolean>(false);
  const [isDraggingMain, setIsDraggingMain] = useState<boolean>(false);
  const [isDraggingRef, setIsDraggingRef] = useState<boolean>(false);
  const [dragSource, setDragSource] = useState<EditDragSource | null>(null);
  const [dragTarget, setDragTarget] = useState<'main' | number | null>(null);
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);
  const [optimizeDraft, setOptimizeDraft] = useState<EditOptimizeDraft | null>(null);
  const [lastOriginalPrompt, setLastOriginalPrompt] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState<boolean>(false);

  const mainFileInputRef = useRef<HTMLInputElement | null>(null);
  const refFileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceSrcRef = useRef<string>(sourceSrc);
  const refImagesCountRef = useRef<number>(referenceImages.length);

  useEffect(() => {
    sourceSrcRef.current = sourceSrc;
  }, [sourceSrc]);

  useEffect(() => {
    refImagesCountRef.current = referenceImages.length;
  }, [referenceImages.length]);

  useEffect(() => {
    if (!target) return;
    setSourceSrc(target.imageSrc || '');
    setReferenceImages([]);
    setEditPrompt('');
    setModel(defaultModel || 'gpt-image-2.6');
    setCount(1);
    setResults([]);
    setSelectedResultIdx(0);
    setError(null);
    setReplacedNotice(false);
    setDragSource(null);
    setDragTarget(null);
    setIsOptimizing(false);
    setOptimizeError(null);
    setOptimizeDraft(null);
    setLastOriginalPrompt(null);
    setCopiedDraft(false);
  }, [defaultModel, target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length === 0) return;
      e.preventDefault();

      void (async () => {
        try {
          setError(null);
          if (!sourceSrcRef.current) {
            const firstDataUrl = await readImageFileAsDataUrl(imageFiles[0]);
            setSourceSrc(firstDataUrl);
            setResults([]);
            setReplacedNotice(false);
            if (imageFiles.length > 1) {
              const rest = imageFiles.slice(1, 1 + MAX_REFERENCE_IMAGES);
              const urls = await Promise.all(rest.map((f) => readImageFileAsDataUrl(f)));
              setReferenceImages((prev) =>
                [
                  ...prev,
                  ...urls.map((src, idx) => ({
                    id: `ref-${Date.now()}-${idx}`,
                    src,
                    name: rest[idx]?.name || `粘贴参考图 ${idx + 1}`,
                  })),
                ].slice(0, MAX_REFERENCE_IMAGES),
              );
            }
          } else {
            const remaining = MAX_REFERENCE_IMAGES - refImagesCountRef.current;
            if (remaining <= 0) {
              setError(`最多附加 ${MAX_REFERENCE_IMAGES} 张参考图片。`);
              return;
            }
            const toAdd = imageFiles.slice(0, remaining);
            const urls = await Promise.all(toAdd.map((f) => readImageFileAsDataUrl(f)));
            setReferenceImages((prev) =>
              [
                ...prev,
                ...urls.map((src, idx) => ({
                  id: `ref-${Date.now()}-${idx}`,
                  src,
                  name: toAdd[idx]?.name || `粘贴参考图 ${prev.length + idx + 1}`,
                })),
              ].slice(0, MAX_REFERENCE_IMAGES),
            );
          }
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : '粘贴图片失败。');
        }
      })();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [isSubmitting, onClose, target]);

  if (!target) return null;

  const activeResult = results[selectedResultIdx] || null;

  const handleLoadMainFile = async (file: File) => {
    setError(null);
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setSourceSrc(dataUrl);
      setResults([]);
      setReplacedNotice(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '读取本地图片失败，请重试。');
    }
  };

  const handleLoadReferenceFiles = async (fileList: FileList | File[]) => {
    setError(null);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const remaining = MAX_REFERENCE_IMAGES - referenceImages.length;
    if (remaining <= 0) {
      setError(`最多附加 ${MAX_REFERENCE_IMAGES} 张参考图片，请先删除不需要的参考图。`);
      return;
    }

    const selected = files.slice(0, remaining);
    try {
      const dataUrls = await Promise.all(selected.map((file) => readImageFileAsDataUrl(file)));
      setReferenceImages((prev) =>
        [
          ...prev,
          ...dataUrls.map((src, idx) => ({
            id: `ref-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            src,
            name: selected[idx]?.name || `参考图 ${prev.length + idx + 1}`,
          })),
        ].slice(0, MAX_REFERENCE_IMAGES),
      );
      if (files.length > remaining) {
        setError(`最多支持附加 ${MAX_REFERENCE_IMAGES} 张参考图，已自动添加前 ${remaining} 张。`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '读取参考图片失败，请重试。');
    }
  };

  const handleMainFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleLoadMainFile(file);
    e.target.value = '';
  };

  const handleRefFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void handleLoadReferenceFiles(e.target.files);
    }
    e.target.value = '';
  };

  const isInternalEditDrag = (e: DragEvent): boolean =>
    dragSource !== null || e.dataTransfer.types.includes(INTERNAL_EDIT_DRAG_MIME);

  const parseInternalDragSource = (e: DragEvent): EditDragSource | null => {
    if (dragSource) return dragSource;
    const raw = e.dataTransfer.getData(INTERNAL_EDIT_DRAG_MIME);
    if (!raw) return null;
    if (raw === 'main') return { kind: 'main' };
    if (raw.startsWith('ref:')) {
      const idx = Number.parseInt(raw.slice(4), 10);
      if (!Number.isNaN(idx)) return { kind: 'ref', index: idx };
    }
    return null;
  };

  const reorderReferenceImages = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= referenceImages.length ||
      toIdx >= referenceImages.length
    ) {
      return;
    }
    setReferenceImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const swapRefWithMain = (refIdx: number) => {
    const picked = referenceImages[refIdx];
    if (!picked) return;
    const oldMain = sourceSrc;
    setSourceSrc(picked.src);
    setReplacedNotice(false);
    if (oldMain) {
      setReferenceImages((prev) =>
        prev.map((item, idx) =>
          idx === refIdx
            ? {
                id: `main-swapped-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                src: oldMain,
                name: '原主图',
              }
            : item,
        ),
      );
    } else {
      setReferenceImages((prev) => prev.filter((_, idx) => idx !== refIdx));
    }
  };

  const clearDragIndicators = () => {
    setDragSource(null);
    setDragTarget(null);
    setIsDraggingMain(false);
    setIsDraggingRef(false);
  };

  const handleMainDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingMain(false);
    if (isInternalEditDrag(e)) {
      const src = parseInternalDragSource(e);
      if (src?.kind === 'ref') {
        swapRefWithMain(src.index);
      }
      clearDragIndicators();
      return;
    }
    const file = e.dataTransfer.files?.[0];
    if (file) void handleLoadMainFile(file);
  };

  const handleRefDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingRef(false);
    if (isInternalEditDrag(e)) {
      clearDragIndicators();
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleLoadReferenceFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveReference = (id: string) => {
    setReferenceImages((prev) => prev.filter((item) => item.id !== id));
  };

  const handleOptimizeEditPrompt = async (sourceOverride?: string) => {
    const sourcePrompt = (sourceOverride ?? editPrompt).trim();
    if (!sourcePrompt) {
      setOptimizeError('请先输入想要修改的内容，再点击优化提示词。');
      return;
    }

    setIsOptimizing(true);
    setOptimizeError(null);
    setCopiedDraft(false);

    try {
      const response = await apiFetch('/api/prompts/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: sourcePrompt,
          mode: 'edit',
          referenceCount: referenceImages.length,
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        optimizedPrompt?: string;
        highlights?: string[];
        providerLabel?: string;
        model?: string;
      };

      if (!response.ok) {
        setOptimizeError(data.error || '改图提示词优化失败，请稍后重试。');
        return;
      }

      if (!data.optimizedPrompt || !data.optimizedPrompt.trim()) {
        setOptimizeError('语言模型未返回有效的优化结果，请重试。');
        return;
      }

      setOptimizeDraft({
        originalPrompt: sourcePrompt,
        optimizedPrompt: data.optimizedPrompt.trim(),
        highlights: Array.isArray(data.highlights) ? data.highlights : [],
        providerLabel: data.providerLabel || '语言模型',
        model: data.model || '',
        referenceCount: referenceImages.length,
      });
    } catch (err: unknown) {
      setOptimizeError(
        err instanceof Error ? err.message : '网络异常，无法连接提示词优化服务。',
      );
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleApplyOptimizeDraft = () => {
    if (!optimizeDraft) return;
    const nextPrompt = optimizeDraft.optimizedPrompt.trim();
    if (!nextPrompt) return;
    setLastOriginalPrompt(optimizeDraft.originalPrompt);
    setEditPrompt(nextPrompt);
    setOptimizeDraft(null);
    setOptimizeError(null);
  };

  const handleUndoOptimize = () => {
    if (lastOriginalPrompt === null) return;
    setEditPrompt(lastOriginalPrompt);
    setLastOriginalPrompt(null);
    setOptimizeDraft(null);
    setOptimizeError(null);
  };

  const handleCopyDraft = async () => {
    if (!optimizeDraft?.optimizedPrompt.trim()) return;
    try {
      await navigator.clipboard.writeText(optimizeDraft.optimizedPrompt.trim());
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 1800);
    } catch {
      setOptimizeError('复制失败，请手动选中预览框内容复制。');
    }
  };

  const handleSubmitEdit = async () => {
    const trimmedPrompt = editPrompt.trim();
    if (!sourceSrc) {
      setError('请先上传或选择一张需要修改的主图。');
      return;
    }
    if (!trimmedPrompt) {
      setError('请输入修改指令，例如：把墨镜换成红色镜片，或参考图2替换衣服。');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setReplacedNotice(false);

    try {
      const imageDataUrl = await ensureDataUrl(sourceSrc);
      const referenceImageDataUrls = await Promise.all(
        referenceImages.map((item) => ensureDataUrl(item.src)),
      );

      const response = await apiFetch('/api/images/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          referenceImageDataUrls,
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
        images?: Array<{
          src: string;
          revisedPrompt?: string;
          r2Key?: string;
          r2DateGroup?: string;
          r2PublicUrl?: string;
        }>;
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
        r2Key: img.r2Key,
        r2DateGroup: img.r2DateGroup,
        r2PublicUrl: img.r2PublicUrl,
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

  const activePresets = referenceImages.length > 0 ? REFERENCE_EDIT_PRESETS : QUICK_EDIT_PRESETS;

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
              支持替换主图、上传多张参考图或直接 Ctrl+V 粘贴截图，结合修改指令定向重绘并自动保存至画廊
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
          {/* Left: Source Image + Additional Reference Images + Edit Prompt Controls */}
          <div className="space-y-5">
            {/* Main Image (图1) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-semibold text-[#141416]">
                    图 1 · 待修改主图
                  </span>
                  {referenceImages.length > 0 && (
                    <span className="text-[11px] text-[#82828A]">· 可拖入下方参考图互换为主图</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => mainFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DCDCD8] bg-[#FAFAF8] px-2.5 py-1 text-xs font-medium text-[#141416] transition-colors hover:border-[#141416] hover:bg-white"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {sourceSrc ? '重新上传主图' : '上传本地图片'}
                  </button>
                  {sourceSrc && (
                    <button
                      type="button"
                      onClick={() => {
                        setSourceSrc('');
                        setResults([]);
                        setReplacedNotice(false);
                      }}
                      title="清空主图"
                      className="inline-flex items-center gap-1 text-xs text-[#77777F] transition-colors hover:text-[#C83E2B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <input
                  ref={mainFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleMainFileChange}
                  className="hidden"
                />
              </div>

              <div
                draggable={Boolean(sourceSrc)}
                onDragStart={(e) => {
                  if (!sourceSrc) return;
                  setDragSource({ kind: 'main' });
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData(INTERNAL_EDIT_DRAG_MIME, 'main');
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (isInternalEditDrag(e)) {
                    if (dragSource?.kind === 'ref') {
                      e.dataTransfer.dropEffect = 'move';
                      setDragTarget('main');
                    }
                    return;
                  }
                  setIsDraggingMain(true);
                }}
                onDragLeave={() => {
                  setIsDraggingMain(false);
                  if (dragTarget === 'main') setDragTarget(null);
                }}
                onDrop={handleMainDrop}
                onDragEnd={clearDragIndicators}
                onClick={() => {
                  if (!sourceSrc) mainFileInputRef.current?.click();
                }}
                className={`relative flex min-h-[200px] items-center justify-center overflow-hidden rounded-xl border transition-all ${
                  dragTarget === 'main'
                    ? 'border-[#C83E2B] bg-[#C83E2B]/10 ring-2 ring-[#C83E2B]/40'
                    : isDraggingMain
                      ? 'border-[#C83E2B] bg-[#C83E2B]/5'
                      : sourceSrc
                        ? `cursor-grab border-[#E5E5E1] bg-[#141416] active:cursor-grabbing ${
                            dragSource?.kind === 'main' ? 'opacity-55' : ''
                          }`
                        : 'cursor-pointer border-dashed border-[#C8C8C2] bg-[#FAFAF8] hover:border-[#141416]'
                }`}
              >
                {sourceSrc ? (
                  <>
                    <img
                      src={sourceSrc}
                      alt="待修改主图"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="max-h-[240px] max-w-full select-none object-contain"
                    />
                    <span className="pointer-events-none absolute top-2.5 left-2.5 rounded bg-black/75 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-white">
                      图 1
                    </span>
                    {dragTarget === 'main' && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55">
                        <span className="rounded-lg bg-[#C83E2B] px-3 py-1.5 text-xs font-semibold text-white">
                          松开即可设为图 1 主图
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="px-6 py-8 text-center">
                    <Upload className="mx-auto h-6 w-6 text-[#82828A]" />
                    <p className="mt-2.5 text-sm font-medium text-[#141416]">
                      {dragTarget === 'main'
                        ? '松开即可将此参考图设为图 1 主图'
                        : '点击上传、拖拽或粘贴（Ctrl+V）待修改图片'}
                    </p>
                    <p className="mt-1 text-xs text-[#77777F]">支持 PNG / JPG / WebP，最大 10 MB</p>
                  </div>
                )}
              </div>
            </div>

            {/* Additional Reference Images Upload (图2 ~ 图5, drag-and-drop reorderable & swappable with 图1) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-semibold text-[#141416]">
                    上传参考图片（可选）
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#77777F]">
                    {referenceImages.length}/{MAX_REFERENCE_IMAGES}
                  </span>
                  {referenceImages.length > 0 && (
                    <span className="text-[11px] text-[#82828A]">· 拖拽调序或拖至图1互换</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {referenceImages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setReferenceImages([])}
                      className="text-xs text-[#77777F] transition-colors hover:text-[#C83E2B]"
                    >
                      清空参考图
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => refFileInputRef.current?.click()}
                    disabled={referenceImages.length >= MAX_REFERENCE_IMAGES}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DCDCD8] bg-[#FAFAF8] px-2.5 py-1 text-xs font-medium text-[#141416] transition-colors hover:border-[#141416] hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    添加参考图
                  </button>
                </div>
                <input
                  ref={refFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={handleRefFileChange}
                  className="hidden"
                />
              </div>

              <div
                onDragOver={(e) => {
                  if (isInternalEditDrag(e)) return;
                  e.preventDefault();
                  setIsDraggingRef(true);
                }}
                onDragLeave={() => setIsDraggingRef(false)}
                onDrop={handleRefDrop}
                className={`rounded-xl border p-3 transition-colors ${
                  isDraggingRef
                    ? 'border-[#C83E2B] bg-[#C83E2B]/5'
                    : 'border-dashed border-[#D6D6D0] bg-[#FAFAF8]'
                }`}
              >
                {referenceImages.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => refFileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2.5 py-3 text-left transition-colors hover:text-[#141416]"
                  >
                    <ImagePlus className="h-4 w-4 shrink-0 text-[#82828A]" />
                    <span className="text-xs text-[#66666D]">
                      上传衣服、配饰、角色外貌或画风参考图（支持多选、拖拽或直接 Ctrl+V 粘贴）
                    </span>
                  </button>
                ) : (
                  <div className="grid grid-cols-4 gap-2.5">
                    {referenceImages.map((item, idx) => {
                      const isBeingDragged =
                        dragSource?.kind === 'ref' && dragSource.index === idx;
                      const isDropTarget =
                        dragTarget === idx &&
                        dragSource !== null &&
                        !(dragSource.kind === 'ref' && dragSource.index === idx);

                      return (
                        <div
                          key={item.id}
                          draggable
                          onDragStart={(e) => {
                            setDragSource({ kind: 'ref', index: idx });
                            setDragTarget(idx);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData(INTERNAL_EDIT_DRAG_MIME, `ref:${idx}`);
                          }}
                          onDragOver={(e) => {
                            if (!isInternalEditDrag(e)) return;
                            e.preventDefault();
                            e.stopPropagation();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragTarget !== idx) setDragTarget(idx);
                          }}
                          onDrop={(e) => {
                            if (!isInternalEditDrag(e)) return;
                            e.preventDefault();
                            e.stopPropagation();
                            const src = parseInternalDragSource(e);
                            if (src?.kind === 'ref') {
                              reorderReferenceImages(src.index, idx);
                            } else if (src?.kind === 'main') {
                              swapRefWithMain(idx);
                            }
                            clearDragIndicators();
                          }}
                          onDragEnd={clearDragIndicators}
                          title={`拖动可调整图 ${idx + 2} 顺序，或拖至上方图 1 框内设为主图`}
                          className={`group relative aspect-square cursor-grab overflow-hidden rounded-lg border bg-[#141416] transition-all active:cursor-grabbing ${
                            isBeingDragged
                              ? 'scale-[0.96] border-[#141416] opacity-45'
                              : isDropTarget
                                ? 'border-[#C83E2B] ring-2 ring-[#C83E2B]/40'
                                : 'border-[#DCDCD8] hover:border-[#82828A]'
                          }`}
                        >
                          <img
                            src={item.src}
                            alt={item.name}
                            draggable={false}
                            referrerPolicy="no-referrer"
                            className="h-full w-full select-none object-cover"
                          />
                          <span className="pointer-events-none absolute top-1 left-1 flex h-5 w-5 items-center justify-center rounded bg-black/60 text-white/90 opacity-0 transition-opacity group-hover:opacity-100">
                            <GripVertical className="h-3 w-3" />
                          </span>
                          <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-white">
                            图 {idx + 2}
                          </span>
                          <button
                            type="button"
                            onClick={() => swapRefWithMain(idx)}
                            title="设为图 1 主图"
                            aria-label={`将图 ${idx + 2} 设为图 1 主图`}
                            className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded bg-black/75 text-white opacity-0 transition-all hover:bg-[#141416] group-hover:opacity-100 focus-visible:opacity-100"
                          >
                            <ArrowUpLeft className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveReference(item.id)}
                            aria-label={`移除图 ${idx + 2}`}
                            className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white transition-colors hover:bg-[#C83E2B]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}

                    {referenceImages.length < MAX_REFERENCE_IMAGES && (
                      <button
                        type="button"
                        onClick={() => refFileInputRef.current?.click()}
                        className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#C8C8C2] bg-white text-[#66666D] transition-colors hover:border-[#141416] hover:text-[#141416]"
                      >
                        <ImagePlus className="h-4 w-4" />
                        <span className="text-[11px]">继续添加</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Edit Prompt */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="edit-prompt-input" className="block text-xs font-semibold text-[#141416]">
                  修改指令
                </label>
                <div className="flex items-center gap-2">
                  {lastOriginalPrompt !== null && (
                    <button
                      type="button"
                      onClick={handleUndoOptimize}
                      disabled={isOptimizing || isSubmitting}
                      className="inline-flex items-center gap-1 text-xs text-[#66666D] transition-colors hover:text-[#141416] disabled:opacity-45 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      撤销优化
                    </button>
                  )}
                  {editPrompt.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditPrompt('');
                        setLastOriginalPrompt(null);
                        setOptimizeDraft(null);
                        setOptimizeError(null);
                      }}
                      disabled={isOptimizing || isSubmitting}
                      className="inline-flex items-center gap-1 text-xs text-[#77777F] transition-colors hover:text-[#141416] disabled:opacity-45 whitespace-nowrap"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      清空
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleOptimizeEditPrompt()}
                    disabled={isOptimizing || isSubmitting || !editPrompt.trim()}
                    title="调用语言大模型精准优化局部修改指令，强化原图一致性与光影融合"
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#C83E2B]/35 bg-[#C83E2B]/5 px-2.5 py-1 text-xs font-medium text-[#B23524] transition-colors hover:border-[#C83E2B] hover:bg-[#C83E2B]/10 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                  >
                    {isOptimizing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    {isOptimizing ? '正在优化…' : '优化提示词'}
                  </button>
                </div>
              </div>

              <textarea
                id="edit-prompt-input"
                rows={3}
                value={editPrompt}
                onChange={(e) => {
                  setEditPrompt(e.target.value);
                  if (optimizeError) setOptimizeError(null);
                }}
                placeholder={
                  referenceImages.length > 0
                    ? '结合图片编号描述修改需求，例如：把图1人物的墨镜换成图2中的款式，保留背景不变…'
                    : '描述你希望改动的地方，例如：把墨镜换成红色镜片、将校服外套改成深灰色、增强雨夜反光…'
                }
                className="w-full resize-none rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-2.5 text-sm leading-relaxed text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
              />

              {optimizeError && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 rounded-lg border border-[#C83E2B]/30 bg-[#C83E2B]/5 px-3 py-2 text-xs leading-relaxed text-[#A32E1E]"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{optimizeError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOptimizeError(null)}
                    aria-label="关闭提示"
                    className="shrink-0 text-[#A32E1E]/75 hover:text-[#A32E1E]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Inline AI Edit Prompt Optimization Preview & Compare Panel */}
              {optimizeDraft && (
                <div className="space-y-3 rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#141416]">改图指令优化预览</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#77777F]">
                        <span>{optimizeDraft.providerLabel}</span>
                        {optimizeDraft.model && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{optimizeDraft.model}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-sans">
                          {optimizeDraft.referenceCount > 0
                            ? `图1 + ${optimizeDraft.referenceCount} 张参考图`
                            : '单图局部修改'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{optimizeDraft.optimizedPrompt.trim().length} 字</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOptimizeDraft(null)}
                      aria-label="关闭优化预览"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#77777F] transition-colors hover:bg-[#EEEEEA] hover:text-[#141416]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    aria-label="优化后的改图指令预览"
                    value={optimizeDraft.optimizedPrompt}
                    onChange={(e) =>
                      setOptimizeDraft((prev) =>
                        prev ? { ...prev, optimizedPrompt: e.target.value } : null,
                      )
                    }
                    className="w-full resize-y rounded-lg border border-[#E5E5E1] bg-white px-3 py-2 text-xs leading-relaxed text-[#141416] outline-none transition-colors focus:border-[#141416]"
                  />

                  {optimizeDraft.highlights.length > 0 && (
                    <div className="space-y-1 text-xs leading-relaxed text-[#52525B]">
                      {optimizeDraft.highlights.map((item, idx) => (
                        <p key={`edit-opt-hl-${idx}`} className="flex items-start gap-1.5">
                          <span className="font-mono text-[#82828A]" aria-hidden="true">
                            ·
                          </span>
                          <span>{item}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAEAE6] pt-2.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleOptimizeEditPrompt(optimizeDraft.originalPrompt)}
                        disabled={isOptimizing}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DCDCD8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] disabled:opacity-50 whitespace-nowrap"
                      >
                        <RefreshCw className={`h-3 w-3 ${isOptimizing ? 'animate-spin' : ''}`} />
                        重新优化
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyDraft()}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DCDCD8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
                      >
                        {copiedDraft ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedDraft ? '已复制' : '复制'}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOptimizeDraft(null)}
                        className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#66666D] transition-colors hover:text-[#141416] whitespace-nowrap"
                      >
                        放弃
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyOptimizeDraft}
                        className="inline-flex items-center gap-1 rounded-md bg-[#141416] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap"
                      >
                        <Check className="h-3.5 w-3.5" />
                        采用此指令
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Edit Preset Buttons */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activePresets.map((preset) => (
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
              {isSubmitting
                ? '正在修改图像…'
                : referenceImages.length > 0
                  ? `结合 ${referenceImages.length + 1} 张图开始修改`
                  : '开始修改图像'}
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
                  <p className="mt-3 text-sm font-medium">正在按指令与参考图重绘局部细节…</p>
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
                  可上传参考图片（服装、道具、画风等）并输入修改指令，点击「开始修改图像」后结果将在此呈现。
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
                      setOptimizeDraft(null);
                      setOptimizeError(null);
                      setLastOriginalPrompt(null);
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
