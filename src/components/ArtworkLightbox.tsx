import {
  Check,
  Copy,
  Download,
  RotateCcw,
  Trash2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import type { GeneratedArtwork } from '../types/studio';

interface ArtworkLightboxProps {
  artwork: GeneratedArtwork | null;
  onClose: () => void;
  onDownload: (artwork: GeneratedArtwork) => void;
  onEdit: (artwork: GeneratedArtwork) => void;
  onDelete: (id: string) => void;
}

const MIN_SCALE = 0.5;
const MAX_SCALE = 5;
const ZOOM_STEP = 0.25;
const DOUBLE_CLICK_SCALE = 2.5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function getTouchDistance(t1: { clientX: number; clientY: number }, t2: { clientX: number; clientY: number }): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export function ArtworkLightbox({
  artwork,
  onClose,
  onDownload,
  onEdit,
  onDelete,
}: ArtworkLightboxProps) {
  const [copied, setCopied] = useState(false);
  const [scale, setScale] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isSmoothTransition, setIsSmoothTransition] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef<number>(1);
  const offsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pinchStartRef = useRef<{
    distance: number;
    startScale: number;
  } | null>(null);

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  const resetView = useCallback((smooth = true) => {
    setIsSmoothTransition(smooth);
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const applyZoomAtPoint = useCallback(
    (nextScaleRaw: number, clientX?: number, clientY?: number, smooth = false) => {
      const prevScale = scaleRef.current;
      const nextScale = Number(clamp(nextScaleRaw, MIN_SCALE, MAX_SCALE).toFixed(3));
      if (nextScale === prevScale) return;

      setIsSmoothTransition(smooth);

      if (nextScale <= 1) {
        setScale(nextScale);
        setOffset({ x: 0, y: 0 });
        return;
      }

      const stage = stageRef.current;
      if (stage && typeof clientX === 'number' && typeof clientY === 'number') {
        const rect = stage.getBoundingClientRect();
        const cx = clientX - (rect.left + rect.width / 2);
        const cy = clientY - (rect.top + rect.height / 2);
        const ratio = nextScale / prevScale;
        const prevOffset = offsetRef.current;
        setOffset({
          x: cx - (cx - prevOffset.x) * ratio,
          y: cy - (cy - prevOffset.y) * ratio,
        });
      }
      setScale(nextScale);
    },
    [],
  );

  // Reset zoom/pan whenever artwork changes
  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setIsDragging(false);
    setIsSmoothTransition(false);
    setCopied(false);
  }, [artwork?.id]);

  // Keyboard shortcuts: Esc to close, +/- to zoom, 0 to reset
  useEffect(() => {
    if (!artwork) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        applyZoomAtPoint(scaleRef.current + ZOOM_STEP, undefined, undefined, true);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        applyZoomAtPoint(scaleRef.current - ZOOM_STEP, undefined, undefined, true);
      } else if (event.key === '0') {
        event.preventDefault();
        resetView(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [applyZoomAtPoint, artwork, onClose, resetView]);

  // Non-passive wheel listener for smooth cursor-anchored zooming without scrolling background
  useEffect(() => {
    const stage = stageRef.current;
    if (!artwork || !stage) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const deltaFactor = event.ctrlKey ? 0.01 : 0.0018;
      const multiplier = Math.exp(-event.deltaY * deltaFactor);
      const nextScale = scaleRef.current * multiplier;
      applyZoomAtPoint(nextScale, event.clientX, event.clientY, false);
    };

    stage.addEventListener('wheel', handleWheel, { passive: false });
    return () => stage.removeEventListener('wheel', handleWheel);
  }, [applyZoomAtPoint, artwork]);

  if (!artwork) return null;

  const formattedTime = new Date(artwork.createdAt).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(artwork.prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    if (event.button !== 0) return;
    if (scaleRef.current <= 1) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsSmoothTransition(false);
    setIsDragging(true);
    dragStartRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offsetRef.current.x,
      originY: offsetRef.current.y,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setOffset({
      x: drag.originX + dx,
      y: drag.originY + dy,
    });
  };

  const handlePointerUpOrCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragStartRef.current = null;
    setIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (scaleRef.current > 1.05) {
      resetView(true);
    } else {
      applyZoomAtPoint(DOUBLE_CLICK_SCALE, event.clientX, event.clientY, true);
    }
  };

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2) {
      const dist = getTouchDistance(event.touches[0], event.touches[1]);
      pinchStartRef.current = { distance: dist, startScale: scaleRef.current };
      setIsSmoothTransition(false);
    } else if (event.touches.length === 1 && scaleRef.current > 1) {
      setIsSmoothTransition(false);
      setIsDragging(true);
      dragStartRef.current = {
        pointerId: -1,
        startX: event.touches[0].clientX,
        startY: event.touches[0].clientY,
        originX: offsetRef.current.x,
        originY: offsetRef.current.y,
      };
    }
  };

  const handleTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2 && pinchStartRef.current) {
      const dist = getTouchDistance(event.touches[0], event.touches[1]);
      if (pinchStartRef.current.distance > 0) {
        const nextScale =
          pinchStartRef.current.startScale * (dist / pinchStartRef.current.distance);
        const midX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
        const midY = (event.touches[0].clientY + event.touches[1].clientY) / 2;
        applyZoomAtPoint(nextScale, midX, midY, false);
      }
    } else if (event.touches.length === 1 && dragStartRef.current?.pointerId === -1) {
      const drag = dragStartRef.current;
      setOffset({
        x: drag.originX + (event.touches[0].clientX - drag.startX),
        y: drag.originY + (event.touches[0].clientY - drag.startY),
      });
    }
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length < 2) {
      pinchStartRef.current = null;
    }
    if (event.touches.length === 0) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  const zoomPercent = Math.round(scale * 100);
  const isZoomed = scale > 1.01;
  const stageCursorClass = isDragging
    ? 'cursor-grabbing'
    : isZoomed
      ? 'cursor-grab'
      : 'cursor-zoom-in';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${artwork.characterName} 图像预览`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0D]/90 p-4 sm:p-8"
      onClick={onClose}
    >
      <div
        className="relative grid max-h-[92vh] w-full max-w-6xl grid-cols-1 overflow-hidden rounded-2xl border border-white/10 bg-[#141416] text-[#F5F5F2] lg:grid-cols-[1fr_340px]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭大图预览"
          className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#141416]/85 text-white transition-colors hover:bg-white/15"
        >
          <X className="h-4 w-4" />
        </button>

        {/* High-res Interactive Zoomable Image Stage */}
        <div className="relative flex h-[58vh] select-none flex-col overflow-hidden bg-[#09090B] lg:h-[88vh]">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onDoubleClick={handleDoubleClick}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className={`flex h-full w-full touch-none items-center justify-center overflow-hidden p-6 pb-16 ${stageCursorClass}`}
          >
            <img
              src={artwork.src}
              alt={`${artwork.characterName} 图像预览`}
              referrerPolicy="no-referrer"
              draggable={false}
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
              }}
              className={`max-h-full max-w-full rounded-lg object-contain will-change-transform ${
                isSmoothTransition ? 'transition-transform duration-150 ease-out' : 'transition-none'
              }`}
            />
          </div>

          {/* Floating Zoom Control Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-white/15 bg-[#141416]/88 px-2 py-1.5 text-xs text-[#E4E4E7] backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => applyZoomAtPoint(scale - ZOOM_STEP, undefined, undefined, true)}
              disabled={scale <= MIN_SCALE + 0.001}
              aria-label="缩小图片"
              title="缩小 (-)"
              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ZoomOut className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => resetView(true)}
              title="点击还原 100% (快捷键 0)"
              className="min-w-[56px] rounded-lg px-2 py-1 font-mono text-xs font-medium tabular-nums text-white transition-colors hover:bg-white/12"
            >
              {zoomPercent}%
            </button>

            <button
              type="button"
              onClick={() => applyZoomAtPoint(scale + ZOOM_STEP, undefined, undefined, true)}
              disabled={scale >= MAX_SCALE - 0.001}
              aria-label="放大图片"
              title="放大 (+)"
              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            {(Math.abs(scale - 1) > 0.01 || offset.x !== 0 || offset.y !== 0) && (
              <>
                <span className="mx-1 h-4 w-px bg-white/15" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => resetView(true)}
                  aria-label="重置缩放与位置"
                  title="重置视图"
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs text-[#D4D4D8] transition-colors hover:bg-white/12 hover:text-white whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  还原
                </button>
              </>
            )}

            <span className="hidden pl-2 pr-1 text-[11px] text-[#A1A1AA] sm:inline whitespace-nowrap">
              {isZoomed ? '拖动平移 · 双击还原' : '滚轮缩放 · 双击放大'}
            </span>
          </div>
        </div>

        {/* Metadata & Actions */}
        <div className="flex flex-col justify-between gap-6 overflow-y-auto border-t border-white/10 p-6 lg:border-l lg:border-t-0">
          <div className="space-y-5 pr-8">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                {artwork.characterName}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[#A1A1AA]">
                <span>{artwork.model}</span>
                <span aria-hidden="true">·</span>
                <span>{artwork.size}</span>
                <span aria-hidden="true">·</span>
                <span>{artwork.quality}</span>
                <span aria-hidden="true">·</span>
                <span>{formattedTime}</span>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#A1A1AA]">本次生图提示词</span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1.5 text-xs text-[#E4E4E7] transition-colors hover:text-white"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? '已复制' : '复制'}
                </button>
              </div>
              <p className="text-sm leading-relaxed text-[#D4D4D8]">{artwork.prompt}</p>
            </div>

            {artwork.revisedPrompt && artwork.revisedPrompt !== artwork.prompt && (
              <div className="space-y-2 border-t border-white/10 pt-5">
                <span className="text-xs font-medium text-[#A1A1AA]">模型改写后的提示词</span>
                <p className="text-xs leading-relaxed text-[#A1A1AA]">{artwork.revisedPrompt}</p>
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-t border-white/10 pt-5">
            <button
              type="button"
              onClick={() => {
                onEdit(artwork);
                onClose();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/15 whitespace-nowrap"
            >
              <Wand2 className="h-4 w-4" />
              局部修改此图
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onDownload(artwork)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#C83E2B] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B23524] whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                下载图片
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(artwork.id);
                  onClose();
                }}
                aria-label="删除这张作品"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-[#A1A1AA] transition-colors hover:border-red-400/50 hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
