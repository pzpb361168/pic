import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { ArtworkLightbox } from './components/ArtworkLightbox';
import { AuthGateScreen } from './components/AuthGateScreen';
import { GalleryView } from './components/GalleryView';
import { ImageEditModal, type ImageEditTarget } from './components/ImageEditModal';
import {
  PROMPT_DRAW_CATEGORY_ID,
  PromptDrawStudio,
  type DrawReferenceImage,
} from './components/PromptDrawStudio';
import { TopBar } from './components/TopBar';
import type {
  ApiConfigStatus,
  AuthUser,
  CanvasSizeValue,
  GeneratedArtwork,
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
  loadStoredArtworks,
  saveStoredArtworks,
} from './utils/artworkStorage';

const MAX_DRAW_REFERENCES = 4;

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

  // Server config & artworks state
  const [apiConfig, setApiConfig] = useState<ApiConfigStatus>({
    configured: true,
    defaultModel: 'gpt-image-2.6',
    endpointHost: null,
    message: null,
  });
  const [checkingConfig, setCheckingConfig] = useState<boolean>(false);

  const [artworks, setArtworks] = useState<GeneratedArtwork[]>([]);
  const [lightboxArtwork, setLightboxArtwork] = useState<GeneratedArtwork | null>(null);
  const [editTarget, setEditTarget] = useState<ImageEditTarget | null>(null);

  const activeDrawArtwork = useMemo(() => {
    if (drawActiveId) {
      const found = artworks.find((a) => a.id === drawActiveId);
      if (found) return found;
    }
    return artworks[0] || null;
  }, [artworks, drawActiveId]);

  const resetInMemoryUserState = useCallback(() => {
    setArtworks([]);
    setDrawActiveId(null);
    setDrawReferenceImages([]);
    setDrawError(null);
    setLightboxArtwork(null);
    setEditTarget(null);
    setIsAccountModalOpen(false);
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
          setDrawModel((prev) => (prev === 'gpt-image-2.6' ? data.defaultModel : prev));
        }
      }
    } catch {
      setApiConfig((prev) => ({
        ...prev,
        configured: false,
        message: '无法连接服务端配置接口，请稍后重试。',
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
    setArtworks([]);
    setDrawActiveId(null);

    void loadStoredArtworks(currentUser.id).then((storedArtworks) => {
      if (!active) return;
      setArtworks(storedArtworks);
    });

    return () => {
      active = false;
    };
  }, [currentUser, fetchApiConfig]);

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
    if (drawActiveId === id) {
      setDrawActiveId(null);
    }
  };

  const handleUseImageAsReferenceAndDraw = useCallback((src: string, name: string) => {
    setDrawReferenceImages((prev) => {
      const nextItem: DrawReferenceImage = {
        id: `gallery-ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        src,
        name,
      };
      if (prev.length >= MAX_DRAW_REFERENCES) {
        return [...prev.slice(1), nextItem];
      }
      return [...prev, nextItem];
    });
    setActiveTab('draw');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
        const shortTitle = trimmed.length > 16 ? `${trimmed.slice(0, 16)}…` : trimmed;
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
    setActiveTab('draw');
  };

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
        isBusy={isDrawing}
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
                <span>请配置生图接口环境变量</span>
              </div>
              <p className="text-sm leading-relaxed text-[#52525B]">
                为保障密钥安全，接口密钥仅由服务端读取。请在环境变量中配置{' '}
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
                ），保存后点击右侧刷新即可开始提示词画图。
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

        {/* TAB 1: PROMPT-TO-IMAGE DRAWING STUDIO */}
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
            history={artworks}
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
            onOpenGallery={() => setActiveTab('gallery')}
            onStyleSuffixChange={(suffix) => {
              drawStyleSuffixRef.current = suffix;
            }}
          />
        )}

        {/* TAB 2: ARTWORK GALLERY */}
        {activeTab === 'gallery' && (
          <GalleryView
            artworks={artworks}
            apiConfig={apiConfig}
            userId={currentUser.id}
            onGoToDraw={() => setActiveTab('draw')}
            onOpenLightbox={setLightboxArtwork}
            onEditArtwork={(art) =>
              setEditTarget({
                imageSrc: art.src,
                label: art.characterName,
                characterId: art.characterId,
              })
            }
            onEditCloudImage={(item) =>
              setEditTarget({
                imageSrc: item.src,
                label: item.key.split('/').pop() || 'R2 云端图片',
                characterId: PROMPT_DRAW_CATEGORY_ID,
              })
            }
            onUploadToEdit={() =>
              setEditTarget({
                label: '本地图片修改',
                characterId: PROMPT_DRAW_CATEGORY_ID,
              })
            }
            onUseAsReference={handleUseImageAsReferenceAndDraw}
            onDownload={handleDownloadArtwork}
            onDelete={handleDeleteArtwork}
          />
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
        defaultModel={apiConfig.defaultModel || drawModel}
        onClose={() => setEditTarget(null)}
        onSaveToGallery={(newArtworks) => {
          setArtworks((prev) => [...newArtworks, ...prev]);
          if (currentUserIdRef.current) {
            void saveStoredArtworks(currentUserIdRef.current, newArtworks);
          }
          if (newArtworks[0]) {
            setDrawActiveId(newArtworks[0].id);
          }
        }}
        onApiNotConfigured={(msg) =>
          setApiConfig((prev) => ({ ...prev, configured: false, message: msg }))
        }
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
