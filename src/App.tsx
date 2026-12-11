import {
  AlertCircle,
  Check,
  Cloud,
  Copy,
  Download,
  Expand,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { ArtworkLightbox } from './components/ArtworkLightbox';
import { AuthGateScreen } from './components/AuthGateScreen';
import { CharacterFormModal } from './components/CharacterFormModal';
import { ComicStudio } from './components/ComicStudio';
import { ImageEditModal, type ImageEditTarget } from './components/ImageEditModal';
import {
  PROMPT_DRAW_CATEGORY_ID,
  PromptDrawStudio,
  type DrawReferenceImage,
} from './components/PromptDrawStudio';
import { R2CloudGallery } from './components/R2CloudGallery';
import { TopBar } from './components/TopBar';
import { UploadChapterModal } from './components/UploadChapterModal';
import {
  BUILTIN_CHAPTER_ONE,
  COMIC_STYLE_PREFIX_EN,
  COMIC_STYLE_PREFIX_ZH,
} from './data/chapter1Comic';
import {
  FREEFORM_CHARACTER_ID,
  INITIAL_CHARACTERS,
  QUALITY_OPTIONS,
  SIZE_OPTIONS,
  UNIFIED_STYLE_PREFIX_EN,
  UNIFIED_STYLE_PREFIX_ZH,
} from './data/characters';
import type {
  ApiConfigStatus,
  AuthUser,
  CanvasSizeValue,
  CharacterProfile,
  ComicChapter,
  ComicPanel,
  GeneratedArtwork,
  PromptLang,
  QualityValue,
  WorkspaceTab,
} from './types/studio';
import {
  apiFetch,
  setMemorySessionToken,
  setUnauthorizedHandler,
} from './utils/apiClient';
import {
  deleteStoredArtwork,
  deleteStoredComicChapter,
  loadStoredArtworks,
  loadStoredComicChapters,
  saveStoredArtworks,
  saveStoredComicChapter,
} from './utils/artworkStorage';

function getCustomCharsStorageKey(userId: string): string {
  const safe = userId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return `inkframe_custom_characters_${safe}_v1`;
}

function loadStoredCustomCharacters(userId: string): CharacterProfile[] {
  try {
    const raw = window.localStorage.getItem(getCustomCharsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CharacterProfile =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CharacterProfile).id === 'string' &&
        typeof (item as CharacterProfile).name === 'string' &&
        typeof (item as CharacterProfile).promptZh === 'string',
    );
  } catch {
    return [];
  }
}

async function ensureImageDataUrl(src: string): Promise<string> {
  if (src.startsWith('data:image/')) return src;
  const response = src.startsWith('/api/') ? await apiFetch(src) : await fetch(src);
  if (!response.ok) throw new Error('无法读取参考图片数据，请重新上传。');
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('参考图片编码失败。'));
    };
    reader.onerror = () => reject(new Error('参考图片读取失败。'));
    reader.readAsDataURL(blob);
  });
}

