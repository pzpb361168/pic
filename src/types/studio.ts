export type CanvasSizeValue =
  | 'auto'
  | '1024x1536'
  | '1024x1365'
  | '1024x1024'
  | '1920x1080'
  | '1080x1920';

export type QualityValue = 'auto' | 'standard' | 'high';

export type PromptLang = 'zh' | 'en';

export type WorkspaceTab = 'draw' | 'gallery';

export type ComicViewMode = 'reader' | 'storyboard';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'member';
  createdAt: number;
  isEnvManaged?: boolean;
}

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
  r2Key?: string;
  r2DateGroup?: string;
  r2PublicUrl?: string;
}

export interface ApiConfigStatus {
  configured: boolean;
  defaultModel: string;
  endpointHost: string | null;
  message: string | null;
  r2Configured?: boolean;
  r2Bucket?: string | null;
  r2Prefix?: string;
  optimizerConfigured?: boolean;
  optimizerProvider?: 'openai' | 'gemini' | null;
  optimizerModel?: string | null;
}

export interface R2CloudImageItem {
  key: string;
  dateGroup: string;
  size: number;
  lastModified: number;
  src: string;
  publicUrl: string | null;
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

export interface ComicChapter {
  id: string;
  title: string;
  subtitle: string;
  sourceText?: string;
  sourceFilePath?: string;
  panels: ComicPanel[];
  createdAt: number;
  isBuiltin?: boolean;
}

export interface DrawingSessionReference {
  id: string;
  name: string;
  src: string;
  r2Key?: string;
}

export interface DrawingSessionSummary {
  id: string;
  title: string;
  styleId: string;
  size: CanvasSizeValue;
  quality: QualityValue;
  model: string;
  generateCount: number;
  coverSrc: string | null;
  referenceCount: number;
  outputCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface DrawingSessionDetail extends DrawingSessionSummary {
  prompt: string;
  referenceImages: DrawingSessionReference[];
  outputs: GeneratedArtwork[];
}


