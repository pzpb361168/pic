import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  Expand,
  FileDown,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  COMIC_STYLE_PREFIX_EN,
  COMIC_STYLE_PREFIX_ZH,
} from '../data/chapter1Comic';
import { QUALITY_OPTIONS, SIZE_OPTIONS } from '../data/characters';
import type {
  CanvasSizeValue,
  ComicChapter,
  ComicPanel,
  ComicViewMode,
  GeneratedArtwork,
  PromptLang,
  QualityValue,
} from '../types/studio';
import { exportComicStripPng } from '../utils/exportComicStrip';

interface ComicStudioProps {
  chapters: ComicChapter[];
  activeChapter: ComicChapter;
  onSelectChapter: (chapterId: string) => void;
  onOpenUploadChapter: () => void;
  onDeleteChapter: (chapterId: string) => void;
  onUpdatePanel: (panelId: string, updater: (prev: ComicPanel) => ComicPanel) => void;
  onAddBlankPanel: () => void;
  onDeletePanel: (panelId: string) => void;
  onGenerateSinglePanel: (panelId: string) => Promise<void>;
  onGenerateAllPanels: () => Promise<void>;
  onStopBatch: () => void;
  isBatchRunning: boolean;
  activeBatchPanelId: string | null;
  comicLang: PromptLang;
  onComicLangChange: (lang: PromptLang) => void;
  includeComicStyle: boolean;
  onIncludeComicStyleChange: (val: boolean) => void;
  comicQuality: QualityValue;
  onComicQualityChange: (q: QualityValue) => void;
  comicModel: string;
  onComicModelChange: (model: string) => void;
  onApplySizeToAll: (size: CanvasSizeValue) => void;
  onOpenLightbox: (artwork: GeneratedArtwork) => void;
  onEditPanel: (panel: ComicPanel) => void;
}

