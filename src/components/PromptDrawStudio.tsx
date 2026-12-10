import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Eraser,
  Expand,
  Loader2,
  RefreshCw,
  Upload,
  Wand2,
} from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { QUALITY_OPTIONS, SIZE_OPTIONS } from '../data/characters';
import type {
  CanvasSizeValue,
  GeneratedArtwork,
  QualityValue,
} from '../types/studio';

export const PROMPT_DRAW_CATEGORY_ID = 'prompt-draw';

interface StylePreset {
  id: string;
  label: string;
  suffix: string;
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
  onOpenLightbox: (artwork: GeneratedArtwork) => void;
  onDownload: (artwork: GeneratedArtwork) => void;
  onEditArtwork: (artwork: GeneratedArtwork) => void;
  onUploadToEdit: () => void;
  onStyleSuffixChange?: (suffix: string) => void;
}

export function PromptDrawStudio({
  prompt,
  onPromptChange,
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
  onOpenLightbox,
  onDownload,
  onEditArtwork,
  onUploadToEdit,
  onStyleSuffixChange,
}: PromptDrawStudioProps) {
  const [selectedStyleId, setSelectedStyleId] = useState<string>('none');
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedStyle =
    STYLE_PRESETS.find((s) => s.id === selectedStyleId) || STYLE_PRESETS[0];
  const activeSizeOption =
    SIZE_OPTIONS.find((opt) => opt.value === size) || SIZE_OPTIONS[0];

  const handleSelectStyle = (style: StylePreset) => {
    setSelectedStyleId(style.id);
    onStyleSuffixChange?.(style.suffix);
  };

  const handleSubmit = () => {
    void onGenerate(selectedStyle.suffix);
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
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[440px_1fr] xl:gap-12">
      {/* Left Column: Prompt Composer & Drawing Controls */}
      <section className="space-y-6 rounded-2xl border border-[#E5E5E1] bg-white p-6">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141416]">
              提示词画图
            </h1>
            <p className="mt-1 text-xs text-[#66666D]">
              输入你想画的画面描述，按 Ctrl / Cmd + Enter 即可快速出图
            </p>
          </div>
          <button
            type="button"
            onClick={onUploadToEdit}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#C83E2B] transition-colors hover:text-[#B23524] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            上传改图
          </button>
        </div>

        {/* Prompt Input */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label htmlFor="draw-prompt-input" className="text-sm font-semibold text-[#141416]">
              画面提示词
            </label>
            <div className="flex items-center gap-3 text-xs text-[#66666D]">
              <span className="font-mono tabular-nums text-[#82828A]">
                {prompt.trim().length} 字
              </span>
              {prompt.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onPromptChange('');
                    textareaRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-1 text-[#52525B] transition-colors hover:text-[#141416]"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  清空
                </button>
              )}
            </div>
          </div>

          <textarea
            id="draw-prompt-input"
            ref={textareaRef}
            rows={6}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="例如：一只戴着红色墨镜的猫站在雨夜霓虹街头，电影特写镜头，毛发清晰细腻…"
            className="w-full resize-y rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-3 text-sm leading-relaxed text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
          />

          {/* Quick Example Prompts */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[#77777F]">试试示例提示词</span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => onPromptChange(sample.text)}
                  className="rounded-md border border-[#E5E5E1] bg-[#FAFAF8] px-2.5 py-1 text-xs text-[#3F3F46] transition-colors hover:border-[#141416] hover:bg-white hover:text-[#141416]"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <hr className="border-[#EEEEEA]" />

        {/* Optional Art Style Selector */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-[#141416]">画风倾向</span>
            <span className="text-xs text-[#77777F]">
              {selectedStyle.id === 'none' ? '完全按你的提示词绘制' : `附加「${selectedStyle.label}」质感`}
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
          {isGenerating ? '正在绘制图像…' : '开始画图'}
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
                    <span className="font-sans">结果自动保存至浏览器本地</span>
                  </>
                )}
              </div>
            </div>

            {activeArtwork && (
              <div className="flex flex-wrap items-center gap-2">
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
                  正在按你的提示词绘制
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
                  在左侧输入任何场景、人物、物体或艺术风格描述，点击「开始画图」即可生成高清图像。生成后支持一键局部改图、下载原图，并自动保存在本地历史中。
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
                  onClick={() => onPromptChange(activeArtwork.prompt)}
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
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#52525B]">
                  提示词画图历史（{history.length}）
                </span>
                <span className="text-xs text-[#82828A]">点击缩略图切换预览</span>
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
