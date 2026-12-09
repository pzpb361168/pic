import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { CanvasSizeValue, CharacterProfile } from '../types/studio';
import { SIZE_OPTIONS } from '../data/characters';

interface CharacterFormModalProps {
  open: boolean;
  nextIndex: string;
  onClose: () => void;
  onCreate: (character: CharacterProfile) => void;
}

export function CharacterFormModal({
  open,
  nextIndex,
  onClose,
  onCreate,
}: CharacterFormModalProps) {
  const [name, setName] = useState('');
  const [ageLabel, setAgeLabel] = useState('');
  const [identity, setIdentity] = useState('');
  const [roleInTeam, setRoleInTeam] = useState('');
  const [summary, setSummary] = useState('');
  const [promptZh, setPromptZh] = useState('');
  const [promptEn, setPromptEn] = useState('');
  const [defaultSize, setDefaultSize] = useState<CanvasSizeValue>('1024x1536');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedPrompt = promptZh.trim() || promptEn.trim();
    if (!trimmedName) {
      setError('请输入角色名称。');
      return;
    }
    if (!trimmedPrompt) {
      setError('请至少填写中文或英文生图提示词。');
      return;
    }

    const newCharacter: CharacterProfile = {
      id: `custom-${Date.now()}`,
      index: nextIndex,
      name: trimmedName,
      ageLabel: ageLabel.trim() || '自定义角色',
      identity: identity.trim() || '小说登场角色',
      roleInTeam: roleInTeam.trim() || '剧情角色',
      summary: summary.trim() || '自定义添加的小说人物档案。',
      traits: summary.trim() || '可在生图工作台中自由微调外貌与场景描述。',
      weakness: '未填写',
      detailNote: '已保存至当前浏览器预设列表。',
      defaultSize,
      promptZh: promptZh.trim() || trimmedPrompt,
      promptEn: promptEn.trim() || trimmedPrompt,
      isCustom: true,
    };

    onCreate(newCharacter);
    setName('');
    setAgeLabel('');
    setIdentity('');
    setRoleInTeam('');
    setSummary('');
    setPromptZh('');
    setPromptEn('');
    setError('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="新增小说角色预设"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E5E5E1] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EAEAE6] px-6 py-4">
          <h2 className="font-display text-xl font-bold text-[#141416]">新增角色预设</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#66666D] transition-colors hover:bg-[#F3F3F0] hover:text-[#141416]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[80vh] space-y-4 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="char-name" className="block text-xs font-medium text-[#52525B]">
                角色姓名 *
              </label>
              <input
                id="char-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：林默"
                className="mt-1.5 w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="char-age" className="block text-xs font-medium text-[#52525B]">
                年龄与性别
              </label>
              <input
                id="char-age"
                type="text"
                value={ageLabel}
                onChange={(e) => setAgeLabel(e.target.value)}
                placeholder="例如：16岁 · 男"
                className="mt-1.5 w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="char-identity" className="block text-xs font-medium text-[#52525B]">
                身份设定
              </label>
              <input
                id="char-identity"
                type="text"
                value={identity}
                onChange={(e) => setIdentity(e.target.value)}
                placeholder="例如：校报摄影记者"
                className="mt-1.5 w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="char-size" className="block text-xs font-medium text-[#52525B]">
                默认画布尺寸
              </label>
              <select
                id="char-size"
                value={defaultSize}
                onChange={(e) => setDefaultSize(e.target.value as CanvasSizeValue)}
                className="mt-1.5 w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
              >
                {SIZE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}（{opt.ratioLabel}）
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="char-role" className="block text-xs font-medium text-[#52525B]">
              团队定位或性格简介
            </label>
            <input
              id="char-role"
              type="text"
              value={roleInTeam}
              onChange={(e) => setRoleInTeam(e.target.value)}
              placeholder="例如：现场取证与线索拍摄"
              className="mt-1.5 w-full rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
            />
          </div>

          <div>
            <label htmlFor="char-summary" className="block text-xs font-medium text-[#52525B]">
              人物小传
            </label>
            <textarea
              id="char-summary"
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="简要记录人物性格、外貌记忆点与故事背景…"
              className="mt-1.5 w-full resize-none rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
            />
          </div>

          <div>
            <label htmlFor="char-prompt-zh" className="block text-xs font-medium text-[#52525B]">
              中文生图提示词 *
            </label>
            <textarea
              id="char-prompt-zh"
              rows={3}
              value={promptZh}
              onChange={(e) => setPromptZh(e.target.value)}
              placeholder="描写年龄、外貌特征、衣着、动作、光影与场景…"
              className="mt-1.5 w-full resize-none rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
            />
          </div>

          <div>
            <label htmlFor="char-prompt-en" className="block text-xs font-medium text-[#52525B]">
              English Prompt（可选）
            </label>
            <textarea
              id="char-prompt-en"
              rows={2}
              value={promptEn}
              onChange={(e) => setPromptEn(e.target.value)}
              placeholder="Optional English prompt for English-first image models..."
              className="mt-1.5 w-full resize-none rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-3 py-2 text-sm text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#C83E2B]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#EAEAE6] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#DCDCD8] px-4 py-2 text-sm font-medium text-[#3F3F46] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#141416] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap"
            >
              保存角色预设
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