export function ComicStudio({
  chapters,
  activeChapter,
  onSelectChapter,
  onOpenUploadChapter,
  onDeleteChapter,
  onUpdatePanel,
  onAddBlankPanel,
  onDeletePanel,
  onGenerateSinglePanel,
  onGenerateAllPanels,
  onStopBatch,
  isBatchRunning,
  activeBatchPanelId,
  comicLang,
  onComicLangChange,
  includeComicStyle,
  onIncludeComicStyleChange,
  comicQuality,
  onComicQualityChange,
  comicModel,
  onComicModelChange,
  onApplySizeToAll,
  onOpenLightbox,
  onEditPanel,
}: ComicStudioProps) {
  const [viewMode, setViewMode] = useState<ComicViewMode>('reader');
  const [showCaptions, setShowCaptions] = useState<boolean>(true);
  const [copiedPanelId, setCopiedPanelId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [showNovelSource, setShowNovelSource] = useState<boolean>(false);
  const [loadedSourceText, setLoadedSourceText] = useState<string>('');
  const [loadingNovel, setLoadingNovel] = useState<boolean>(false);

  const panels = activeChapter.panels;
  const completedCount = panels.filter((p) => p.status === 'done' && p.imageSrc).length;
  const totalCount = panels.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  useEffect(() => {
    setLoadedSourceText('');
    setExportError(null);
  }, [activeChapter.id]);

  useEffect(() => {
    if (!showNovelSource) return;
    if (activeChapter.sourceText) {
      setLoadedSourceText(activeChapter.sourceText);
      return;
    }
    if (!activeChapter.sourceFilePath || loadedSourceText) return;
    setLoadingNovel(true);
    fetch(activeChapter.sourceFilePath)
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error('无法读取原著文件'))))
      .then((text) => setLoadedSourceText(text))
      .catch(() => setLoadedSourceText('未能读取原著 Markdown 文件。'))
      .finally(() => setLoadingNovel(false));
  }, [activeChapter.sourceFilePath, activeChapter.sourceText, loadedSourceText, showNovelSource]);

  const handleCopyPanelPrompt = async (panel: ComicPanel) => {
    const base = comicLang === 'zh' ? panel.promptZh : panel.promptEn;
    const prefix = comicLang === 'zh' ? COMIC_STYLE_PREFIX_ZH : COMIC_STYLE_PREFIX_EN;
    const full = includeComicStyle ? `${base}\n${prefix}` : base;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedPanelId(panel.id);
      window.setTimeout(
        () => setCopiedPanelId((prev) => (prev === panel.id ? null : prev)),
        1800,
      );
    } catch {
      setCopiedPanelId(null);
    }
  };

  const handleDownloadPanel = (panel: ComicPanel) => {
    if (!panel.imageSrc) return;
    const safeChapter = activeChapter.title.replace(/[^\w\u4e00-\u9fa5-]+/g, '_') || 'chapter';
    const safeTitle = panel.title.replace(/[^\w\u4e00-\u9fa5-]+/g, '_') || panel.index;
    const link = document.createElement('a');
    link.href = panel.imageSrc;
    link.download = `${safeChapter}_第${panel.index}镜_${safeTitle}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportFullStrip = async () => {
    setExporting(true);
    setExportError(null);
    try {
      await exportComicStripPng(
        activeChapter.title,
        activeChapter.subtitle,
        panels,
        showCaptions,
      );
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : '导出条漫长图失败。');
    } finally {
      setExporting(false);
    }
  };

  const handleOpenPanelInLightbox = (panel: ComicPanel) => {
    if (!panel.imageSrc) return;
    const basePrompt = comicLang === 'zh' ? panel.promptZh : panel.promptEn;
    onOpenLightbox({
      id: panel.id,
      src: panel.imageSrc,
      prompt: basePrompt,
      revisedPrompt: panel.revisedPrompt,
      characterId: 'comic',
      characterName: `${activeChapter.title} · 第 ${panel.index} 镜 ${panel.title}`,
      model: comicModel,
      size: panel.size,
      quality: comicQuality,
      createdAt: Date.now(),
    });
  };

  const chapterCast = Array.from(
    new Set(panels.flatMap((p) => p.characters).filter(Boolean)),
  ).slice(0, 6);

  return (
    <div className="space-y-8">
      {/* Multi-Chapter Switcher Strip */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E5E1] bg-white px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold text-[#66666D] whitespace-nowrap">
            章节目录
          </span>
          {chapters.map((chapter) => {
            const isSelected = chapter.id === activeChapter.id;
            const done = chapter.panels.filter((p) => p.status === 'done' && p.imageSrc).length;
            return (
              <div
                key={chapter.id}
                className={`inline-flex items-center rounded-lg border transition-colors ${
                  isSelected
                    ? 'border-[#141416] bg-[#141416] text-white'
                    : 'border-[#E5E5E1] bg-[#FAFAF8] text-[#141416] hover:border-[#C8C8C2]'
                }`}
              >
                <button
                  type="button"
                  disabled={isBatchRunning && !isSelected}
                  onClick={() => onSelectChapter(chapter.id)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium disabled:opacity-50 whitespace-nowrap"
                >
                  <span>{chapter.title}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isSelected ? 'text-white/70' : 'text-[#82828A]'
                    }`}
                  >
                    {done}/{chapter.panels.length}
                  </span>
                </button>

                {!chapter.isBuiltin && (
                  <button
                    type="button"
                    disabled={isBatchRunning}
                    onClick={() => onDeleteChapter(chapter.id)}
                    aria-label={`删除 ${chapter.title}`}
                    title={`删除 ${chapter.title}`}
                    className={`mr-1.5 flex h-5 w-5 items-center justify-center rounded transition-colors disabled:opacity-40 ${
                      isSelected
                        ? 'text-white/60 hover:bg-white/15 hover:text-white'
                        : 'text-[#82828A] hover:bg-[#EAEAE6] hover:text-[#C83E2B]'
                    }`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={isBatchRunning}
          onClick={onOpenUploadChapter}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#141416] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Upload className="h-3.5 w-3.5" />
          上传新章节
        </button>
      </section>

      {/* Chapter Header & Controls Bar */}
      <section className="rounded-2xl border border-[#E5E5E1] bg-white p-6 lg:p-8">
        <div className="flex flex-col justify-between gap-6 border-b border-[#EEEEEA] pb-6 lg:flex-row lg:items-end">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#66666D]">
              <span>{activeChapter.subtitle}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#141416]">
                已完成 {completedCount} / {totalCount} 镜
              </span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#141416]">
              {activeChapter.title}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#52525B]">
              支持一键调用你的生图接口逐镜绘制整章漫画、对任意单镜进行局部改图，并自动保存在浏览器本地；也可随时点击上方「上传新章节」导入第二章、第三章等任意小说文本。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {(activeChapter.sourceText || activeChapter.sourceFilePath) && (
              <button
                type="button"
                onClick={() => setShowNovelSource((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-2.5 text-sm font-medium text-[#141416] transition-colors hover:bg-[#F0F0EC] whitespace-nowrap"
              >
                <BookOpen className="h-4 w-4" />
                {showNovelSource ? '收起原著' : '对照原著'}
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleExportFullStrip()}
              disabled={completedCount === 0 || exporting}
              className="inline-flex items-center gap-2 rounded-lg border border-[#141416] px-4 py-2.5 text-sm font-medium text-[#141416] transition-colors hover:bg-[#141416] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              {exporting ? '拼接导出中…' : '导出条漫长图'}
            </button>

            {isBatchRunning ? (
              <button
                type="button"
                onClick={onStopBatch}
                className="inline-flex items-center gap-2 rounded-lg bg-[#141416] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#27272A] whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                停止批量生成
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onGenerateAllPanels()}
                disabled={totalCount === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-[#C83E2B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B23524] disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                {completedCount === 0
                  ? '一键生成整章漫画'
                  : completedCount < totalCount
                    ? `继续生成剩余 ${totalCount - completedCount} 镜`
                    : '重新生成整章'}
              </button>
            )}
          </div>
        </div>

        {/* Workspace Toolbar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* View Mode Switch */}
            <div className="flex items-center gap-1 rounded-lg bg-[#F2F2EE] p-1">
              <button
                type="button"
                onClick={() => setViewMode('reader')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'reader'
                    ? 'bg-white text-[#141416] shadow-xs'
                    : 'text-[#66666D] hover:text-[#141416]'
                }`}
              >
                条漫阅读模式
              </button>
              <button
                type="button"
                onClick={() => setViewMode('storyboard')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'storyboard'
                    ? 'bg-white text-[#141416] shadow-xs'
                    : 'text-[#66666D] hover:text-[#141416]'
                }`}
              >
                分镜脚本编辑
              </button>
            </div>

            {/* Prompt Language */}
            <div className="flex items-center gap-1 rounded-lg bg-[#F2F2EE] p-1">
              <button
                type="button"
                onClick={() => onComicLangChange('zh')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  comicLang === 'zh'
                    ? 'bg-white text-[#141416] shadow-xs'
                    : 'text-[#66666D] hover:text-[#141416]'
                }`}
              >
                中文生图
              </button>
              <button
                type="button"
                onClick={() => onComicLangChange('en')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  comicLang === 'en'
                    ? 'bg-white text-[#141416] shadow-xs'
                    : 'text-[#66666D] hover:text-[#141416]'
                }`}
              >
                English
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#3F3F46] select-none">
              <input
                type="checkbox"
                checked={showCaptions}
                onChange={(e) => setShowCaptions(e.target.checked)}
                className="h-4 w-4 rounded border-[#C8C8C2] accent-[#141416]"
              />
              <span>显示旁白与对白气泡</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#3F3F46] select-none">
              <input
                type="checkbox"
                checked={includeComicStyle}
                onChange={(e) => onIncludeComicStyleChange(e.target.checked)}
                className="h-4 w-4 rounded border-[#C8C8C2] accent-[#141416]"
              />
              <span>统一国漫悬疑画风</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <label htmlFor="comic-all-size" className="text-[#66666D] whitespace-nowrap">
                全章画幅
              </label>
              <select
                id="comic-all-size"
                value={panels[0]?.size || '1024x1365'}
                onChange={(e) => onApplySizeToAll(e.target.value as CanvasSizeValue)}
                className="rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-2.5 py-1.5 font-mono text-xs text-[#141416] outline-none focus:border-[#141416]"
              >
                {SIZE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({opt.ratioLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="comic-quality" className="text-[#66666D] whitespace-nowrap">
                画质
              </label>
              <select
                id="comic-quality"
                value={comicQuality}
                onChange={(e) => onComicQualityChange(e.target.value as QualityValue)}
                className="rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-2.5 py-1.5 text-xs text-[#141416] outline-none focus:border-[#141416]"
              >
                {QUALITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="comic-model" className="text-[#66666D] whitespace-nowrap">
                模型
              </label>
              <input
                id="comic-model"
                type="text"
                value={comicModel}
                onChange={(e) => onComicModelChange(e.target.value)}
                className="w-36 rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-2.5 py-1.5 font-mono text-xs text-[#141416] outline-none focus:border-[#141416]"
              />
            </div>
          </div>
        </div>

        {/* Batch Progress Indicator */}
        {(isBatchRunning || completedCount > 0) && (
          <div className="mt-5 space-y-2 border-t border-[#F0F0EC] pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#3F3F46]">
                {isBatchRunning && activeBatchPanelId
                  ? `正在调用接口绘制第 ${
                      panels.find((p) => p.id === activeBatchPanelId)?.index || ''
                    } 镜：${panels.find((p) => p.id === activeBatchPanelId)?.title || ''}`
                  : completedCount === totalCount && totalCount > 0
                    ? `本章 ${totalCount} 镜漫画绘制完成，可直接阅读或导出整话长图。`
                    : `已绘制 ${completedCount} 镜，剩余 ${totalCount - completedCount} 镜待绘制。`}
              </span>
              <span className="font-mono tabular-nums text-[#66666D]">{progressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECECE7]">
              <div
                className="h-full bg-[#C83E2B] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {exportError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-[#C83E2B]/30 bg-[#C83E2B]/5 px-3.5 py-2.5 text-xs text-[#A32E1E]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{exportError}</span>
          </div>
        )}
      </section>

      {/* Optional Collapsible Novel Source Drawer */}
      {showNovelSource && (
        <section className="rounded-2xl border border-[#E5E5E1] bg-white p-6">
          <div className="mb-4 flex items-center justify-between border-b border-[#EEEEEA] pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#141416]">
                原著正文对照 · {activeChapter.title}
              </h2>
              <p className="text-xs text-[#77777F]">章节原始文本内容</p>
            </div>
            <button
              type="button"
              onClick={() => setShowNovelSource(false)}
              aria-label="关闭原著对照"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#66666D] hover:bg-[#F3F3F0] hover:text-[#141416]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {loadingNovel ? (
            <p className="py-6 text-sm text-[#66666D]">正在加载原著文本…</p>
          ) : (
            <div className="max-h-80 overflow-y-auto whitespace-pre-wrap pr-2 text-sm leading-7 text-[#3F3F46]">
              {loadedSourceText || '本章暂无保存的原著正文。'}
            </div>
          )}
        </section>
      )}

      {/* VIEW MODE 1: VERTICAL WEBTOON READER */}
      {viewMode === 'reader' && (
        <div className="mx-auto max-w-[780px] space-y-10 rounded-2xl bg-[#111114] px-5 py-10 text-[#F5F5F2] sm:px-10 sm:py-12">
          {/* Comic Chapter Cover Title Block */}
          <header className="space-y-2 border-b border-white/10 pb-8">
            <div className="h-1 w-10 bg-[#C83E2B]" />
            <p className="pt-2 font-mono text-xs tracking-wide text-[#9E9EA8]">
              FULL-COLOR WEBTOON · {totalCount} PANELS
            </p>
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              {activeChapter.title}
            </h2>
            {chapterCast.length > 0 && (
              <p className="text-sm text-[#A1A1AA]">{chapterCast.join(' · ')}</p>
            )}
          </header>

          {/* Vertical Sequential Panels */}
          <div className="space-y-12">
            {panels.map((panel) => {
              const isBusy = panel.status === 'generating';
              const sizeInfo = SIZE_OPTIONS.find((s) => s.value === panel.size) || SIZE_OPTIONS[2];

              return (
                <article key={panel.id} className="space-y-3">
                  {/* Narration Box Above Panel */}
                  {showCaptions && panel.narration && (
                    <div className="rounded-lg border border-white/15 bg-[#1B1B20] px-4 py-3 text-sm leading-relaxed text-[#E8E8E4]">
                      {panel.narration}
                    </div>
                  )}

                  {/* Comic Panel Frame */}
                  <div className="relative overflow-hidden rounded-lg border border-white/15 bg-[#18181D]">
                    {panel.imageSrc ? (
                      <div className="group relative">
                        <img
                          src={panel.imageSrc}
                          alt={`第 ${panel.index} 镜：${panel.title}`}
                          referrerPolicy="no-referrer"
                          onClick={() => handleOpenPanelInLightbox(panel)}
                          className="w-full cursor-zoom-in object-cover"
                        />
                        <div className="absolute left-3 top-3 rounded bg-black/70 px-2 py-0.5 font-mono text-[11px] tabular-nums text-white/90">
                          #{panel.index} · {panel.title}
                        </div>
                        <div className="absolute right-3 top-3 flex items-center gap-1.5 opacity-95 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => onEditPanel(panel)}
                            disabled={isBusy || isBatchRunning}
                            title="局部修改这一镜"
                            className="flex h-8 items-center gap-1 rounded-md bg-[#C83E2B]/90 px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#C83E2B] disabled:opacity-50"
                          >
                            <Wand2 className="h-3.5 w-3.5" />
                            改图
                          </button>
                          <button
                            type="button"
                            onClick={() => void onGenerateSinglePanel(panel.id)}
                            disabled={isBusy || isBatchRunning}
                            title="重绘这一镜"
                            className="flex h-8 items-center gap-1 rounded-md bg-black/75 px-2.5 text-xs text-white transition-colors hover:bg-black disabled:opacity-50"
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                            重绘
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenPanelInLightbox(panel)}
                            title="查看大图"
                            className="flex h-8 w-8 items-center justify-center rounded-md bg-black/75 text-white transition-colors hover:bg-black"
                          >
                            <Expand className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPanel(panel)}
                            title="下载这一镜"
                            className="flex h-8 w-8 items-center justify-center rounded-md bg-black/75 text-white transition-colors hover:bg-black"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Unrendered Storyboard Draft Frame */
                      <div
                        className={`flex flex-col justify-between p-6 sm:p-8 ${sizeInfo.aspectClass}`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-[#9E9EA8]">
                          <span className="font-mono tabular-nums">
                            第 {panel.index} 镜 · {panel.shotType}
                          </span>
                          <span>{panel.characters.join(' / ')}</span>
                        </div>

                        <div className="my-auto space-y-3 py-6">
                          <h3 className="font-display text-2xl font-bold text-white">
                            {panel.title}
                          </h3>
                          <p className="text-sm leading-relaxed text-[#B4B4BD]">
                            {comicLang === 'zh' ? panel.promptZh : panel.promptEn}
                          </p>
                          {panel.errorMessage && (
                            <p className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                              {panel.errorMessage}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between border-t border-white/10 pt-4">
                          <span className="font-mono text-xs tabular-nums text-[#8E8E98]">
                            {panel.size}
                          </span>
                          <button
                            type="button"
                            onClick={() => void onGenerateSinglePanel(panel.id)}
                            disabled={isBusy || isBatchRunning}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#C83E2B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B23524] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                          >
                            {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {isBusy ? '绘制中…' : '绘制这一镜'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Speech Bubbles Beneath Panel */}
                  {showCaptions && panel.dialogues.length > 0 && (
                    <div className="space-y-2.5 pt-1">
                      {panel.dialogues.map((dlg, idx) => (
                        <div
                          key={`${panel.id}-dlg-${idx}`}
                          className={`flex ${
                            dlg.position === 'right' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <div className="max-w-[90%] rounded-xl border-2 border-[#141416] bg-white px-4 py-2.5 text-[#141416] shadow-sm">
                            <div className="text-[11px] font-bold text-[#C83E2B]">
                              {dlg.speaker}
                            </div>
                            <p className="mt-0.5 text-sm font-medium leading-relaxed">
                              {dlg.text}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW MODE 2: STORYBOARD SCRIPT EDITOR */}
      {viewMode === 'storyboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {panels.map((panel) => {
              const isBusy = panel.status === 'generating';
              return (
                <article
                  key={panel.id}
                  className="flex flex-col justify-between gap-5 rounded-2xl border border-[#E5E5E1] bg-white p-6"
                >
                  <div className="space-y-4">
                    {/* Panel Header */}
                    <div className="flex items-start justify-between gap-4 border-b border-[#F0F0EC] pb-3.5">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-xs font-medium tabular-nums text-[#C83E2B]">
                            第 {panel.index} 镜
                          </span>
                          <h3 className="font-display text-lg font-bold text-[#141416]">
                            {panel.title}
                          </h3>
                        </div>
                        <p className="mt-1 text-xs text-[#66666D]">
                          <span>{panel.shotType}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>出镜：{panel.characters.join('、')}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label={`第 ${panel.index} 镜画幅`}
                          value={panel.size}
                          onChange={(e) =>
                            onUpdatePanel(panel.id, (prev) => ({
                              ...prev,
                              size: e.target.value as CanvasSizeValue,
                            }))
                          }
                          className="rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-2 py-1 font-mono text-xs text-[#141416]"
                        >
                          {SIZE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {panels.length > 1 && (
                          <button
                            type="button"
                            disabled={isBusy || isBatchRunning}
                            onClick={() => onDeletePanel(panel.id)}
                            aria-label={`删除第 ${panel.index} 镜`}
                            title="删除此镜"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#77777F] transition-colors hover:border-[#C83E2B]/40 hover:text-[#C83E2B] disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Preview Thumbnail if generated */}
                    {panel.imageSrc && (
                      <div className="relative overflow-hidden rounded-xl border border-[#E5E5E1] bg-[#141416]">
                        <img
                          src={panel.imageSrc}
                          alt={`第 ${panel.index} 镜预览`}
                          referrerPolicy="no-referrer"
                          onClick={() => handleOpenPanelInLightbox(panel)}
                          className="max-h-72 w-full cursor-zoom-in object-cover"
                        />
                      </div>
                    )}

                    {/* Narration Editor */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#52525B]">旁白字幕</label>
                      <input
                        type="text"
                        value={panel.narration || ''}
                        onChange={(e) =>
                          onUpdatePanel(panel.id, (prev) => ({
                            ...prev,
                            narration: e.target.value,
                          }))
                        }
                        placeholder="本镜旁白（留空则不显示旁白条）"
                        className="w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141416] outline-none focus:border-[#141416] focus:bg-white"
                      />
                    </div>

                    {/* Prompt Editor */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-[#52525B]">
                          画面生图提示词（{comicLang === 'zh' ? '中文' : 'English'}）
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleCopyPanelPrompt(panel)}
                          className="inline-flex items-center gap-1 text-xs text-[#52525B] hover:text-[#141416]"
                        >
                          {copiedPanelId === panel.id ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedPanelId === panel.id ? '已复制' : '复制'}
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        value={comicLang === 'zh' ? panel.promptZh : panel.promptEn}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          onUpdatePanel(panel.id, (prev) =>
                            comicLang === 'zh'
                              ? { ...prev, promptZh: nextVal }
                              : { ...prev, promptEn: nextVal },
                          );
                        }}
                        className="w-full resize-y rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-xs leading-relaxed text-[#141416] outline-none focus:border-[#141416] focus:bg-white"
                      />
                    </div>

                    {panel.errorMessage && (
                      <p
                        role="alert"
                        className="rounded-lg border border-[#C83E2B]/30 bg-[#C83E2B]/5 px-3 py-2 text-xs text-[#A32E1E]"
                      >
                        {panel.errorMessage}
                      </p>
                    )}
                  </div>

                  {/* Panel Footer Actions */}
                  <div className="flex items-center justify-between gap-2 border-t border-[#F0F0EC] pt-4">
                    <button
                      type="button"
                      onClick={() => void onGenerateSinglePanel(panel.id)}
                      disabled={isBusy || isBatchRunning}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#141416] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                    >
                      {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {isBusy ? '绘制中…' : panel.imageSrc ? '重新绘制本镜' : '绘制本镜'}
                    </button>

                    {panel.imageSrc && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditPanel(panel)}
                          disabled={isBusy || isBatchRunning}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C83E2B]/40 bg-[#C83E2B]/5 px-3 py-2 text-xs font-medium text-[#B23524] transition-colors hover:bg-[#C83E2B]/10 disabled:opacity-50 whitespace-nowrap"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          局部改图
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPanelInLightbox(panel)}
                          className="rounded-lg border border-[#DCDCD8] px-3 py-2 text-xs font-medium text-[#3F3F46] hover:bg-[#F3F3F0] whitespace-nowrap"
                        >
                          查看大图
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPanel(panel)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCDCD8] px-3 py-2 text-xs font-medium text-[#3F3F46] hover:bg-[#F3F3F0] whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          下载
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              disabled={isBatchRunning}
              onClick={onAddBlankPanel}
              className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[#C8C8C2] bg-white px-5 py-3 text-sm font-medium text-[#141416] transition-colors hover:border-[#141416] hover:bg-[#FAFAF8] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              在本章末尾新增一镜分镜
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
