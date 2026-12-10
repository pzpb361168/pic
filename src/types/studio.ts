export type CanvasSizeValue =
  | 'auto'
  | '1024x1536'
  | '1024x1365'
  | '1024x1024'
  | '1920x1080'
  | '1080x1920';

export type QualityValue = 'auto' | 'standard' | 'high';

export type PromptLang = 'zh' | 'en';

export type WorkspaceTab = 'draw' | 'comic' | 'studio' | 'characters' | 'gallery';

export type ComicViewMode = 'reader' | 'storyboard';

export interface CharacterProfile {
  id: string;
  index: string;
  name: string;
  ageLabel: string;
  identity: string;
  roleInTeam: string;
  catchphrase?: string;
  summary: string;
  traits: string;
  weakness: string;
  detailNote: string;
  defaultSize: CanvasSizeValue;
  promptZh: string;
  promptEn: string;
  isCustom?: boolean;
}

export interface GeneratedArtwork {
  id: string;
  src: string;
  prompt: string;
  revisedPrompt?: string;
  characterId: string;
  characterName: string;
  model: string;
  size: CanvasSizeValue;
  quality: QualityValue;
  createdAt: number;
}

export interface ApiConfigStatus {
  configured: boolean;
  defaultModel: string;
  endpointHost: string | null;
  message: string | null;
}

export interface SizeOption {
  value: CanvasSizeValue;
  label: string;
  ratioLabel: string;
  aspectClass: string;
  usage: string;
}

export interface ComicDialogue {
  speaker: string;
  text: string;
  position: 'left' | 'right';
}

export interface ComicPanel {
  id: string;
  index: string;
  title: string;
  shotType: string;
  characters: string[];
  narration?: string;
  dialogues: ComicDialogue[];
  promptZh: string;
  promptEn: string;
  size: CanvasSizeValue;
  imageSrc?: string;
  revisedPrompt?: string;
  status: 'idle' | 'generating' | 'done' | 'error';
  errorMessage?: string;
}