export default function App() {
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState<boolean>(false);
  const currentUserIdRef = useRef<string>('');

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('draw');
  const [customCharacters, setCustomCharacters] = useState<CharacterProfile[]>([]);
  const characters = useMemo(
    () => [...INITIAL_CHARACTERS, ...customCharacters],
    [customCharacters],
  );

  // Prompt Drawing Studio state
  const [drawPrompt, setDrawPrompt] = useState<string>('');
  const [drawReferenceImages, setDrawReferenceImages] = useState<DrawReferenceImage[]>([]);
  const [drawSize, setDrawSize] = useState<CanvasSizeValue>('auto');
  const [drawQuality, setDrawQuality] = useState<QualityValue>('auto');
  const [drawCount, setDrawCount] = useState<number>(1);
  const [drawModel, setDrawModel] = useState<string>('gpt-image-2.6');
  const [drawActiveId, setDrawActiveId] = useState<string | null>(null);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [drawError, setDrawError] = useState<string | null>(null);
  const drawStyleSuffixRef = useRef<string>('');

  // Single-image Studio state
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>(INITIAL_CHARACTERS[0].id);
  const [promptLang, setPromptLang] = useState<PromptLang>('zh');
  const [appendUnifiedStyle, setAppendUnifiedStyle] = useState<boolean>(true);
  const [promptText, setPromptText] = useState<string>(INITIAL_CHARACTERS[0].promptZh);
  const [canvasSize, setCanvasSize] = useState<CanvasSizeValue>(INITIAL_CHARACTERS[0].defaultSize);
  const [quality, setQuality] = useState<QualityValue>('auto');
  const [batchCount, setBatchCount] = useState<number>(1);
  const [modelName, setModelName] = useState<string>('gpt-image-2.6');

  // Multi-Chapter Comic Studio state
  const [comicChapters, setComicChapters] = useState<ComicChapter[]>(() => [BUILTIN_CHAPTER_ONE]);
  const [activeChapterId, setActiveChapterId] = useState<string>(BUILTIN_CHAPTER_ONE.id);
  const [isUploadChapterOpen, setIsUploadChapterOpen] = useState<boolean>(false);
  const [comicLang, setComicLang] = useState<PromptLang>('zh');
  const [includeComicStyle, setIncludeComicStyle] = useState<boolean>(true);
  const [comicQuality, setComicQuality] = useState<QualityValue>('auto');
  const [comicModel, setComicModel] = useState<string>('gpt-image-2.6');
  const [isBatchRunning, setIsBatchRunning] = useState<boolean>(false);
  const [activeBatchPanelId, setActiveBatchPanelId] = useState<string | null>(null);
  const batchCancelRef = useRef<boolean>(false);
  const comicChaptersRef = useRef<ComicChapter[]>(comicChapters);
  const activeChapterIdRef = useRef<string>(activeChapterId);

  useEffect(() => {
    comicChaptersRef.current = comicChapters;
  }, [comicChapters]);

  useEffect(() => {
    activeChapterIdRef.current = activeChapterId;
  }, [activeChapterId]);

  const activeChapter = useMemo(
    () => comicChapters.find((c) => c.id === activeChapterId) || comicChapters[0] || BUILTIN_CHAPTER_ONE,
    [activeChapterId, comicChapters],
  );

  const [apiConfig, setApiConfig] = useState<ApiConfigStatus>({
    configured: true,
    defaultModel: 'gpt-image-2.6',
    endpointHost: null,
    message: null,
  });
  const [checkingConfig, setCheckingConfig] = useState<boolean>(false);

  const [artworks, setArtworks] = useState<GeneratedArtwork[]>([]);
  const [activeArtworkId, setActiveArtworkId] = useState<string | null>(null);
  const [lightboxArtwork, setLightboxArtwork] = useState<GeneratedArtwork | null>(null);
  const [editTarget, setEditTarget] = useState<ImageEditTarget | null>(null);
  const [galleryFilter, setGalleryFilter] = useState<string>('all');
  const [gallerySource, setGallerySource] = useState<'local' | 'r2'>('local');

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);

  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedCharacter = useMemo(
    () => characters.find((c) => c.id === selectedCharacterId) || null,
    [characters, selectedCharacterId],
  );

  const activeSizeOption = useMemo(
    () => SIZE_OPTIONS.find((s) => s.value === canvasSize) || SIZE_OPTIONS[1],
    [canvasSize],
  );

  const activeArtwork = useMemo(() => {
    if (activeArtworkId) {
      const found = artworks.find((a) => a.id === activeArtworkId);
      if (found) return found;
    }
    return artworks.find((a) => a.characterId === selectedCharacterId) || artworks[0] || null;
  }, [activeArtworkId, artworks, selectedCharacterId]);

  const filteredGalleryArtworks = useMemo(() => {
    if (galleryFilter === 'all') return artworks;
    return artworks.filter((item) => item.characterId === galleryFilter);
  }, [artworks, galleryFilter]);

  const promptDrawHistory = useMemo(
    () => artworks.filter((item) => item.characterId === PROMPT_DRAW_CATEGORY_ID),
    [artworks],
  );

  const activeDrawArtwork = useMemo(() => {
    if (drawActiveId) {
      const found = promptDrawHistory.find((a) => a.id === drawActiveId);
      if (found) return found;
    }
    return promptDrawHistory[0] || null;
  }, [drawActiveId, promptDrawHistory]);

  const comicDoneCount = useMemo(
    () => activeChapter.panels.filter((p) => p.status === 'done' && p.imageSrc).length,
    [activeChapter],
  );

  const resetInMemoryUserState = useCallback(() => {
    batchCancelRef.current = true;
    setIsBatchRunning(false);
    setActiveBatchPanelId(null);
    setArtworks([]);
    setActiveArtworkId(null);
    setDrawActiveId(null);
    setDrawReferenceImages([]);
    setLightboxArtwork(null);
    setEditTarget(null);
    setIsAccountModalOpen(false);
    setComicChapters([BUILTIN_CHAPTER_ONE]);
    setActiveChapterId(BUILTIN_CHAPTER_ONE.id);
    setCustomCharacters([]);
  }, []);

  useEffect(() => {
    currentUserIdRef.current = currentUser?.id || '';
  }, [currentUser]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCurrentUser(null);
      resetInMemoryUserState();
    });
    return () => setUnauthorizedHandler(null);
  }, [resetInMemoryUserState]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apiFetch('/api/auth/me');
        if (res.ok && active) {
          const data = (await res.json()) as { needsSetup?: boolean; user?: AuthUser | null };
          setNeedsSetup(Boolean(data.needsSetup));
          setCurrentUser(data.user || null);
        }
      } catch {
        // Ignore initial network check error; user can retry on login screen
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const fetchApiConfig = useCallback(async () => {
    if (!currentUserIdRef.current) return;
    setCheckingConfig(true);
    try {
      const response = await apiFetch('/api/config');
      if (response.ok) {
        const data = (await response.json()) as ApiConfigStatus;
        setApiConfig(data);
        if (data.defaultModel) {
          setModelName((prev) => (prev === 'gpt-image-2.6' ? data.defaultModel : prev));
          setComicModel((prev) => (prev === 'gpt-image-2.6' ? data.defaultModel : prev));
          setDrawModel((prev) => (prev === 'gpt-image-2.6' ? data.defaultModel : prev));
        }
      }
    } catch {
      setApiConfig((prev) => ({
        ...prev,
        configured: false,
        message: '无法连接本地服务端配置接口，请稍后重试。',
      }));
    } finally {
      setCheckingConfig(false);
    }
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    currentUserIdRef.current = currentUser.id;
    void fetchApiConfig();

    let active = true;
    setCustomCharacters(loadStoredCustomCharacters(currentUser.id));
    setArtworks([]);
    setActiveArtworkId(null);
    setDrawActiveId(null);
    setComicChapters([BUILTIN_CHAPTER_ONE]);
    setActiveChapterId(BUILTIN_CHAPTER_ONE.id);

    void Promise.all([
      loadStoredArtworks(currentUser.id),
      loadStoredComicChapters(currentUser.id, BUILTIN_CHAPTER_ONE),
    ]).then(([storedArtworks, storedChapters]) => {
      if (!active) return;
      setArtworks(storedArtworks);
      if (storedChapters.length > 0) {
        setComicChapters(storedChapters);
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser, fetchApiConfig]);

  useEffect(() => {
    if (!currentUser) return;
    try {
      window.localStorage.setItem(
        getCustomCharsStorageKey(currentUser.id),
        JSON.stringify(customCharacters),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [currentUser, customCharacters]);

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with local sign-out even on network error
    }
    setMemorySessionToken(null);
    setCurrentUser(null);
    resetInMemoryUserState();
  }, [resetInMemoryUserState]);

  const selectCharacterPreset = useCallback(
    (characterId: string, targetLang: PromptLang = promptLang) => {
      setSelectedCharacterId(characterId);
      setErrorMessage(null);
      if (characterId === FREEFORM_CHARACTER_ID) {
        setPromptText('');
        setCanvasSize('auto');
        return;
      }
      const found = characters.find((c) => c.id === characterId);
      if (found) {
        setPromptText(targetLang === 'zh' ? found.promptZh : found.promptEn);
        setCanvasSize(found.defaultSize);
        const latestForChar = artworks.find((a) => a.characterId === found.id);
        if (latestForChar) {
          setActiveArtworkId(latestForChar.id);
        }
      }
    },
    [artworks, characters, promptLang],
  );

  const handleLanguageSwitch = (lang: PromptLang) => {
    setPromptLang(lang);
    if (selectedCharacter) {
      setPromptText(lang === 'zh' ? selectedCharacter.promptZh : selectedCharacter.promptEn);
    }
  };

  const buildFinalPrompt = useCallback(
    (baseText: string, lang: PromptLang, includeStyle: boolean) => {
      const trimmed = baseText.trim();
      if (!trimmed) return '';
      if (!includeStyle) return trimmed;
      const prefix = lang === 'zh' ? UNIFIED_STYLE_PREFIX_ZH : UNIFIED_STYLE_PREFIX_EN;
      return `${trimmed}\n${prefix}`;
    },
    [],
  );

  const handleCopyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleDownloadArtwork = (artwork: GeneratedArtwork) => {
    const safeName = artwork.characterName.replace(/[^\w\u4e00-\u9fa5-]+/g, '_') || 'artwork';
    const link = document.createElement('a');
    link.href = artwork.src;
    link.download = `${safeName}_${artwork.size}_${artwork.id.slice(-4)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDeleteArtwork = (id: string) => {
    setArtworks((prev) => prev.filter((item) => item.id !== id));
    if (currentUserIdRef.current) {
      void deleteStoredArtwork(currentUserIdRef.current, id);
    }
    if (activeArtworkId === id) {
      setActiveArtworkId(null);
    }
  };

  const handleCreateCustomCharacter = (character: CharacterProfile) => {
    setCustomCharacters((prev) => [...prev, character]);
    setSelectedCharacterId(character.id);
    setPromptText(promptLang === 'zh' ? character.promptZh : character.promptEn);
    setCanvasSize(character.defaultSize);
    setActiveTab('studio');
  };

  const handleDeleteCustomCharacter = (id: string) => {
    setCustomCharacters((prev) => prev.filter((c) => c.id !== id));
    if (selectedCharacterId === id) {
      selectCharacterPreset(INITIAL_CHARACTERS[0].id);
    }
  };

  const updateChapterById = useCallback(
    (chapterId: string, updater: (chapter: ComicChapter) => ComicChapter, persist = true) => {
      setComicChapters((prev) =>
        prev.map((chapter) => {
          if (chapter.id !== chapterId) return chapter;
          const updated = updater(chapter);
          if (persist && currentUserIdRef.current) {
            void saveStoredComicChapter(currentUserIdRef.current, updated);
          }
          return updated;
        }),
      );
    },
    [],
  );

  const handleChapterCreated = useCallback((chapter: ComicChapter) => {
    setComicChapters((prev) => [...prev, chapter]);
    if (currentUserIdRef.current) {
      void saveStoredComicChapter(currentUserIdRef.current, chapter);
    }
    setActiveChapterId(chapter.id);
    setActiveTab('comic');
  }, []);

  const handleDeleteChapter = useCallback((chapterId: string) => {
    if (chapterId === BUILTIN_CHAPTER_ONE.id) return;
    setComicChapters((prev) => prev.filter((c) => c.id !== chapterId));
    if (currentUserIdRef.current) {
      void deleteStoredComicChapter(currentUserIdRef.current, chapterId);
    }
    setActiveChapterId((prev) => (prev === chapterId ? BUILTIN_CHAPTER_ONE.id : prev));
  }, []);

  const handleUpdateComicPanel = useCallback(
    (panelId: string, updater: (prev: ComicPanel) => ComicPanel) => {
      setComicChapters((prev) =>
        prev.map((chapter) => {
          if (!chapter.panels.some((p) => p.id === panelId)) return chapter;
          const updatedChapter: ComicChapter = {
            ...chapter,
            panels: chapter.panels.map((p) => (p.id === panelId ? updater(p) : p)),
          };
          if (currentUserIdRef.current) {
            void saveStoredComicChapter(currentUserIdRef.current, updatedChapter);
          }
          return updatedChapter;
        }),
      );
    },
    [],
  );

  const handleAddBlankPanel = useCallback(() => {
    const chapterId = activeChapterIdRef.current;
    updateChapterById(chapterId, (chapter) => {
      const nextIndex = String(chapter.panels.length + 1).padStart(2, '0');
      const newPanel: ComicPanel = {
        id: `${chapter.id}-panel-${Date.now()}`,
        index: nextIndex,
        title: `新分镜 ${nextIndex}`,
        shotType: '中景 · 剧情推进',
        characters: ['主要角色'],
        narration: '',
        dialogues: [],
        promptZh: '现代都市悬疑漫画分镜场景，电影级光影构图，画面内不出现文字和对话框。',
        promptEn:
          'Modern Chinese urban mystery webtoon comic panel, cinematic lighting and composition, no text or speech bubbles.',
        size: chapter.panels[0]?.size || '1024x1365',
        status: 'idle',
      };
      return {
        ...chapter,
        panels: [...chapter.panels, newPanel],
      };
    });
  }, [updateChapterById]);

  const handleDeletePanel = useCallback(
    (panelId: string) => {
      const chapterId = activeChapterIdRef.current;
      updateChapterById(chapterId, (chapter) => {
        if (chapter.panels.length <= 1) return chapter;
        const remaining = chapter.panels
          .filter((p) => p.id !== panelId)
          .map((p, idx) => ({ ...p, index: String(idx + 1).padStart(2, '0') }));
        return {
          ...chapter,
          panels: remaining,
        };
      });
    },
    [updateChapterById],
  );

  const handleApplySizeToAllPanels = useCallback(
    (size: CanvasSizeValue) => {
      const chapterId = activeChapterIdRef.current;
      updateChapterById(chapterId, (chapter) => ({
        ...chapter,
        panels: chapter.panels.map((p) => ({ ...p, size })),
      }));
    },
    [updateChapterById],
  );

  const generateComicPanelById = useCallback(
    async (panelId: string, chapterIdOverride?: string): Promise<'ok' | 'unconfigured' | 'error'> => {
      const targetChapter =
        (chapterIdOverride
          ? comicChaptersRef.current.find((c) => c.id === chapterIdOverride)
          : comicChaptersRef.current.find((c) => c.panels.some((p) => p.id === panelId))) || null;

      const target = targetChapter?.panels.find((p) => p.id === panelId);
      if (!targetChapter || !target) return 'error';

      const basePrompt = (comicLang === 'zh' ? target.promptZh : target.promptEn).trim();
      if (!basePrompt) return 'error';

      const styleSuffix = comicLang === 'zh' ? COMIC_STYLE_PREFIX_ZH : COMIC_STYLE_PREFIX_EN;
      const finalPrompt = includeComicStyle ? `${basePrompt}\n${styleSuffix}` : basePrompt;

      updateChapterById(
        targetChapter.id,
        (chapter) => ({
          ...chapter,
          panels: chapter.panels.map((p) =>
            p.id === panelId ? { ...p, status: 'generating', errorMessage: undefined } : p,
          ),
        }),
        false,
      );

      try {
        const response = await apiFetch('/api/images/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: finalPrompt,
            model: comicModel.trim() || apiConfig.defaultModel || 'gpt-image-2.6',
            size: target.size,
            quality: comicQuality,
            n: 1,
          }),
        });

        const data = (await response.json()) as {
          error?: string;
          code?: string;
          model?: string;
          size?: CanvasSizeValue;
          quality?: QualityValue;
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
          const isUnconfigured = data.code === 'API_NOT_CONFIGURED';
          if (isUnconfigured) {
            setApiConfig((prev) => ({ ...prev, configured: false, message: data.error || null }));
          }
          updateChapterById(
            targetChapter.id,
            (chapter) => ({
              ...chapter,
              panels: chapter.panels.map((p) =>
                p.id === panelId
                  ? { ...p, status: 'error', errorMessage: data.error || '分镜生成失败。' }
                  : p,
              ),
            }),
            false,
          );
          return isUnconfigured ? 'unconfigured' : 'error';
        }

        const firstImg = Array.isArray(data.images) ? data.images[0] : undefined;
        if (!firstImg?.src) {
          updateChapterById(
            targetChapter.id,
            (chapter) => ({
              ...chapter,
              panels: chapter.panels.map((p) =>
                p.id === panelId
                  ? { ...p, status: 'error', errorMessage: '接口未返回有效图像。' }
                  : p,
              ),
            }),
            false,
          );
          return 'error';
        }

        const updatedPanel: ComicPanel = {
          ...target,
          imageSrc: firstImg.src,
          revisedPrompt: firstImg.revisedPrompt,
          status: 'done',
          errorMessage: undefined,
        };
        updateChapterById(
          targetChapter.id,
          (chapter) => ({
            ...chapter,
            panels: chapter.panels.map((p) => (p.id === panelId ? updatedPanel : p)),
          }),
          true,
        );

        const createdAt = data.createdAt || Date.now();
        const newArtwork: GeneratedArtwork = {
          id: `comic-${panelId}-${createdAt}`,
          src: firstImg.src,
          prompt: finalPrompt,
          revisedPrompt: firstImg.revisedPrompt,
          characterId: 'comic',
          characterName: `${targetChapter.title} · 第 ${target.index} 镜 ${target.title}`,
          model: data.model || comicModel,
          size: data.size || target.size,
          quality: data.quality || comicQuality,
          createdAt,
          r2Key: firstImg.r2Key,
          r2DateGroup: firstImg.r2DateGroup,
          r2PublicUrl: firstImg.r2PublicUrl,
        };
        setArtworks((prev) => [newArtwork, ...prev]);
        if (currentUserIdRef.current) {
          void saveStoredArtworks(currentUserIdRef.current, [newArtwork]);
        }
        setApiConfig((prev) => ({ ...prev, configured: true, message: null }));
        return 'ok';
      } catch {
        updateChapterById(
          targetChapter.id,
          (chapter) => ({
            ...chapter,
            panels: chapter.panels.map((p) =>
              p.id === panelId
                ? { ...p, status: 'error', errorMessage: '网络异常，无法连接生图服务。' }
                : p,
            ),
          }),
          false,
        );
        return 'error';
      }
    },
    [apiConfig.defaultModel, comicLang, comicModel, comicQuality, includeComicStyle, updateChapterById],
  );

  const handleGenerateAllComicPanels = useCallback(async () => {
    if (isBatchRunning) return;

    const currentChapter =
      comicChaptersRef.current.find((c) => c.id === activeChapterIdRef.current) ||
      comicChaptersRef.current[0];
    if (!currentChapter) return;

    const allDone = currentChapter.panels.every((p) => p.status === 'done' && p.imageSrc);
    const queue = allDone
      ? currentChapter.panels.map((p) => p.id)
      : currentChapter.panels
          .filter((p) => !p.imageSrc || p.status !== 'done')
          .map((p) => p.id);

    if (queue.length === 0) return;

    batchCancelRef.current = false;
    setIsBatchRunning(true);

    for (const panelId of queue) {
      if (batchCancelRef.current) break;
      setActiveBatchPanelId(panelId);
      const result = await generateComicPanelById(panelId, currentChapter.id);
      if (result === 'unconfigured') {
        break;
      }
    }

    setActiveBatchPanelId(null);
    setIsBatchRunning(false);
  }, [generateComicPanelById, isBatchRunning]);

  const handleStopBatch = useCallback(() => {
    batchCancelRef.current = true;
  }, []);

  const handleGenerate = useCallback(async () => {
    const finalPrompt = buildFinalPrompt(promptText, promptLang, appendUnifiedStyle);
    if (!finalPrompt) {
      setErrorMessage('请先选择角色预设或输入生图提示词。');
      promptTextareaRef.current?.focus();
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);

    try {
      const response = await apiFetch('/api/images/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: finalPrompt,
          model: modelName.trim() || apiConfig.defaultModel || 'gpt-image-2.6',
          size: canvasSize,
          quality,
          n: batchCount,
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        code?: string;
        model?: string;
        size?: CanvasSizeValue;
        quality?: QualityValue;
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
          setApiConfig((prev) => ({ ...prev, configured: false, message: data.error || null }));
        }
        setErrorMessage(data.error || '图像生成失败，请稍后重试。');
        return;
      }

      const returnedImages = Array.isArray(data.images) ? data.images : [];
      if (returnedImages.length === 0) {
        setErrorMessage('服务端未返回可用图像。');
        return;
      }

      const charName = selectedCharacter ? selectedCharacter.name : '自由创作';
      const createdBase = data.createdAt || Date.now();
      const createdArtworks: GeneratedArtwork[] = returnedImages.map((img, idx) => ({
        id: `art-${createdBase}-${idx}`,
        src: img.src,
        prompt: finalPrompt,
        revisedPrompt: img.revisedPrompt,
        characterId: selectedCharacterId,
        characterName: charName,
        model: data.model || modelName,
        size: data.size || canvasSize,
        quality: data.quality || quality,
        createdAt: createdBase + idx,
        r2Key: img.r2Key,
        r2DateGroup: img.r2DateGroup,
        r2PublicUrl: img.r2PublicUrl,
      }));

      setArtworks((prev) => [...createdArtworks, ...prev]);
      if (currentUserIdRef.current) {
        void saveStoredArtworks(currentUserIdRef.current, createdArtworks);
      }
      setActiveArtworkId(createdArtworks[0].id);
      setApiConfig((prev) => ({ ...prev, configured: true, message: null }));
    } catch {
      setErrorMessage('网络请求异常，请确认服务正在运行并稍后重试。');
    } finally {
      setIsGenerating(false);
    }
  }, [
    apiConfig.defaultModel,
    appendUnifiedStyle,
    batchCount,
    buildFinalPrompt,
    canvasSize,
    modelName,
    promptLang,
    promptText,
    quality,
    selectedCharacter,
    selectedCharacterId,
  ]);

  const handlePromptDraw = useCallback(
    async (styleSuffix: string) => {
      const trimmed = drawPrompt.trim();
      if (!trimmed) {
        setDrawError('请先输入你想要绘制的画面提示词。');
        return;
      }

      const finalPrompt = styleSuffix ? `${trimmed}，${styleSuffix}` : trimmed;
      setIsDrawing(true);
      setDrawError(null);

      try {
        const hasRefs = drawReferenceImages.length > 0;
        let response: Response;

        if (hasRefs) {
          const refDataUrls = await Promise.all(
            drawReferenceImages.map((item) => ensureImageDataUrl(item.src)),
          );
          response = await apiFetch('/api/images/edit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageDataUrl: refDataUrls[0],
              referenceImageDataUrls: refDataUrls.slice(1),
              prompt: finalPrompt,
              model: drawModel.trim() || apiConfig.defaultModel || 'gpt-image-2.6',
              size: drawSize,
              quality: drawQuality,
              n: drawCount,
              kind: 'gen',
            }),
          });
        } else {
          response = await apiFetch('/api/images/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: finalPrompt,
              model: drawModel.trim() || apiConfig.defaultModel || 'gpt-image-2.6',
              size: drawSize,
              quality: drawQuality,
              n: drawCount,
            }),
          });
        }

        const data = (await response.json()) as {
          error?: string;
          code?: string;
          model?: string;
          size?: CanvasSizeValue;
          quality?: QualityValue;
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
            setApiConfig((prev) => ({ ...prev, configured: false, message: data.error || null }));
          }
          setDrawError(data.error || '图像生成失败，请稍后重试。');
          return;
        }

        const returnedImages = Array.isArray(data.images) ? data.images : [];
        if (returnedImages.length === 0) {
          setDrawError('服务端未返回可用图像。');
          return;
        }

        const createdBase = data.createdAt || Date.now();
        const shortTitle = trimmed.length > 14 ? `${trimmed.slice(0, 14)}…` : trimmed;
        const createdArtworks: GeneratedArtwork[] = returnedImages.map((img, idx) => ({
          id: `draw-${createdBase}-${idx}`,
          src: img.src,
          prompt: finalPrompt,
          revisedPrompt: img.revisedPrompt,
          characterId: PROMPT_DRAW_CATEGORY_ID,
          characterName: shortTitle,
          model: data.model || drawModel,
          size: data.size || drawSize,
          quality: data.quality || drawQuality,
          createdAt: createdBase + idx,
          r2Key: img.r2Key,
          r2DateGroup: img.r2DateGroup,
          r2PublicUrl: img.r2PublicUrl,
        }));

        setArtworks((prev) => [...createdArtworks, ...prev]);
        if (currentUserIdRef.current) {
          void saveStoredArtworks(currentUserIdRef.current, createdArtworks);
        }
        setDrawActiveId(createdArtworks[0].id);
        setApiConfig((prev) => ({ ...prev, configured: true, message: null }));
      } catch (err: unknown) {
        setDrawError(
          err instanceof Error && err.message
            ? err.message
            : '网络请求异常，请确认服务正在运行并稍后重试。',
        );
      } finally {
        setIsDrawing(false);
      }
    },
    [
      apiConfig.defaultModel,
      drawCount,
      drawModel,
      drawPrompt,
      drawQuality,
      drawReferenceImages,
      drawSize,
    ],
  );

  const handleTopBarPrimaryAction = () => {
    if (activeTab === 'draw') {
      void handlePromptDraw(drawStyleSuffixRef.current);
      return;
    }
    if (activeTab === 'comic') {
      void handleGenerateAllComicPanels();
      return;
    }
    if (activeTab !== 'studio') {
      setActiveTab('draw');
      return;
    }
    void handleGenerate();
  };

  const nextCustomIndex = String(characters.length + 1).padStart(2, '0');

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F6F4] text-[#66666D]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#C83E2B]" />
        <span className="text-sm">正在验证登录状态…</span>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthGateScreen
        needsSetup={needsSetup}
        onAuthenticated={(user) => {
          setNeedsSetup(false);
          setCurrentUser(user);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F6F4] text-[#141416]">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onPrimaryAction={handleTopBarPrimaryAction}
        currentUser={currentUser}
        onOpenAccount={() => setIsAccountModalOpen(true)}
        artworkCount={artworks.length}
        comicDoneCount={comicDoneCount}
        comicTotalCount={activeChapter.panels.length}
        isBusy={isDrawing || isGenerating || isBatchRunning}
      />

      <main className="mx-auto max-w-[1440px] px-6 py-8 lg:px-10 lg:py-10">
        {/* Secrets Configuration Notice (Only shown when server env vars are not yet configured) */}
        {!apiConfig.configured && (
          <section
            aria-label="接口配置指引"
            className="mb-8 flex flex-col justify-between gap-4 rounded-xl border border-[#DFDFDA] bg-white px-6 py-5 sm:flex-row sm:items-center"
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#141416]">
                <AlertCircle className="h-4 w-4 text-[#C83E2B]" />
                <span>请在 AI Studio Secrets 面板配置生图接口环境变量</span>
              </div>
              <p className="text-sm leading-relaxed text-[#52525B]">
                为保障密钥安全，接口密钥仅由服务端读取。请在右侧 Secrets 中添加{' '}
                <code className="rounded bg-[#F2F2EE] px-1.5 py-0.5 font-mono text-xs text-[#141416]">
                  IMAGE_API_URL
                </code>{' '}
                与{' '}
                <code className="rounded bg-[#F2F2EE] px-1.5 py-0.5 font-mono text-xs text-[#141416]">
                  IMAGE_API_KEY
                </code>
                （可选{' '}
                <code className="rounded bg-[#F2F2EE] px-1.5 py-0.5 font-mono text-xs text-[#141416]">
                  IMAGE_API_MODEL
                </code>
                ），保存后点击右侧刷新即可一键生成整章漫画。
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchApiConfig()}
              disabled={checkingConfig}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#DCDCD8] bg-[#FAFAF8] px-4 py-2 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F0F0EC] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingConfig ? 'animate-spin' : ''}`} />
              {checkingConfig ? '检测中…' : '重新检测配置'}
            </button>
          </section>
        )}

        {/* TAB: PROMPT-TO-IMAGE DRAWING STUDIO */}
        {activeTab === 'draw' && (
          <PromptDrawStudio
            prompt={drawPrompt}
            onPromptChange={setDrawPrompt}
            referenceImages={drawReferenceImages}
            onReferenceImagesChange={setDrawReferenceImages}
            size={drawSize}
            onSizeChange={setDrawSize}
            quality={drawQuality}
            onQualityChange={setDrawQuality}
            count={drawCount}
            onCountChange={setDrawCount}
            model={drawModel}
            onModelChange={setDrawModel}
            isGenerating={isDrawing}
            errorMessage={drawError}
            history={promptDrawHistory}
            activeArtwork={activeDrawArtwork}
            onSelectArtwork={setDrawActiveId}
            onGenerate={handlePromptDraw}
            onOpenLightbox={setLightboxArtwork}
            onDownload={handleDownloadArtwork}
            onEditArtwork={(art) =>
              setEditTarget({
                imageSrc: art.src,
                label: art.characterName,
                characterId: PROMPT_DRAW_CATEGORY_ID,
              })
            }
            onUploadToEdit={() =>
              setEditTarget({
                label: '本地图片修改',
                characterId: PROMPT_DRAW_CATEGORY_ID,
              })
            }
            onStyleSuffixChange={(suffix) => {
              drawStyleSuffixRef.current = suffix;
            }}
          />
        )}

        {/* TAB 0: MULTI-CHAPTER COMIC STUDIO */}
        {activeTab === 'comic' && (
          <ComicStudio
            chapters={comicChapters}
            activeChapter={activeChapter}
            onSelectChapter={setActiveChapterId}
            onOpenUploadChapter={() => setIsUploadChapterOpen(true)}
            onDeleteChapter={handleDeleteChapter}
            onUpdatePanel={handleUpdateComicPanel}
            onAddBlankPanel={handleAddBlankPanel}
            onDeletePanel={handleDeletePanel}
            onGenerateSinglePanel={async (id) => {
              await generateComicPanelById(id, activeChapter.id);
            }}
            onGenerateAllPanels={handleGenerateAllComicPanels}
            onStopBatch={handleStopBatch}
            isBatchRunning={isBatchRunning}
            activeBatchPanelId={activeBatchPanelId}
            comicLang={comicLang}
            onComicLangChange={setComicLang}
            includeComicStyle={includeComicStyle}
            onIncludeComicStyleChange={setIncludeComicStyle}
            comicQuality={comicQuality}
            onComicQualityChange={setComicQuality}
            comicModel={comicModel}
            onComicModelChange={setComicModel}
            onApplySizeToAll={handleApplySizeToAllPanels}
            onOpenLightbox={setLightboxArtwork}
            onEditPanel={(panel) => {
              if (!panel.imageSrc) return;
              setEditTarget({
                imageSrc: panel.imageSrc,
                label: `${activeChapter.title} · 第 ${panel.index} 镜 ${panel.title}`,
                characterId: 'comic',
                comicPanelId: panel.id,
              });
            }}
          />
        )}

        {/* TAB 1: SINGLE-IMAGE STUDIO WORKBENCH */}
        {activeTab === 'studio' && (
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[440px_1fr] xl:gap-12">
            {/* Left Column: Preset Picker + Prompt & Canvas Controls */}
            <section className="space-y-7 rounded-2xl border border-[#E5E5E1] bg-white p-6">
              {/* Character Selector */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h1 className="font-display text-lg font-bold text-[#141416]">角色预设</h1>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setEditTarget({
                          label: '本地图片修改',
                          characterId: FREEFORM_CHARACTER_ID,
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#C83E2B] transition-colors hover:text-[#B23524] whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      上传改图
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddModalOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] transition-colors hover:text-[#141416] whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      新增角色
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {characters.map((char) => {
                    const isSelected = selectedCharacterId === char.id;
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => selectCharacterPreset(char.id)}
                        className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          isSelected
                            ? 'border-[#141416] bg-[#141416] text-white'
                            : 'border-[#E5E5E1] bg-[#FAFAF8] text-[#141416] hover:border-[#C8C8C2] hover:bg-white'
                        }`}
                      >
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isSelected ? 'text-white/65' : 'text-[#82828A]'
                          }`}
                        >
                          {char.index}
                        </span>
                        <span className="mt-0.5 w-full truncate text-sm font-semibold">
                          {char.name}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => selectCharacterPreset(FREEFORM_CHARACTER_ID)}
                    className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      selectedCharacterId === FREEFORM_CHARACTER_ID
                        ? 'border-[#141416] bg-[#141416] text-white'
                        : 'border-[#E5E5E1] bg-[#FAFAF8] text-[#141416] hover:border-[#C8C8C2] hover:bg-white'
                    }`}
                  >
                    <span
                      className={`font-mono text-[11px] ${
                        selectedCharacterId === FREEFORM_CHARACTER_ID
                          ? 'text-white/65'
                          : 'text-[#82828A]'
                      }`}
                    >
                      00
                    </span>
                    <span className="mt-0.5 w-full truncate text-sm font-semibold">自由创作</span>
                  </button>
                </div>

                {selectedCharacter && (
                  <p className="pt-1 text-xs leading-relaxed text-[#66666D]">
                    <span>{selectedCharacter.ageLabel}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{selectedCharacter.identity}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{selectedCharacter.roleInTeam}</span>
                  </p>
                )}
              </div>

              <hr className="border-[#EEEEEA]" />

              {/* Prompt Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="prompt-editor" className="text-sm font-semibold text-[#141416]">
                    画面提示词
                  </label>

                  <div className="flex items-center gap-1 rounded-lg bg-[#F2F2EE] p-0.5">
                    <button
                      type="button"
                      onClick={() => handleLanguageSwitch('zh')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        promptLang === 'zh'
                          ? 'bg-white text-[#141416] shadow-xs'
                          : 'text-[#66666D] hover:text-[#141416]'
                      }`}
                    >
                      中文
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLanguageSwitch('en')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        promptLang === 'en'
                          ? 'bg-white text-[#141416] shadow-xs'
                          : 'text-[#66666D] hover:text-[#141416]'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                <textarea
                  id="prompt-editor"
                  ref={promptTextareaRef}
                  rows={6}
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  placeholder="输入角色外貌、衣着、神态、光影与场景描述，例如：一只戴墨镜的猫，赛博朋克风格…"
                  className="w-full resize-y rounded-xl border border-[#DCDCD8] bg-[#FAFAF8] px-3.5 py-3 text-sm leading-relaxed text-[#141416] outline-none transition-colors focus:border-[#141416] focus:bg-white"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66666D]">
                  <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                    <input
                      type="checkbox"
                      checked={appendUnifiedStyle}
                      onChange={(e) => setAppendUnifiedStyle(e.target.checked)}
                      className="h-4 w-4 rounded border-[#C8C8C2] accent-[#141416]"
                    />
                    <span>附加统一都市悬疑画风前缀</span>
                  </label>

                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-[#82828A]">
                      {promptText.trim().length} 字
                    </span>
                    {selectedCharacter && (
                      <button
                        type="button"
                        onClick={() =>
                          setPromptText(
                            promptLang === 'zh'
                              ? selectedCharacter.promptZh
                              : selectedCharacter.promptEn,
                          )
                        }
                        className="inline-flex items-center gap-1 text-[#52525B] transition-colors hover:text-[#141416]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        还原
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          buildFinalPrompt(promptText, promptLang, appendUnifiedStyle),
                          'composer',
                        )
                      }
                      className="inline-flex items-center gap-1 text-[#52525B] transition-colors hover:text-[#141416]"
                    >
                      {copiedId === 'composer' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === 'composer' ? '已复制' : '复制'}
                    </button>
                  </div>
                </div>
              </div>

              <hr className="border-[#EEEEEA]" />

              {/* Canvas Ratio & Generation Parameters */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-[#141416]">画布比例与尺寸</span>
                    <span className="font-mono text-xs tabular-nums text-[#77777F]">
                      {activeSizeOption.usage}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {SIZE_OPTIONS.map((option) => {
                      const active = canvasSize === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setCanvasSize(option.value)}
                          className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#141416] bg-[#141416] text-white'
                              : 'border-[#E5E5E1] bg-[#FAFAF8] text-[#141416] hover:border-[#C8C8C2]'
                          }`}
                        >
                          <div className="text-xs font-semibold whitespace-nowrap">
                            {option.label}
                          </div>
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
                          onClick={() => setQuality(opt.value)}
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
                      {[1, 2, 4].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setBatchCount(count)}
                          className={`rounded-md py-1.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                            batchCount === count
                              ? 'bg-white text-[#141416] shadow-xs'
                              : 'text-[#66666D] hover:text-[#141416]'
                          }`}
                        >
                          {count} 张
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="model-input" className="block text-xs font-medium text-[#52525B]">
                    生图模型标识
                  </label>
                  <input
                    id="model-input"
                    type="text"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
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
                onClick={() => void handleGenerate()}
                disabled={isGenerating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C83E2B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B23524] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isGenerating && <Loader2 className="h-4 w-4 animate-spin" />}
                {isGenerating ? '正在请求模型绘制图像…' : '生成角色图像'}
              </button>
            </section>

            {/* Right Column: Main Gallery Preview Stage */}
            <section className="space-y-6">
              <div className="rounded-2xl border border-[#E5E5E1] bg-white p-6 lg:p-8">
                {/* Stage Header */}
                <div className="mb-5 flex flex-wrap items-baseline justify-between gap-4 border-b border-[#EEEEEA] pb-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold tracking-tight text-[#141416]">
                      {activeArtwork
                        ? activeArtwork.characterName
                        : selectedCharacter
                          ? selectedCharacter.name
                          : '自由创作画布'}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[#77777F]">
                      {activeArtwork ? (
                        <>
                          <span>{activeArtwork.model}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeArtwork.size}</span>
                          <span aria-hidden="true">·</span>
                          <span>画质 {activeArtwork.quality}</span>
                        </>
                      ) : (
                        <>
                          <span>{modelName || 'gpt-image-2.6'}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {activeSizeOption.label} ({activeSizeOption.ratioLabel})
                          </span>
                          {selectedCharacter && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">{selectedCharacter.identity}</span>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {activeArtwork && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEditTarget({
                            imageSrc: activeArtwork.src,
                            label: activeArtwork.characterName,
                            characterId: activeArtwork.characterId,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#C83E2B]/40 bg-[#C83E2B]/5 px-3 py-1.5 text-xs font-medium text-[#B23524] transition-colors hover:bg-[#C83E2B]/10 whitespace-nowrap"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        局部改图
                      </button>
                      <button
                        type="button"
                        onClick={() => setLightboxArtwork(activeArtwork)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD8] px-3 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
                      >
                        <Expand className="h-3.5 w-3.5" />
                        查看大图
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadArtwork(activeArtwork)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#141416] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        下载 PNG
                      </button>
                    </div>
                  )}
                </div>

                {/* Main Canvas Frame */}
                <div className="flex min-h-[520px] items-center justify-center rounded-xl bg-[#F2F2EE] p-5 sm:p-8">
                  {isGenerating ? (
                    <div
                      className={`flex w-full max-w-[420px] flex-col items-center justify-center rounded-xl border border-[#DCDCD8] bg-white/90 p-8 text-center ${activeSizeOption.aspectClass}`}
                    >
                      <Loader2 className="h-7 w-7 animate-spin text-[#C83E2B]" />
                      <p className="mt-4 font-display text-lg font-semibold text-[#141416]">
                        正在显影绘制中
                      </p>
                      <p className="mt-1.5 font-mono text-xs tabular-nums text-[#77777F]">
                        {modelName} · {canvasSize} · {batchCount} 张
                      </p>
                    </div>
                  ) : activeArtwork ? (
                    <div className="group relative flex max-h-[680px] w-full items-center justify-center">
                      <img
                        src={activeArtwork.src}
                        alt={`${activeArtwork.characterName} 角色立绘`}
                        referrerPolicy="no-referrer"
                        onClick={() => setLightboxArtwork(activeArtwork)}
                        className="max-h-[640px] max-w-full cursor-zoom-in rounded-lg object-contain shadow-sm"
                      />
                    </div>
                  ) : (
                    <div className="mx-auto max-w-lg space-y-6 py-8">
                      <div className="space-y-2">
                        <p className="font-mono text-xs tabular-nums text-[#82828A]">
                          {selectedCharacter
                            ? `角色档案 ${selectedCharacter.index} · ${selectedCharacter.ageLabel}`
                            : '自由创作模式'}
                        </p>
                        <h3 className="font-display text-3xl font-bold tracking-tight text-[#141416] [text-wrap:balance]">
                          {selectedCharacter
                            ? selectedCharacter.catchphrase
                              ? `${selectedCharacter.name} — ${selectedCharacter.catchphrase}`
                              : selectedCharacter.name
                            : '输入任意场景或角色描述'}
                        </h3>
                      </div>

                      {selectedCharacter ? (
                        <div className="space-y-4 border-t border-[#DCDCD8] pt-5 text-sm leading-relaxed text-[#3F3F46]">
                          <p>{selectedCharacter.summary}</p>
                          <dl className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                            <div>
                              <dt className="text-xs font-semibold text-[#141416]">核心特点</dt>
                              <dd className="mt-1 text-xs leading-relaxed text-[#52525B]">
                                {selectedCharacter.traits}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-xs font-semibold text-[#141416]">性格弱点与边界</dt>
                              <dd className="mt-1 text-xs leading-relaxed text-[#52525B]">
                                {selectedCharacter.weakness}
                              </dd>
                            </div>
                          </dl>
                          <p className="border-t border-[#E4E4DF] pt-3 text-xs text-[#66666D]">
                            {selectedCharacter.detailNote}
                          </p>
                        </div>
                      ) : (
                        <p className="border-t border-[#DCDCD8] pt-5 text-sm leading-relaxed text-[#52525B]">
                          在左侧输入自定义提示词（如新章节场景、道具特写或配角形象），选择画布比例后点击「生成角色图像」即可直接调用你的生图接口。
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Session Filmstrip */}
                {artworks.length > 0 && (
                  <div className="mt-6 border-t border-[#EEEEEA] pt-5">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#52525B]">
                        已自动保存生成记录（{artworks.length}）
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('gallery')}
                        className="text-xs font-medium text-[#141416] underline-offset-4 hover:underline"
                      >
                        前往作品画廊
                      </button>
                    </div>
                    <div className="flex gap-3 overflow-x-auto pb-1">
                      {artworks.map((art) => {
                        const isCurrent = activeArtwork?.id === art.id;
                        return (
                          <button
                            key={art.id}
                            type="button"
                            onClick={() => setActiveArtworkId(art.id)}
                            className={`group relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border transition-all ${
                              isCurrent
                                ? 'border-[#C83E2B] ring-2 ring-[#C83E2B]/25'
                                : 'border-[#E5E5E1] opacity-80 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={art.src}
                              alt={art.characterName}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-1.5 py-0.5 text-left text-[10px] font-medium text-white truncate">
                              {art.characterName}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: CHARACTER DOSSIER GRID */}
        {activeTab === 'characters' && (
          <section className="space-y-8">
            <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E1] pb-6 sm:flex-row sm:items-end">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-[#141416]">
                  小说角色档案
                </h1>
                <p className="text-sm text-[#66666D]">
                  共收录{' '}
                  <span className="font-mono tabular-nums text-[#141416]">{characters.length}</span>{' '}
                  位角色设定与配套双语生图提示词，点击任意卡片即可载入工作台绘制。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#141416] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                新增角色预设
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {characters.map((char) => {
                const latestPortrait = artworks.find((a) => a.characterId === char.id);
                return (
                  <article
                    key={char.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#E5E5E1] bg-white p-6"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono text-xs tabular-nums text-[#82828A]">
                              {char.index}.
                            </span>
                            <h2 className="font-display text-xl font-bold text-[#141416]">
                              {char.name}
                            </h2>
                          </div>
                          <p className="mt-1 text-xs text-[#66666D]">
                            <span>{char.ageLabel}</span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>{char.identity}</span>
                          </p>
                        </div>

                        {latestPortrait ? (
                          <button
                            type="button"
                            onClick={() => setLightboxArtwork(latestPortrait)}
                            className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#E5E5E1]"
                          >
                            <img
                              src={latestPortrait.src}
                              alt={`${char.name} 已生成立绘`}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ) : (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-[#EAEAE6] bg-[#F6F6F4] font-display text-xl font-bold text-[#9A9AA2]">
                            {char.name.slice(0, 1)}
                          </div>
                        )}
                      </div>

                      <p className="text-sm leading-relaxed text-[#3F3F46]">{char.summary}</p>

                      <div className="space-y-2 border-t border-[#F0F0EC] pt-4 text-xs leading-relaxed text-[#52525B]">
                        <p>
                          <strong className="font-semibold text-[#141416]">定位：</strong>
                          {char.roleInTeam}
                        </p>
                        <p>
                          <strong className="font-semibold text-[#141416]">特质：</strong>
                          {char.traits}
                        </p>
                        <p>
                          <strong className="font-semibold text-[#141416]">弱点：</strong>
                          {char.weakness}
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 flex items-center justify-between gap-2 border-t border-[#EEEEEA] pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          selectCharacterPreset(char.id);
                          setActiveTab('studio');
                        }}
                        className="rounded-lg bg-[#141416] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap"
                      >
                        载入工作台
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              buildFinalPrompt(char.promptZh, 'zh', true),
                              `char-${char.id}`,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCDCD8] px-3 py-2 text-xs font-medium text-[#3F3F46] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
                        >
                          {copiedId === `char-${char.id}` ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedId === `char-${char.id}` ? '已复制' : '复制提示词'}
                        </button>

                        {char.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomCharacter(char.id)}
                            aria-label={`删除 ${char.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#77777F] transition-colors hover:border-[#C83E2B]/40 hover:text-[#C83E2B]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 3: ARTWORK GALLERY */}
        {activeTab === 'gallery' && (
          <section className="space-y-8">
            <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E1] pb-6 md:flex-row md:items-end">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-display text-3xl font-bold tracking-tight text-[#141416]">
                    作品画廊
                  </h1>
                  <div className="inline-flex items-center rounded-lg bg-[#EAEAE6] p-1">
                    <button
                      type="button"
                      onClick={() => setGallerySource('local')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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
                    onClick={() =>
                      setEditTarget({
                        label: '本地图片修改',
                        characterId: FREEFORM_CHARACTER_ID,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD8] bg-white px-3 py-1.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F3F3F0] whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    上传本地图片修改
                  </button>
                </div>
                <p className="text-sm text-[#66666D]">
                  {apiConfig.r2Configured ? (
                    <>
                      已开启 Cloudflare R2 自动归档（
                      <span className="font-mono text-xs text-[#141416]">
                        {apiConfig.r2Prefix || 'images'}/年/月/日/
                      </span>
                      ），当前本地索引{' '}
                      <span className="font-mono tabular-nums text-[#141416]">
                        {artworks.length}
                      </span>{' '}
                      张作品。
                    </>
                  ) : (
                    <>
                      已本地自动保存{' '}
                      <span className="font-mono tabular-nums text-[#141416]">
                        {artworks.length}
                      </span>{' '}
                      张作品，在 Secrets 配置 R2 后可自动按年月日同步至云端对象存储。
                    </>
                  )}
                </p>
              </div>

              {gallerySource === 'local' && (
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EAEAE6] p-1">
                  <button
                    type="button"
                    onClick={() => setGalleryFilter('all')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      galleryFilter === 'all'
                        ? 'bg-white text-[#141416] shadow-xs'
                        : 'text-[#66666D] hover:text-[#141416]'
                    }`}
                  >
                    全部
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryFilter(PROMPT_DRAW_CATEGORY_ID)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      galleryFilter === PROMPT_DRAW_CATEGORY_ID
                        ? 'bg-white text-[#141416] shadow-xs'
                        : 'text-[#66666D] hover:text-[#141416]'
                    }`}
                  >
                    提示词画图
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryFilter('comic')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      galleryFilter === 'comic'
                        ? 'bg-white text-[#141416] shadow-xs'
                        : 'text-[#66666D] hover:text-[#141416]'
                    }`}
                  >
                    章节漫画
                  </button>
                  {characters.map((char) => (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => setGalleryFilter(char.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        galleryFilter === char.id
                          ? 'bg-white text-[#141416] shadow-xs'
                          : 'text-[#66666D] hover:text-[#141416]'
                      }`}
                    >
                      {char.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setGalleryFilter(FREEFORM_CHARACTER_ID)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      galleryFilter === FREEFORM_CHARACTER_ID
                        ? 'bg-white text-[#141416] shadow-xs'
                        : 'text-[#66666D] hover:text-[#141416]'
                    }`}
                  >
                    自由创作
                  </button>
                </div>
              )}
            </div>

            {gallerySource === 'r2' ? (
              <R2CloudGallery
                r2Configured={Boolean(apiConfig.r2Configured)}
                r2Bucket={apiConfig.r2Bucket}
                r2Prefix={apiConfig.r2Prefix}
                onOpenLightbox={setLightboxArtwork}
                onEditCloudImage={(item) =>
                  setEditTarget({
                    imageSrc: item.src,
                    label: item.key.split('/').pop() || 'R2 云端图片',
                    characterId: FREEFORM_CHARACTER_ID,
                  })
                }
              />
            ) : filteredGalleryArtworks.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5E5E1] bg-white px-6 py-20 text-center">
                <p className="font-display text-xl font-bold text-[#141416]">暂无已生成的作品</p>
                <p className="mt-2 max-w-md text-sm text-[#66666D]">
                  前往「章节漫画」上传小说章节并一键绘制整章条漫，或在「提示词画图」「角色生图」中创作单张作品。
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('comic')}
                  className="mt-6 rounded-lg bg-[#C83E2B] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B23524]"
                >
                  前往章节漫画
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredGalleryArtworks.map((art) => (
                  <figure
                    key={art.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#E5E5E1] bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxArtwork(art)}
                      className="relative aspect-[3/4] w-full cursor-zoom-in overflow-hidden bg-[#141416]"
                    >
                      <img
                        src={art.src}
                        alt={`${art.characterName} 角色插画`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-200 hover:scale-[1.02]"
                      />
                    </button>
                    <figcaption className="flex items-center justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#141416]">
                          {art.characterName}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[#77777F]">
                          {art.size} · {art.model}
                          {art.r2DateGroup ? ` · R2 ${art.r2DateGroup}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEditTarget({
                              imageSrc: art.src,
                              label: art.characterName,
                              characterId: art.characterId,
                            })
                          }
                          aria-label={`修改 ${art.characterName} 图片`}
                          title="局部修改此图"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#3F3F46] transition-colors hover:border-[#C83E2B]/50 hover:text-[#C83E2B]"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadArtwork(art)}
                          aria-label={`下载 ${art.characterName} 图片`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCDCD8] text-[#3F3F46] transition-colors hover:bg-[#F3F3F0]"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteArtwork(art.id)}
                          aria-label={`删除 ${art.characterName} 图片`}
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
        )}
      </main>

      <ArtworkLightbox
        artwork={lightboxArtwork}
        onClose={() => setLightboxArtwork(null)}
        onDownload={handleDownloadArtwork}
        onEdit={(art) =>
          setEditTarget({
            imageSrc: art.src,
            label: art.characterName,
            characterId: art.characterId,
          })
        }
        onDelete={handleDeleteArtwork}
      />

      <ImageEditModal
        target={editTarget}
        defaultModel={apiConfig.defaultModel || modelName}
        onClose={() => setEditTarget(null)}
        onSaveToGallery={(newArtworks) => {
          setArtworks((prev) => [...newArtworks, ...prev]);
          if (currentUserIdRef.current) {
            void saveStoredArtworks(currentUserIdRef.current, newArtworks);
          }
          if (newArtworks[0]) {
            setActiveArtworkId(newArtworks[0].id);
          }
        }}
        onReplaceComicPanel={(panelId, newImageSrc, revisedPrompt) => {
          handleUpdateComicPanel(panelId, (prev) => ({
            ...prev,
            imageSrc: newImageSrc,
            revisedPrompt,
            status: 'done',
            errorMessage: undefined,
          }));
        }}
        onApiNotConfigured={(msg) =>
          setApiConfig((prev) => ({ ...prev, configured: false, message: msg }))
        }
      />

      <CharacterFormModal
        open={isAddModalOpen}
        nextIndex={nextCustomIndex}
        onClose={() => setIsAddModalOpen(false)}
        onCreate={handleCreateCustomCharacter}
      />

      <UploadChapterModal
        open={isUploadChapterOpen}
        characters={characters}
        onClose={() => setIsUploadChapterOpen(false)}
        onChapterCreated={handleChapterCreated}
      />

      <AccountModal
        open={isAccountModalOpen}
        currentUser={currentUser}
        r2Prefix={apiConfig.r2Prefix}
        onClose={() => setIsAccountModalOpen(false)}
        onLogout={handleLogout}
      />
    </div>
  );
}
