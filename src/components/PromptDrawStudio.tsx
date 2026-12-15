import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Eraser,
  Expand,
  GripVertical,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import { QUALITY_OPTIONS, SIZE_OPTIONS } from '../data/characters';
import type {
  CanvasSizeValue,
  GeneratedArtwork,
  QualityValue,
} from '../types/studio';
import { apiFetch } from '../utils/apiClient';

export const PROMPT_DRAW_CATEGORY_ID = 'prompt-draw';

interface OptimizeDraft {
  originalPrompt: string;
  optimizedPrompt: string;
  highlights: string[];
  providerLabel: string;
  model: string;
  styleId: string;
  styleLabel: string;
}

interface StylePreset {
  id: string;
  label: string;
  suffix: string;
}

export interface DrawReferenceImage {
  id: string;
  src: string;
  name: string;
  r2Key?: string;
}

const MAX_REFERENCE_IMAGES = 4;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const INTERNAL_REF_DRAG_MIME = 'application/x-inkframe-draw-ref-index';

function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      reject(new Error('仅支持 PNG、JPG 或 WebP 格式的参考图片。'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error('单张参考图片不能超过 10 MB。'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('读取参考图片失败，请重试。'));
    };
    reader.onerror = () => reject(new Error('读取参考图片失败，请重试。'));
    reader.readAsDataURL(file);
  });
}

const STYLE_PRESETS: StylePreset[] = [
  { id: 'none', label: '原样绘制', suffix: '' },
  {
    id: 'cinematic',
    label: '电影写实',
    suffix: '电影级写实摄影质感，自然光影层次，景深通透，35mm 胶片细节，高清画质',
  },
  {
    id: 'manhua',
    label: '国漫厚涂',
    suffix: '现代精致半写实国漫厚涂插画，线条干净利落，氛围光影细腻，高精细度',
  },
  {
    id: 'anime',
    label: '日系赛璐璐',
    suffix: '高质量日系动画电影赛璐璐画风，通透光影，色彩明快柔和，细腻背景细节',
  },
  {
    id: 'ink',
    label: '水墨国风',
    suffix: '现代东方新国风水墨插画，宣纸肌理与留白意境，墨色晕染层次分明，克制雅致',
  },
  {
    id: 'cyber',
    label: '霓虹夜色',
    suffix: '雨夜都市霓虹光影，潮湿地面反射，高对比度电影暗调，精细材质纹理',
  },
];

const SAMPLE_PROMPTS = [
  {
    label: '戴墨镜的赛博猫',
    text: '一只戴着反光墨镜的橘猫坐在雨夜霓虹街头，潮湿沥青路面映出红蓝霓虹灯光，电影级特写镜头，毛发清晰细腻',
  },
  {
    label: '雨夜街角咖啡馆',
    text: '深夜细雨中的老城街角独立咖啡馆，温暖琥珀色灯光从落地玻璃窗透出，街道湿润反光，安静治愈的电影感画面',
  },
  {
    label: '云海山巅古亭',
    text: '清晨群山云海之巅的一座木质古亭，微光穿透晨雾洒在青瓦飞檐上，远山如黛，写意东方美学构图',
  },
  {
    label: '窗边阳光橘猫',
    text: '午后斜射阳光照进木质书房，一只慵懒的橘猫蜷缩在摊开的旧书旁打盹，空气中漂浮细微尘埃，温暖柔和胶片质感',
  },
];

interface PromptDrawStudioProps {
  prompt: string;
  onPromptChange: (val: string) => void;
  referenceImages: DrawReferenceImage[];
  onReferenceImagesChange: (next: DrawReferenceImage[]) => void;
  styleId?: string;
  onStyleIdChange?: (val: string) => void;
  sessionResetKey?: number;
  size: CanvasSizeValue;
  onSizeChange: (val: CanvasSizeValue) => void;
  quality: QualityValue;
  onQualityChange: (val: QualityValue) => void;
  count: number;
  onCountChange: (val: number) => void;
  model: string;
  onModelChange: (val: string) => void;
  isGenerating: boolean;
  errorMessage: string | null;
  history: GeneratedArtwork[];
  activeArtwork: GeneratedArtwork | null;
  onSelectArtwork: (id: string) => void;
  onGenerate: (styleSuffix: string) => Promise<void>;
  onNewSession?: () => void;
  onOpenLightbox: (artwork: GeneratedArtwork) => void;
  onDownload: (artwork: GeneratedArtwork) => void;
  onEditArtwork: (artwork: GeneratedArtwork) => void;
  onUploadToEdit: () => void;
  onOpenGallery?: () => void;
  onStyleSuffixChange?: (suffix: string) => void;
}

