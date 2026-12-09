import type { ComicPanel } from '../types/studio';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('无法加载导出图像'));
    img.src = src;
  });
}

function wrapChineseText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let current = '';
  for (const char of text) {
    const testLine = current + char;
    if (ctx.measureText(testLine).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = char;
    } else {
      current = testLine;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function exportComicStripPng(
  chapterTitle: string,
  chapterSubtitle: string,
  panels: ComicPanel[],
  includeOverlays: boolean,
): Promise<void> {
  const readyPanels = panels.filter((p) => Boolean(p.imageSrc));
  if (readyPanels.length === 0) {
    throw new Error('还没有已生成的漫画分镜可供导出。');
  }

  const STRIP_WIDTH = 1080;
  const OUTER_PAD = 48;
  const CONTENT_WIDTH = STRIP_WIDTH - OUTER_PAD * 2;
  const PANEL_GAP = 56;
  const HEADER_HEIGHT = 210;
  const FOOTER_HEIGHT = 110;

  const loaded = await Promise.all(
    readyPanels.map(async (panel) => {
      const img = await loadImage(panel.imageSrc!);
      const drawHeight = Math.round((img.naturalHeight / img.naturalWidth) * CONTENT_WIDTH);
      return { panel, img, drawHeight };
    }),
  );

  // Measure narration & dialogue blocks above/below each panel
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('浏览器不支持 Canvas 导出。');

  const layoutItems = loaded.map(({ panel, img, drawHeight }) => {
    let narrationHeight = 0;
    let narrationLines: string[] = [];
    if (includeOverlays && panel.narration) {
      mCtx.font = '500 24px "Noto Sans SC", sans-serif';
      narrationLines = wrapChineseText(mCtx, panel.narration, CONTENT_WIDTH - 48);
      narrationHeight = narrationLines.length * 36 + 36;
    }

    let dialogueHeight = 0;
    const measuredDialogues: Array<{
      speaker: string;
      lines: string[];
      position: 'left' | 'right';
      boxHeight: number;
    }> = [];

    if (includeOverlays && panel.dialogues.length > 0) {
      mCtx.font = '500 24px "Noto Sans SC", sans-serif';
      for (const dlg of panel.dialogues) {
        const lines = wrapChineseText(mCtx, dlg.text, CONTENT_WIDTH - 140);
        const boxHeight = lines.length * 34 + 54;
        measuredDialogues.push({
          speaker: dlg.speaker,
          lines,
          position: dlg.position,
          boxHeight,
        });
        dialogueHeight += boxHeight + 16;
      }
      dialogueHeight += 12;
    }

    const totalHeight =
      (narrationHeight > 0 ? narrationHeight + 16 : 0) +
      drawHeight +
      (dialogueHeight > 0 ? dialogueHeight + 16 : 0);

    return {
      panel,
      img,
      drawHeight,
      narrationLines,
      narrationHeight,
      measuredDialogues,
      totalHeight,
    };
  });

  const totalCanvasHeight =
    HEADER_HEIGHT +
    layoutItems.reduce((acc, item) => acc + item.totalHeight + PANEL_GAP, 0) +
    FOOTER_HEIGHT;

  const canvas = document.createElement('canvas');
  canvas.width = STRIP_WIDTH;
  canvas.height = totalCanvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化导出画布。');

  // Background
  ctx.fillStyle = '#0E0E11';
  ctx.fillRect(0, 0, STRIP_WIDTH, totalCanvasHeight);

  // Header Title Page
  ctx.fillStyle = '#C83E2B';
  ctx.fillRect(OUTER_PAD, 56, 48, 4);

  ctx.fillStyle = '#F5F5F2';
  ctx.font = '700 46px "Noto Serif SC", Georgia, serif';
  ctx.fillText(chapterTitle, OUTER_PAD, 122);

  ctx.fillStyle = '#9E9EA8';
  ctx.font = '400 22px "Noto Sans SC", sans-serif';
  ctx.fillText(chapterSubtitle, OUTER_PAD, 166);

  // Draw each panel vertically
  let cursorY = HEADER_HEIGHT;
  for (const item of layoutItems) {
    // Narration bar above panel
    if (includeOverlays && item.narrationLines.length > 0) {
      ctx.fillStyle = '#18181D';
      ctx.fillRect(OUTER_PAD, cursorY, CONTENT_WIDTH, item.narrationHeight);
      ctx.strokeStyle = '#32323B';
      ctx.lineWidth = 2;
      ctx.strokeRect(OUTER_PAD, cursorY, CONTENT_WIDTH, item.narrationHeight);

      ctx.fillStyle = '#E8E8E4';
      ctx.font = '500 24px "Noto Sans SC", sans-serif';
      item.narrationLines.forEach((line, idx) => {
        ctx.fillText(line, OUTER_PAD + 24, cursorY + 42 + idx * 36);
      });
      cursorY += item.narrationHeight + 16;
    }

    // Panel artwork with crisp black/dark frame
    ctx.drawImage(item.img, OUTER_PAD, cursorY, CONTENT_WIDTH, item.drawHeight);
    ctx.strokeStyle = '#2B2B33';
    ctx.lineWidth = 3;
    ctx.strokeRect(OUTER_PAD, cursorY, CONTENT_WIDTH, item.drawHeight);

    // Subtle shot index label at top-left
    ctx.fillStyle = 'rgba(14, 14, 17, 0.72)';
    ctx.fillRect(OUTER_PAD + 14, cursorY + 14, 72, 30);
    ctx.fillStyle = '#E4E4E7';
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillText(`#${item.panel.index}`, OUTER_PAD + 28, cursorY + 35);

    cursorY += item.drawHeight + 16;

    // Speech dialogue strips cleanly positioned right beneath the panel
    if (includeOverlays && item.measuredDialogues.length > 0) {
      for (const dlg of item.measuredDialogues) {
        const bubbleWidth = CONTENT_WIDTH - 64;
        const bubbleX = dlg.position === 'right' ? OUTER_PAD + 64 : OUTER_PAD;

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(bubbleX, cursorY, bubbleWidth, dlg.boxHeight, 14);
        ctx.fill();

        ctx.strokeStyle = '#141416';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = '#C83E2B';
        ctx.font = '700 18px "Noto Sans SC", sans-serif';
        ctx.fillText(dlg.speaker, bubbleX + 24, cursorY + 30);

        ctx.fillStyle = '#141416';
        ctx.font = '500 24px "Noto Sans SC", sans-serif';
        dlg.lines.forEach((line, idx) => {
          ctx.fillText(line, bubbleX + 24, cursorY + 62 + idx * 34);
        });

        cursorY += dlg.boxHeight + 16;
      }
      cursorY += 12;
    }

    cursorY += PANEL_GAP;
  }

  // Footer
  ctx.fillStyle = '#71717A';
  ctx.font = '400 20px "Noto Sans SC", sans-serif';
  ctx.fillText(`墨影绘室 · ${chapterTitle} · 共 ${readyPanels.length} 镜`, OUTER_PAD, cursorY + 36);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${chapterTitle.replace(/\s+/g, '_')}_条漫.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
