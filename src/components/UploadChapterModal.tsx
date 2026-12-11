import { AlertCircle, FileText, Loader2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { SIZE_OPTIONS } from '../data/characters';
import type { CanvasSizeValue, CharacterProfile, ComicChapter, ComicPanel } from '../types/studio';
import { apiFetch } from '../utils/apiClient';

interface UploadChapterModalProps {
  open: boolean;
  characters: CharacterProfile[];
  onClose: () => void;
  onChapterCreated: (chapter: ComicChapter) => void;
}

const MAX_TEXT_FILE_BYTES = 1024 * 1024; // 1 MB

function extractHeadingFromMarkdown(text: string, fallbackName: string): string {
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const mdHeading = trimmed.replace(/^#+\s*/, '').trim();
    if (trimmed.startsWith('#') && mdHeading.length > 0 && mdHeading.length <= 60) {
      return mdHeading;
    }
    if (/^第[一二三四五六七八九十百千万0-9]+[章节回]/.test(trimmed) && trimmed.length <= 60) {
      return trimmed;
    }
    break;
  }
  return fallbackName.replace(/\.(md|txt)$/i, '') || '未命名章节';
}

export function UploadChapterModal({
  open,
  characters,
  onClose,
  onChapterCreated,
}: UploadChapterModalProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [panelCount, setPanelCount] = useState<number>(8);
  const [defaultSize, setDefaultSize] = useState<CanvasSizeValue>('1024x1365');
  const [fileName, setFileName] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isProcessing, onClose, open]);

  if (!open) return null;

  const readTextFile = (file: File) => {
    setError(null);
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.md') && !lowerName.endsWith('.txt') && !file.type.startsWith('text/')) {
      setError('请上传 Markdown（.md）或纯文本（.txt）格式的章节文件。');
      return;
    }
    if (file.size > MAX_TEXT_FILE_BYTES) {
      setError('章节文本文件不能超过 1 MB。');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const text = reader.result.trim();
        setContent(text);
        setFileName(file.name);
        if (!title.trim()) {
          setTitle(extractHeadingFromMarkdown(text, file.name));
        }
      }
    };
    reader.onerror = () => setError('读取文件失败，请重试。');
    reader.readAsText(file, 'utf-8');
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readTextFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readTextFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedContent = content.trim();
    if (trimmedContent.length < 20) {
      setError('请先上传章节文件或粘贴至少 20 字的小说正文。');
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const response = await apiFetch('/api/chapters/storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || extractHeadingFromMarkdown(trimmedContent, fileName),
          content: trimmedContent,
          panelCount,
          defaultSize,
          characters: characters.map((c) => ({
            name: c.name,
            appearance: `${c.ageLabel}，${c.identity}；${c.promptZh.slice(0, 140)}`,
          })),
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        chapterTitle?: string;
        mode?: 'ai' | 'local';
        panels?: Array<{
          title: string;
          shotType: string;
          characters: string[];
          narration?: string;
          dialogues: Array<{ speaker: string; text: string; position: 'left' | 'right' }>;
          promptZh: string;
          promptEn: string;
        }>;
      };

      if (!response.ok || !Array.isArray(data.panels) || data.panels.length === 0) {
        setError(data.error || '章节拆分分镜失败，请稍后重试。');
        return;
      }

      const chapterId = `chapter-${Date.now()}`;
      const finalTitle =
        data.chapterTitle?.trim() ||
        title.trim() ||
        extractHeadingFromMarkdown(trimmedContent, fileName);

      const panels: ComicPanel[] = data.panels.map((p, idx) => ({
        id: `${chapterId}-p${String(idx + 1).padStart(2, '0')}`,
        index: String(idx + 1).padStart(2, '0'),
        title: p.title || `第 ${idx + 1} 镜`,
        shotType: p.shotType || '中景 · 剧情推进',
        characters: Array.isArray(p.characters) && p.characters.length > 0 ? p.characters : ['主角'],
        narration: p.narration || '',
        dialogues: Array.isArray(p.dialogues) ? p.dialogues : [],
        promptZh: p.promptZh,
        promptEn: p.promptEn || p.promptZh,
        size: defaultSize,
        status: 'idle',
      }));

      const newChapter: ComicChapter = {
        id: chapterId,
        title: finalTitle,
        subtitle: `${
          data.mode === 'ai' ? 'AI 智能分镜改编' : '结构化分镜拆分'
        } · 全 ${panels.length} 镜分镜脚本`,
        sourceText: trimmedContent,
        panels,
        createdAt: Date.now(),
        isBuiltin: false,
      };

      onChapterCreated(newChapter);
      setTitle('');
      setContent('');
      setFileName('');
      setError(null);
      onClose();
    } catch {
      setError('请求分镜服务异常，请确认服务正在运行后重试。');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="上传新章节生成漫画分镜"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0D]/70 p-4 sm:p-6"
      onClick={() => {
        if (!isProcessing) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5E5E1] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EAEAE6] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#141416]">
              上传新章节 · 自动改编漫画分镜
            </h2>
            <p className="mt-0.5 text-xs text-[#66666D]">
              支持上传 .md / .txt 文件或直接粘贴正文，自动结合角色档案拆分为连续分镜脚本并永久保存在本地
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            aria-label="关闭窗口"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#66666D] transition-colors hover:bg-[#F3F3F0] hover:text-[#141416] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* File Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-dashed px-5 py-4 transition-colors ${
              isDragging
                ? 'border-[#C83E2B] bg-[#C83E2B]/5'
                : 'border-[#C8C8C2] bg-[#FAFAF8] hover:border-[#141416]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5E5E1] bg-white text-[#141416]">
                {fileName ? <FileText className="h-5 w-5 text-[#C83E2B]" /> : <Upload className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#141416]">
                  {fileName ? `已载入：${fileName}` : '点击选择或拖拽章节文件到此处'}
                </p>
                <p className="text-xs text-[#66666D]">支持 Markdown (.md) 或纯文本 (.txt)，也可直接在下方粘贴</p>
              </div>
            </div>
            <span className="rounded-lg border border-[#DCDCD8] bg-white px-3 py-1.5 text-xs font-medium text-[#141416] whitespace-nowrap shrink-0">
              选择文件
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.txt,text/markdown,text/plain"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="chapter-title" className="block text-xs font-semibold text-[#141416]">
                章节标题
              </label>
              <input
                id="chapter-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：第二章 旧磁带铺"
                className="mt-1.5 w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-sm text-[#141416] outline-none focus:border-[#141416] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="chapter-panel-count" className="block text-xs font-semibold text-[#141416]">
                目标分镜数
              </label>
              <select
                id="chapter-panel-count"
                value={panelCount}
                onChange={(e) => setPanelCount(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 font-mono text-sm text-[#141416] outline-none focus:border-[#141416] focus:bg-white"
              >
                {[6, 8, 10, 12].map((num) => (
                  <option key={num} value={num}>
                    {num} 镜
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="chapter-default-size" className="block text-xs font-semibold text-[#141416]">
              默认分镜画幅
            </label>
            <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDefaultSize(opt.value)}
                  className={`rounded-lg border px-2 py-1.5 text-center text-xs font-medium transition-colors whitespace-nowrap ${
                    defaultSize === opt.value
                      ? 'border-[#141416] bg-[#141416] text-white'
                      : 'border-[#E5E5E1] bg-[#FAFAF8] text-[#141416] hover:border-[#C8C8C2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="chapter-content" className="text-xs font-semibold text-[#141416]">
                小说正文内容 *
              </label>
              <span className="font-mono text-xs tabular-nums text-[#82828A]">
                {content.trim().length} 字
              </span>
            </div>
            <textarea
              id="chapter-content"
              rows={8}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="粘贴整章小说内容，系统会自动提取核心剧情、旁白与角色对话，并生成保持人物外貌一致的连续漫画分镜提示词…"
              className="w-full resize-y rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-3 text-sm leading-relaxed text-[#141416] outline-none focus:border-[#141416] focus:bg-white"
            />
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

          <div className="flex items-center justify-end gap-3 border-t border-[#EAEAE6] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="rounded-lg border border-[#DCDCD8] px-4 py-2 text-sm font-medium text-[#3F3F46] transition-colors hover:bg-[#F3F3F0] disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={isProcessing}
              className="inline-flex items-center gap-2 rounded-lg bg-[#C83E2B] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#B23524] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {isProcessing && <Loader2 className="h-4 w-4 animate-spin" />}
              {isProcessing ? '正在智能拆解分镜…' : '生成分镜并导入章节'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