export function PromptDrawStudio({
  prompt,
  onPromptChange,
  referenceImages,
  onReferenceImagesChange,
  styleId,
  onStyleIdChange,
  sessionResetKey = 0,
  size,
  onSizeChange,
  quality,
  onQualityChange,
  count,
  onCountChange,
  model,
  onModelChange,
  isGenerating,
  errorMessage,
  history,
  activeArtwork,
  onSelectArtwork,
  onGenerate,
  onNewSession,
  onOpenLightbox,
  onDownload,
  onEditArtwork,
  onUploadToEdit,
  onOpenGallery,
  onStyleSuffixChange,
}: PromptDrawStudioProps) {
  const [internalStyleId, setInternalStyleId] = useState<string>('none');
  const selectedStyleId = styleId ?? internalStyleId;
  const setSelectedStyleId = (nextId: string) => {
    if (onStyleIdChange) onStyleIdChange(nextId);
    else setInternalStyleId(nextId);
  };

  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);
  const [refUploadError, setRefUploadError] = useState<string | null>(null);
  const [isDraggingRef, setIsDraggingRef] = useState<boolean>(false);
  const [draggedRefIdx, setDraggedRefIdx] = useState<number | null>(null);
  const [dragOverRefIdx, setDragOverRefIdx] = useState<number | null>(null);
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);
  const [optimizeDraft, setOptimizeDraft] = useState<OptimizeDraft | null>(null);
  const [copiedDraft, setCopiedDraft] = useState<boolean>(false);
  const [lastOriginalPrompt, setLastOriginalPrompt] = useState<string | null>(null);
  const [appliedOptimizedStyleId, setAppliedOptimizedStyleId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const refFileInputRef = useRef<HTMLInputElement | null>(null);
  const referenceImagesRef = useRef<DrawReferenceImage[]>(referenceImages);

  useEffect(() => {
    referenceImagesRef.current = referenceImages;
  }, [referenceImages]);

  useEffect(() => {
    setOptimizeDraft(null);
    setOptimizeError(null);
    setLastOriginalPrompt(null);
    setAppliedOptimizedStyleId(null);
    setRefUploadError(null);
    setDraggedRefIdx(null);
    setDragOverRefIdx(null);
    const matched = STYLE_PRESETS.find((s) => s.id === selectedStyleId) || STYLE_PRESETS[0];
    onStyleSuffixChange?.(matched.suffix);
  }, [sessionResetKey]);

  const selectedStyle =
    STYLE_PRESETS.find((s) => s.id === selectedStyleId) || STYLE_PRESETS[0];
  const activeSizeOption =
    SIZE_OPTIONS.find((opt) => opt.value === size) || SIZE_OPTIONS[0];

  const addReferenceFiles = async (fileList: FileList | File[]) => {
    setRefUploadError(null);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const current = referenceImagesRef.current;
    const remaining = MAX_REFERENCE_IMAGES - current.length;
    if (remaining <= 0) {
      setRefUploadError(`最多上传 ${MAX_REFERENCE_IMAGES} 张参考图，请先删除不需要的图片。`);
      return;
    }

    const toProcess = files.slice(0, remaining);
    try {
      const urls = await Promise.all(toProcess.map((file) => readImageFileAsDataUrl(file)));
      const added: DrawReferenceImage[] = urls.map((src, idx) => ({
        id: `draw-ref-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        src,
        name: toProcess[idx]?.name || `参考图 ${current.length + idx + 1}`,
      }));
      onReferenceImagesChange([...current, ...added].slice(0, MAX_REFERENCE_IMAGES));
      if (files.length > remaining) {
        setRefUploadError(`最多支持 ${MAX_REFERENCE_IMAGES} 张参考图，已自动添加前 ${remaining} 张。`);
      }
    } catch (err: unknown) {
      setRefUploadError(err instanceof Error ? err.message : '读取参考图片失败。');
    }
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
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
      void addReferenceFiles(imageFiles);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const handleRefFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void addReferenceFiles(e.target.files);
    }
    e.target.value = '';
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
    const next = [...referenceImages];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onReferenceImagesChange(next);
  };

  const isInternalRefDrag = (e: DragEvent): boolean =>
    draggedRefIdx !== null || e.dataTransfer.types.includes(INTERNAL_REF_DRAG_MIME);

  const handleRefDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingRef(false);
    if (isInternalRefDrag(e)) {
      setDraggedRefIdx(null);
      setDragOverRefIdx(null);
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void addReferenceFiles(e.dataTransfer.files);
    }
  };

  const handleUseArtworkAsReference = (artwork: GeneratedArtwork) => {
    setRefUploadError(null);
    if (referenceImages.length >= MAX_REFERENCE_IMAGES) {
      setRefUploadError(`参考图已满（最多 ${MAX_REFERENCE_IMAGES} 张），请先移除一张再添加。`);
      return;
    }
    onReferenceImagesChange([
      ...referenceImages,
      {
        id: `draw-ref-art-${Date.now()}`,
        src: artwork.src,
        name: artwork.characterName || '历史成图',
      },
    ]);
  };

  const handleSelectStyle = (style: StylePreset) => {
    setSelectedStyleId(style.id);
    if (appliedOptimizedStyleId && appliedOptimizedStyleId !== style.id) {
      setAppliedOptimizedStyleId(null);
      onStyleSuffixChange?.(style.suffix);
    } else if (appliedOptimizedStyleId === style.id) {
      onStyleSuffixChange?.('');
    } else {
      onStyleSuffixChange?.(style.suffix);
    }
  };

  const handleOptimizePrompt = async (sourcePromptOverride?: string) => {
    const baseText = (sourcePromptOverride ?? prompt).trim();
    if (!baseText) {
      setOptimizeError('请先输入一段画面描述，再点击优化提示词。');
      textareaRef.current?.focus();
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
          prompt: baseText,
          styleLabel: selectedStyle.label,
          styleSuffix: selectedStyle.suffix,
          aspectRatio: `${activeSizeOption.label} (${activeSizeOption.ratioLabel})`,
          referenceCount: referenceImages.length,
        }),
      });

      const data = (await response.json()) as {
        optimizedPrompt?: string;
        highlights?: string[];
        providerLabel?: string;
        model?: string;
        error?: string;
      };

      if (!response.ok || !data.optimizedPrompt) {
        setOptimizeError(data.error || '提示词优化失败，请稍后重试。');
        return;
      }

      setOptimizeDraft({
        originalPrompt: baseText,
        optimizedPrompt: data.optimizedPrompt,
        highlights: Array.isArray(data.highlights) ? data.highlights : [],
        providerLabel: data.providerLabel || '语言模型',
        model: data.model || '',
        styleId: selectedStyle.id,
        styleLabel: selectedStyle.label,
      });
    } catch {
      setOptimizeError('网络异常，无法连接提示词优化服务，请稍后重试。');
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleApplyOptimizeDraft = () => {
    if (!optimizeDraft) return;
    const cleaned = optimizeDraft.optimizedPrompt.trim();
    if (!cleaned) return;
    setLastOriginalPrompt(prompt);
    onPromptChange(cleaned);
    if (optimizeDraft.styleId !== 'none' && optimizeDraft.styleId === selectedStyleId) {
      setAppliedOptimizedStyleId(optimizeDraft.styleId);
      onStyleSuffixChange?.('');
    } else {
      setAppliedOptimizedStyleId(null);
    }
    setOptimizeDraft(null);
    setOptimizeError(null);
  };

  const handleUndoOptimizedPrompt = () => {
    if (lastOriginalPrompt === null) return;
    onPromptChange(lastOriginalPrompt);
    setLastOriginalPrompt(null);
    setAppliedOptimizedStyleId(null);
    onStyleSuffixChange?.(selectedStyle.suffix);
  };

  const handleCopyDraft = async () => {
    if (!optimizeDraft?.optimizedPrompt.trim()) return;
    try {
      await navigator.clipboard.writeText(optimizeDraft.optimizedPrompt.trim());
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 1800);
    } catch {
      setCopiedDraft(false);
    }
  };

  const effectiveStyleSuffix =
    appliedOptimizedStyleId === selectedStyleId ? '' : selectedStyle.suffix;

  const handleSubmit = () => {
    void onGenerate(effectiveStyleSuffix);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isGenerating) {
        handleSubmit();
      }
    }
  };

  const handleCopyCurrentPrompt = async () => {
    const text = activeArtwork?.prompt || prompt.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const formattedTime = activeArtwork
    ? new Date(activeArtwork.createdAt).toLocaleString('zh-CN', {
        hour12: false,
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[410px_1fr] xl:gap-9">
      {/* Left Column: Prompt Composer & Drawing Controls */}
      <section className="space-y-6 rounded-2xl border border-[#E5E5E1] bg-white p-6">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141416]">
              提示词画图
            </h1>
            <p className="mt-1 text-xs text-[#66666D]">
              输入画面描述并可上传参考图，按 Ctrl / Cmd + Enter 快速出图
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {onNewSession && (
              <button
                type="button"
                onClick={onNewSession}
                disabled={isGenerating}
                title="保存当前进度并清空提示词与参考图，开始全新画图"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] transition-colors hover:text-[#141416] disabled:opacity-45 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                新画图
              </button>
            )}
            <button
              type="button"
              onClick={onUploadToEdit}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#C83E2B] transition-colors hover:text-[#B23524] whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              上传改图
            </button>
          </div>
        </div>

        {/* Prompt Input */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="draw-prompt-input" className="text-sm font-semibold text-[#141416]">
              画面提示词
            </label>
            <div className="flex items-center gap-2.5 text-xs text-[#66666D]">
              <span className="font-mono tabular-nums text-[#82828A]">
                {prompt.trim().length} 字
              </span>
              {lastOriginalPrompt !== null && (
                <button
                  type="button"
                  onClick={handleUndoOptimizedPrompt}
                  className="inline-flex items-center gap-1 text-[#52525B] transition-colors hover:text-[#141416] whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  撤销优化
                </button>
              )}
              {prompt.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onPromptChange('');
                    setLastOriginalPrompt(null);
                    setAppliedOptimizedStyleId(null);
                    setOptimizeDraft(null);
                    setOptimizeError(null);
                    onStyleSuffixChange?.(selectedStyle.suffix);
                    textareaRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-1 text-[#52525B] transition-colors hover:text-[#141416] whitespace-nowrap"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  清空
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleOptimizePrompt()}
                disabled={isOptimizing || isGenerating || !prompt.trim()}
                title="结合当前画风与比例，调用语言大模型扩写构图、光影与材质细节"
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
            id="draw-prompt-input"
            ref={textareaRef}
            rows={5}
            value={prompt}
            onChange={(e) => {
              onPromptChange(e.target.value);
              if (optimizeError) setOptimizeError(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              referenceImages.length > 0
                ? '结合下方参考图描述你想生成的画面，例如：保持图1人物外貌与服装，坐在雨夜咖啡馆窗边…'
                : '例如：一只戴着红色墨镜的猫站在雨夜霓虹街头，电影特写镜头，毛发清晰细腻…'
            }
            className="w-full resize-y rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-3 text-sm leading-relaxed text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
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

          {/* Inline AI Prompt Optimization Preview & Compare Panel */}
          {optimizeDraft && (
            <div className="space-y-3 rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#141416]">提示词优化预览</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#77777F]">
                    <span>{optimizeDraft.providerLabel}</span>
                    {optimizeDraft.model && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{optimizeDraft.model}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">{optimizeDraft.styleLabel}</span>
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
                aria-label="优化后的提示词预览"
                value={optimizeDraft.optimizedPrompt}
                onChange={(e) =>
                  setOptimizeDraft((prev) =>
                    prev ? { ...prev, optimizedPrompt: e.target.value } : null,
                  )
                }
                className="w-full resize-y rounded-lg border border-[#E5E5E1] bg-white px-3 py-2.5 text-xs leading-relaxed text-[#141416] outline-none transition-colors focus:border-[#141416]"
              />

              {optimizeDraft.highlights.length > 0 && (
                <div className="space-y-1 text-xs leading-relaxed text-[#52525B]">
                  {optimizeDraft.highlights.map((item, idx) => (
                    <p key={`opt-hl-${idx}`} className="flex items-start gap-1.5">
                      <span className="font-mono text-[#82828A]" aria-hidden="true">
                        ·
                      </span>
                      <span>{item}</span>
                    </p>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAEAE6] pt-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleOptimizePrompt(optimizeDraft.originalPrompt)}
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
                    采用此提示词
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Quick Example Prompts */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[#77777F]">试试示例提示词</span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    onPromptChange(sample.text);
                    setLastOriginalPrompt(null);
                    setAppliedOptimizedStyleId(null);
                    setOptimizeDraft(null);
                    setOptimizeError(null);
                    onStyleSuffixChange?.(selectedStyle.suffix);
                  }}
                  className="rounded-md border border-[#E5E5E1] bg-[#FAFAF8] px-2.5 py-1 text-xs text-[#3F3F46] transition-colors hover:border-[#141416] hover:bg-white hover:text-[#141416]"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <hr className="border-[#EEEEEA]" />

        {/* Reference Images Upload (Optional, up to 4, drag-and-drop reorderable) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold text-[#141416]">参考图（可选）</span>
              <span className="font-mono text-[11px] tabular-nums text-[#77777F]">
                {referenceImages.length}/{MAX_REFERENCE_IMAGES}
              </span>
              {referenceImages.length > 1 && (
                <span className="text-[11px] text-[#82828A]">· 拖拽调序</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {referenceImages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onReferenceImagesChange([]);
                    setRefUploadError(null);
                  }}
                  className="text-xs text-[#77777F] transition-colors hover:text-[#C83E2B]"
                >
                  清空
                </button>
              )}
              <button
                type="button"
                onClick={() => refFileInputRef.current?.click()}
                disabled={referenceImages.length >= MAX_REFERENCE_IMAGES}
                className="inline-flex items-center gap-1 rounded-md border border-[#DCDCD8] bg-[#FAFAF8] px-2.5 py-1 text-xs font-medium text-[#141416] transition-colors hover:border-[#141416] hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                上传参考图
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
              if (isInternalRefDrag(e)) return;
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
                className="flex w-full items-center justify-center gap-2 py-2.5 text-left transition-colors hover:text-[#141416]"
              >
                <ImagePlus className="h-4 w-4 shrink-0 text-[#82828A]" />
                <span className="text-xs text-[#66666D]">
                  上传人物、构图或画风参考图（支持多选、拖拽或 Ctrl+V 粘贴）
                </span>
              </button>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {referenceImages.map((item, idx) => {
                  const isBeingDragged = draggedRefIdx === idx;
                  const isDropTarget =
                    dragOverRefIdx === idx && draggedRefIdx !== null && draggedRefIdx !== idx;

                  return (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedRefIdx(idx);
                        setDragOverRefIdx(idx);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData(INTERNAL_REF_DRAG_MIME, String(idx));
                      }}
                      onDragOver={(e) => {
                        if (!isInternalRefDrag(e)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverRefIdx !== idx) {
                          setDragOverRefIdx(idx);
                        }
                      }}
                      onDrop={(e) => {
                        if (!isInternalRefDrag(e)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const fromRaw = e.dataTransfer.getData(INTERNAL_REF_DRAG_MIME);
                        const fromIdx =
                          draggedRefIdx !== null ? draggedRefIdx : Number.parseInt(fromRaw, 10);
                        if (!Number.isNaN(fromIdx)) {
                          reorderReferenceImages(fromIdx, idx);
                        }
                        setDraggedRefIdx(null);
                        setDragOverRefIdx(null);
                      }}
                      onDragEnd={() => {
                        setDraggedRefIdx(null);
                        setDragOverRefIdx(null);
                      }}
                      title={`拖动可调整图 ${idx + 1} 的顺序`}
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
                        图 {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onReferenceImagesChange(referenceImages.filter((r) => r.id !== item.id))
                        }
                        aria-label={`移除图 ${idx + 1}`}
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

          {refUploadError && (
            <p className="text-xs text-[#A32E1E]">{refUploadError}</p>
          )}
        </div>

        <hr className="border-[#EEEEEA]" />

        {/* Optional Art Style Selector */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-[#141416]">画风倾向</span>
            <span className="text-xs text-[#77777F]">
              {appliedOptimizedStyleId === selectedStyle.id && selectedStyle.id !== 'none'
                ? `已融入「${selectedStyle.label}」优化文案`
                : selectedStyle.id === 'none'
                  ? '完全按你的提示词绘制'
                  : `附加「${selectedStyle.label}」质感`}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {STYLE_PRESETS.map((style) => {
              const active = selectedStyleId === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => handleSelectStyle(style)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#141416] bg-[#141416] text-white'
                      : 'border-[#E5E5E1] bg-[#FAFAF8] text-[#141416] hover:border-[#C8C8C2]'
                  }`}
                >
                  {style.label}
                </button>
              );
            })}
          </div>
        </div>

        <hr className="border-[#EEEEEA]" />

        {/* Canvas Ratio & Parameters */}
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-[#141416]">画布比例</span>
              <span className="font-mono text-xs tabular-nums text-[#77777F]">
                {activeSizeOption.ratioLabel}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SIZE_OPTIONS.map((option) => {
                const active = size === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onSizeChange(option.value)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#141416] bg-[#141416] text-white'
                        : 'border-[#E5E5E1] bg-[#FAFAF8] text-[#141416] hover:border-[#C8C8C2]'
                    }`}
                  >
                    <div className="text-xs font-semibold whitespace-nowrap">{option.label}</div>
                    <div
                      className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                        active ? 'text-white/70' : 'text-[#82828A]'
                      }`}
                    >
                      {option.ratioLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-medium text-[#52525B]">画质</span>
              <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-[#F2F2EE] p-1">
                {QUALITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onQualityChange(opt.value)}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      quality === opt.value
                        ? 'bg-white text-[#141416] shadow-xs'
                        : 'text-[#66666D] hover:text-[#141416]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#52525B]">生成数量</span>
              <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-[#F2F2EE] p-1">
                {[1, 2, 4].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => onCountChange(num)}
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

          <div>
            <label htmlFor="draw-model-input" className="block text-xs font-medium text-[#52525B]">
              生图模型
            </label>
            <input
              id="draw-model-input"
              type="text"
              value={model}
              onChange={(e) => onModelChange(e.target.value)}
              placeholder="gpt-image-2.6"
              className="mt-1.5 w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 font-mono text-xs text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
            />
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-[#C83E2B]/30 bg-[#C83E2B]/5 px-3.5 py-2.5 text-xs leading-relaxed text-[#A32E1E]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={isGenerating}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C83E2B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B23524] disabled:cursor-not-allowed disabled:opacity-65"
        >
          {isGenerating && <Loader2 className="h-4 w-4 animate-spin" />}
          {isGenerating
            ? '正在绘制图像…'
            : referenceImages.length > 0
              ? `结合 ${referenceImages.length} 张参考图开始画图`
              : '开始画图'}
        </button>
      </section>

      {/* Right Column: Live Drawing Canvas & History */}
      <section className="space-y-6">
        <div className="rounded-2xl border border-[#E5E5E1] bg-white p-6 lg:p-8">
          {/* Canvas Header */}
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-4 border-b border-[#EEEEEA] pb-4">
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#141416]">
                {activeArtwork ? '成图预览' : '等待开始绘制'}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[#77777F]">
                {activeArtwork ? (
                  <>
                    <span>{activeArtwork.model}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeArtwork.size}</span>
                    <span aria-hidden="true">·</span>
                    <span>画质 {activeArtwork.quality}</span>
                    {formattedTime && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formattedTime}</span>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <span>{model || 'gpt-image-2.6'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeSizeOption.label} ({activeSizeOption.ratioLabel})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">支持纯文字或上传参考图生图</span>
                  </>
                )}
              </div>
            </div>

            {activeArtwork && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleUseArtworkAsReference(activeArtwork)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD8] px-3 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  设为参考图
                </button>
                <button
                  type="button"
                  onClick={() => onEditArtwork(activeArtwork)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C83E2B]/40 bg-[#C83E2B]/5 px-3 py-1.5 text-xs font-medium text-[#B23524] transition-colors hover:bg-[#C83E2B]/10 whitespace-nowrap"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  局部改图
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLightbox(activeArtwork)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD8] px-3 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
                >
                  <Expand className="h-3.5 w-3.5" />
                  查看大图
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(activeArtwork)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#141416] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  下载 PNG
                </button>
              </div>
            )}
          </div>

          {/* Main Image Stage */}
          <div className="flex min-h-[520px] items-center justify-center rounded-xl bg-[#F2F2EE] p-5 sm:p-8">
            {isGenerating ? (
              <div
                className={`flex w-full max-w-[420px] flex-col items-center justify-center rounded-xl border border-[#DCDCD8] bg-white/95 p-8 text-center ${activeSizeOption.aspectClass}`}
              >
                <Loader2 className="h-7 w-7 animate-spin text-[#C83E2B]" />
                <p className="mt-4 font-display text-lg font-semibold text-[#141416]">
                  {referenceImages.length > 0
                    ? `正在参考 ${referenceImages.length} 张图片绘制`
                    : '正在按你的提示词绘制'}
                </p>
                <p className="mt-1.5 font-mono text-xs tabular-nums text-[#77777F]">
                  {model} · {size} · {count} 张
                </p>
              </div>
            ) : activeArtwork ? (
              <div className="flex max-h-[660px] w-full items-center justify-center">
                <img
                  src={activeArtwork.src}
                  alt={activeArtwork.prompt}
                  referrerPolicy="no-referrer"
                  onClick={() => onOpenLightbox(activeArtwork)}
                  className="max-h-[620px] max-w-full cursor-zoom-in rounded-lg object-contain shadow-sm"
                />
              </div>
            ) : (
              <div className="mx-auto max-w-md space-y-4 py-12 text-center">
                <p className="font-display text-2xl font-bold text-[#141416]">
                  输入提示词，即刻成画
                </p>
                <p className="text-sm leading-relaxed text-[#52525B]">
                  在左侧输入任何场景、人物或风格描述，还可上传 1～4 张参考图保持角色或构图一致。生成结果自动保存在本地画廊并同步至已配置的云端 R2。
                </p>
              </div>
            )}
          </div>

          {/* Active Artwork Prompt Strip */}
          {activeArtwork && (
            <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-[#EEEEEA] bg-[#FAFAF8] px-4 py-3 sm:flex-row sm:items-center">
              <p className="line-clamp-2 text-xs leading-relaxed text-[#3F3F46]">
                {activeArtwork.prompt}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onPromptChange(activeArtwork.prompt);
                    setLastOriginalPrompt(null);
                    setAppliedOptimizedStyleId(null);
                    setOptimizeDraft(null);
                    onStyleSuffixChange?.(selectedStyle.suffix);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#DCDCD8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" />
                  复用提示词
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyCurrentPrompt()}
                  className="inline-flex items-center gap-1 rounded-md border border-[#DCDCD8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
                >
                  {copiedPrompt ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedPrompt ? '已复制' : '复制'}
                </button>
              </div>
            </div>
          )}

          {/* Prompt Drawing History Filmstrip */}
          {history.length > 0 && (
            <div className="mt-6 border-t border-[#EEEEEA] pt-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#52525B]">
                  近期创作记录（{history.length}）
                </span>
                {onOpenGallery ? (
                  <button
                    type="button"
                    onClick={onOpenGallery}
                    className="text-xs font-medium text-[#141416] underline-offset-4 hover:underline"
                  >
                    前往作品画廊
                  </button>
                ) : (
                  <span className="text-xs text-[#82828A]">点击缩略图切换预览</span>
                )}
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {history.map((item) => {
                  const isCurrent = activeArtwork?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectArtwork(item.id)}
                      className={`group relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border transition-all ${
                        isCurrent
                          ? 'border-[#C83E2B] ring-2 ring-[#C83E2B]/25'
                          : 'border-[#E5E5E1] opacity-80 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={item.src}
                        alt={item.prompt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
