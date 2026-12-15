import 'dotenv/config';
import { GoogleGenAI, Type } from '@google/genai';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  authenticateCredentials,
  checkLoginRateLimit,
  clearLoginFailures,
  clearSessionCookie,
  createFriendUser,
  createInitialAdmin,
  createSessionToken,
  deleteUserById,
  getAuthenticatedUser,
  listAllUsers,
  needsInitialSetup,
  recordLoginFailure,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  updateUserPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  buildUserR2Prefix,
  getImageFromR2ForUser,
  getR2Config,
  listR2ImagesForUser,
  uploadImageToR2ForUser,
} from './server/r2Storage.ts';
import {
  getPromptOptimizerStatus,
  optimizeImagePrompt,
  PromptOptimizerError,
} from './server/promptOptimizer.ts';
import {
  deleteDrawingSession,
  deleteDrawingSessionOutput,
  getDrawingSessionDetail,
  listDrawingSessions,
  renameDrawingSession,
  saveDrawingSession,
  SessionStorageError,
  type SessionOutputRecord,
  type SessionReferenceRecord,
} from './server/drawingSessions.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MAX_UPLOAD_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_SIZES = new Set([
  'auto',
  '1024x1536',
  '1536x1024',
  '1024x1024',
  '832x1248',
  '1024x1365',
  '1080x1920',
  '1920x1080',
]);
const ALLOWED_QUALITIES = new Set(['auto', 'low', 'medium', 'high', 'standard', 'hd']);
const MODEL_PATTERN = /^[a-zA-Z0-9._:/-]{1,64}$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/=\r\n]+$/;
const DATA_URL_IMAGE_PATTERN = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i;

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (
      lower === '::' ||
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:169.254.') ||
      lower.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
  }

  return false;
}

function validateExternalHttpUrl(rawUrl: string): { url: string | null; host: string | null; error?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { url: null, host: null, error: '接口地址必须使用 http 或 https 协议。' };
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return { url: null, host: null, error: '接口地址不能指向本地或内网保留地址。' };
    }
    return { url: parsed.toString(), host: parsed.host };
  } catch {
    return { url: null, host: null, error: '接口地址格式无效，请填写完整的 URL。' };
  }
}

function deriveEditUrl(generationUrl: string): string {
  const parsed = new URL(generationUrl);
  if (/\/images\/generations\/?$/i.test(parsed.pathname)) {
    parsed.pathname = parsed.pathname.replace(/\/images\/generations\/?$/i, '/images/edits');
  } else {
    parsed.pathname = '/v1/images/edits';
  }
  return parsed.toString();
}

function getValidatedApiConfig(): {
  url: string | null;
  editUrl: string | null;
  key: string | null;
  defaultModel: string;
  endpointHost: string | null;
  error?: string;
} {
  const rawUrl = (process.env.IMAGE_API_URL || '').trim();
  const rawEditUrl = (process.env.IMAGE_EDIT_API_URL || '').trim();
  const rawKey = (process.env.IMAGE_API_KEY || '').trim();
  const rawModel = (process.env.IMAGE_API_MODEL || 'gpt-image-2.6').trim();
  const defaultModel = MODEL_PATTERN.test(rawModel) ? rawModel : 'gpt-image-2.6';

  if (!rawUrl || !rawKey || rawUrl === 'YOUR_IMAGE_API_URL' || rawKey === 'YOUR_IMAGE_API_KEY') {
    return {
      url: null,
      editUrl: null,
      key: null,
      defaultModel,
      endpointHost: null,
      error: '尚未在 Secrets 面板中配置 IMAGE_API_URL 和 IMAGE_API_KEY。',
    };
  }

  const genCheck = validateExternalHttpUrl(rawUrl);
  if (!genCheck.url) {
    return {
      url: null,
      editUrl: null,
      key: null,
      defaultModel,
      endpointHost: null,
      error: `IMAGE_API_URL：${genCheck.error}`,
    };
  }

  let validatedEditUrl: string | null = null;
  if (rawEditUrl && rawEditUrl !== 'YOUR_IMAGE_EDIT_API_URL') {
    const editCheck = validateExternalHttpUrl(rawEditUrl);
    validatedEditUrl = editCheck.url;
  } else {
    const derived = deriveEditUrl(genCheck.url);
    const editCheck = validateExternalHttpUrl(derived);
    validatedEditUrl = editCheck.url;
  }

  return {
    url: genCheck.url,
    editUrl: validatedEditUrl,
    key: rawKey,
    defaultModel,
    endpointHost: genCheck.host,
  };
}

function isSafeHttpUrl(candidate: string): boolean {
  return Boolean(validateExternalHttpUrl(candidate).url);
}

function detectImageMagicMime(buffer: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

interface UpstreamImageItem {
  b64_json?: string;
  url?: string;
  revised_prompt?: string;
}

interface UpstreamResponse {
  created?: number;
  data?: UpstreamImageItem[];
  error?: { message?: string } | string;
}

async function parseUpstreamJson(upstreamRes: globalThis.Response): Promise<{
  parsedData: UpstreamResponse | null;
  rawText: string;
}> {
  const contentType = upstreamRes.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      const parsedData = (await upstreamRes.json()) as UpstreamResponse;
      return { parsedData, rawText: '' };
    } catch {
      return { parsedData: null, rawText: '' };
    }
  }
  const rawText = await upstreamRes.text();
  try {
    return { parsedData: JSON.parse(rawText) as UpstreamResponse, rawText };
  } catch {
    return { parsedData: null, rawText };
  }
}

async function extractImagesFromUpstream(
  parsedData: UpstreamResponse | null,
): Promise<Array<{ src: string; revisedPrompt?: string }>> {
  const items = Array.isArray(parsedData?.data) ? parsedData.data : [];
  const images: Array<{ src: string; revisedPrompt?: string }> = [];

  for (const item of items) {
    if (typeof item.b64_json === 'string' && item.b64_json.trim()) {
      const cleanB64 = item.b64_json.replace(/\s+/g, '');
      if (BASE64_PATTERN.test(cleanB64)) {
        const mime = cleanB64.startsWith('/9j/')
          ? 'image/jpeg'
          : cleanB64.startsWith('UklGR')
            ? 'image/webp'
            : 'image/png';
        images.push({
          src: `data:${mime};base64,${cleanB64}`,
          revisedPrompt: typeof item.revised_prompt === 'string' ? item.revised_prompt : undefined,
        });
      }
    } else if (typeof item.url === 'string' && isSafeHttpUrl(item.url.trim())) {
      const safeUrl = item.url.trim();
      // Try converting remote URL to DataURL on the server for seamless IndexedDB storage & Canvas export
      try {
        const imgRes = await fetch(safeUrl, { signal: AbortSignal.timeout(30_000) });
        if (imgRes.ok) {
          const arrBuf = await imgRes.arrayBuffer();
          const buf = Buffer.from(arrBuf);
          const magicMime = detectImageMagicMime(buf);
          if (magicMime && buf.length <= MAX_UPLOAD_IMAGE_BYTES * 2) {
            images.push({
              src: `data:${magicMime};base64,${buf.toString('base64')}`,
              revisedPrompt:
                typeof item.revised_prompt === 'string' ? item.revised_prompt : undefined,
            });
            continue;
          }
        }
      } catch {
        // Fallback to validated URL if upstream image fetch fails
      }
      images.push({
        src: safeUrl,
        revisedPrompt: typeof item.revised_prompt === 'string' ? item.revised_prompt : undefined,
      });
    }
  }

  return images;
}

interface PersistedImageItem {
  src: string;
  revisedPrompt?: string;
  r2Key?: string;
  r2DateGroup?: string;
  r2PublicUrl?: string;
  r2Error?: string;
}

async function persistImagesToR2IfConfigured(
  images: Array<{ src: string; revisedPrompt?: string }>,
  kind: 'gen' | 'edit',
  userId: string,
): Promise<PersistedImageItem[]> {
  const r2Config = getR2Config();
  if (!r2Config.configured) {
    return images;
  }

  const results: PersistedImageItem[] = [];
  for (const item of images) {
    try {
      let buffer: Buffer | null = null;
      let mime: 'image/png' | 'image/jpeg' | 'image/webp' | null = null;

      const dataMatch = DATA_URL_IMAGE_PATTERN.exec(item.src);
      if (dataMatch) {
        const cleanB64 = dataMatch[2].replace(/\s+/g, '');
        const decoded = Buffer.from(cleanB64, 'base64');
        mime = detectImageMagicMime(decoded);
        if (mime) {
          buffer = decoded;
        }
      } else if (isSafeHttpUrl(item.src)) {
        const fetched = await fetch(item.src, { signal: AbortSignal.timeout(30_000) });
        if (fetched.ok) {
          const decoded = Buffer.from(await fetched.arrayBuffer());
          mime = detectImageMagicMime(decoded);
          if (mime && decoded.length <= MAX_UPLOAD_IMAGE_BYTES * 2) {
            buffer = decoded;
          }
        }
      }

      if (!buffer || !mime) {
        results.push({ ...item, r2Error: '无法解析图像字节流，已回退本地展示。' });
        continue;
      }

      const uploaded = await uploadImageToR2ForUser(buffer, mime, kind, userId);
      results.push({
        src: uploaded.proxyUrl,
        revisedPrompt: item.revisedPrompt,
        r2Key: uploaded.key,
        r2DateGroup: uploaded.dateGroup,
        r2PublicUrl: uploaded.publicUrl || undefined,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'R2 上传失败';
      console.error('[R2 Upload Error]:', msg);
      results.push({
        ...item,
        r2Error: 'R2 云端上传失败，已保留当前图片。',
      });
    }
  }

  return results;
}

const SAFE_STYLE_ID_PATTERN = /^[a-z0-9_-]{1,32}$/;

function isSafeStoredImageSrc(src: string): boolean {
  if (!src) return false;
  if (src.startsWith('/api/r2/image?key=')) return src.length <= 600;
  if (DATA_URL_IMAGE_PATTERN.test(src)) return src.length <= 15 * 1024 * 1024;
  return isSafeHttpUrl(src);
}

async function sanitizeAndPersistSessionReferences(
  rawRefs: unknown,
  userId: string,
): Promise<SessionReferenceRecord[]> {
  if (!Array.isArray(rawRefs)) return [];
  const r2Configured = getR2Config().configured;
  const results: SessionReferenceRecord[] = [];

  for (let idx = 0; idx < Math.min(rawRefs.length, 4); idx += 1) {
    const entry = rawRefs[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const rawSrc = typeof obj.src === 'string' ? obj.src.trim() : '';
    if (!rawSrc) continue;

    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 80)
        : `ref-${Date.now()}-${idx}`;
    const name =
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 120)
        : `参考图 ${idx + 1}`;
    const existingR2Key =
      typeof obj.r2Key === 'string' && obj.r2Key.trim() ? obj.r2Key.trim().slice(0, 256) : undefined;

    if (rawSrc.startsWith('/api/r2/image?key=') && rawSrc.length <= 600) {
      results.push({ id, name, src: rawSrc, r2Key: existingR2Key });
      continue;
    }

    const dataMatch = DATA_URL_IMAGE_PATTERN.exec(rawSrc);
    if (dataMatch) {
      const cleanB64 = dataMatch[2].replace(/\s+/g, '');
      const buffer = Buffer.from(cleanB64, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_IMAGE_BYTES) continue;
      const mime = detectImageMagicMime(buffer);
      if (!mime) continue;

      if (r2Configured) {
        try {
          const uploaded = await uploadImageToR2ForUser(buffer, mime, 'ref', userId);
          results.push({
            id,
            name,
            src: uploaded.proxyUrl,
            r2Key: uploaded.key,
          });
          continue;
        } catch (err: unknown) {
          console.error(
            '[R2 Session Ref Upload Error]:',
            err instanceof Error ? err.message : String(err),
          );
        }
      }

      results.push({ id, name, src: rawSrc });
      continue;
    }

    if (isSafeHttpUrl(rawSrc)) {
      results.push({ id, name, src: rawSrc, r2Key: existingR2Key });
    }
  }

  return results;
}

function sanitizeSessionOutputs(rawOutputs: unknown): SessionOutputRecord[] {
  if (!Array.isArray(rawOutputs)) return [];
  const results: SessionOutputRecord[] = [];

  for (let idx = 0; idx < Math.min(rawOutputs.length, 8); idx += 1) {
    const entry = rawOutputs[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 100) : '';
    const src = typeof obj.src === 'string' ? obj.src.trim() : '';
    if (!id || !isSafeStoredImageSrc(src)) continue;

    const rawSize = typeof obj.size === 'string' ? obj.size.trim() : 'auto';
    const rawQuality = typeof obj.quality === 'string' ? obj.quality.trim() : 'auto';
    const rawModel = typeof obj.model === 'string' ? obj.model.trim() : '';

    results.push({
      id,
      src,
      prompt: typeof obj.prompt === 'string' ? obj.prompt.trim().slice(0, 4000) : '',
      revisedPrompt:
        typeof obj.revisedPrompt === 'string' && obj.revisedPrompt.trim()
          ? obj.revisedPrompt.trim().slice(0, 4000)
          : undefined,
      characterId:
        typeof obj.characterId === 'string' && obj.characterId.trim()
          ? obj.characterId.trim().slice(0, 64)
          : 'prompt-draw',
      characterName:
        typeof obj.characterName === 'string' ? obj.characterName.trim().slice(0, 120) : '',
      model: MODEL_PATTERN.test(rawModel) ? rawModel : 'gpt-image-2.6',
      size: ALLOWED_SIZES.has(rawSize) ? rawSize : 'auto',
      quality: ALLOWED_QUALITIES.has(rawQuality) ? rawQuality : 'auto',
      createdAt:
        typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
          ? Math.trunc(obj.createdAt)
          : Date.now(),
      r2Key:
        typeof obj.r2Key === 'string' && obj.r2Key.trim()
          ? obj.r2Key.trim().slice(0, 256)
          : undefined,
      r2DateGroup:
        typeof obj.r2DateGroup === 'string' && obj.r2DateGroup.trim()
          ? obj.r2DateGroup.trim().slice(0, 32)
          : undefined,
      r2PublicUrl:
        typeof obj.r2PublicUrl === 'string' && isSafeHttpUrl(obj.r2PublicUrl.trim())
          ? obj.r2PublicUrl.trim()
          : undefined,
    });
  }

  return results;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Higher JSON body limit strictly for image edit DataURL payloads (main + up to 4 reference images)
  app.post(
    '/api/images/edit',
    requireAuth,
    express.json({ limit: '48mb' }),
    async (req: AuthenticatedRequest, res: Response) => {
      const config = getValidatedApiConfig();
      if (!config.editUrl || !config.key) {
        res.status(503).json({
          error: config.error || '服务端尚未配置图片修改 API 密钥与地址。',
          code: 'API_NOT_CONFIGURED',
        });
        return;
      }

      const body = req.body as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: '请求体必须为 JSON 对象。' });
        return;
      }

      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt) {
        res.status(400).json({ error: '修改指令不能为空。' });
        return;
      }
      if (prompt.length > 4000) {
        res.status(400).json({ error: '修改指令长度不能超过 4000 个字符。' });
        return;
      }

      const requestedModel =
        typeof body.model === 'string' && body.model.trim()
          ? body.model.trim()
          : config.defaultModel;
      if (!MODEL_PATTERN.test(requestedModel)) {
        res.status(400).json({ error: '模型名称格式无效。' });
        return;
      }

      const rawCount = typeof body.n === 'number' ? Math.trunc(body.n) : 1;
      const n = Math.min(Math.max(rawCount, 1), 4);

      const size = typeof body.size === 'string' && body.size.trim() ? body.size.trim() : 'auto';
      if (!ALLOWED_SIZES.has(size)) {
        res.status(400).json({ error: '不支持的画布尺寸参数。' });
        return;
      }

      const quality =
        typeof body.quality === 'string' && body.quality.trim() ? body.quality.trim() : 'auto';
      if (!ALLOWED_QUALITIES.has(quality)) {
        res.status(400).json({ error: '不支持的画质参数。' });
        return;
      }

      const uploadKind: 'gen' | 'edit' = body.kind === 'gen' ? 'gen' : 'edit';

      const decodeValidatedImage = (
        rawDataUrl: unknown,
        label: string,
      ): { buffer: Buffer; mime: string; ext: string } | { error: string } => {
        const dataUrl = typeof rawDataUrl === 'string' ? rawDataUrl.trim() : '';
        const match = DATA_URL_IMAGE_PATTERN.exec(dataUrl);
        if (!match) {
          return { error: `${label}格式无效，请上传 PNG、JPEG 或 WebP 图片。` };
        }
        const cleanBase64 = match[2].replace(/\s+/g, '');
        const buffer = Buffer.from(cleanBase64, 'base64');
        if (buffer.length === 0 || buffer.length > MAX_UPLOAD_IMAGE_BYTES) {
          return { error: `${label}大小不能超过 10 MB。` };
        }
        const mime = detectImageMagicMime(buffer);
        if (!mime) {
          return { error: `无法识别${label}文件内容，请上传标准 PNG、JPG 或 WebP 图片。` };
        }
        const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
        return { buffer, mime, ext };
      };

      const mainImage = decodeValidatedImage(body.imageDataUrl, '待修改主图');
      if ('error' in mainImage) {
        res.status(400).json({ error: mainImage.error });
        return;
      }

      const referenceImages: Array<{ buffer: Buffer; mime: string; ext: string }> = [];
      if (Array.isArray(body.referenceImageDataUrls)) {
        if (body.referenceImageDataUrls.length > 4) {
          res.status(400).json({ error: '单次最多附加 4 张参考图片。' });
          return;
        }
        for (let idx = 0; idx < body.referenceImageDataUrls.length; idx += 1) {
          const decoded = decodeValidatedImage(
            body.referenceImageDataUrls[idx],
            `参考图片 ${idx + 1}`,
          );
          if ('error' in decoded) {
            res.status(400).json({ error: decoded.error });
            return;
          }
          referenceImages.push(decoded);
        }
      }

      const formData = new FormData();
      formData.append('prompt', prompt);
      formData.append('model', requestedModel);
      formData.append('n', String(n));
      if (size !== 'auto') {
        formData.append('size', size);
      }
      if (quality !== 'auto') {
        formData.append('quality', quality);
      }
      formData.append(
        'image',
        new Blob([new Uint8Array(mainImage.buffer)], { type: mainImage.mime }),
        `image_1.${mainImage.ext}`,
      );
      referenceImages.forEach((refImg, idx) => {
        formData.append(
          'image',
          new Blob([new Uint8Array(refImg.buffer)], { type: refImg.mime }),
          `image_${idx + 2}.${refImg.ext}`,
        );
      });

      try {
        const upstreamRes = await fetch(config.editUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.key}`,
          },
          body: formData,
          signal: AbortSignal.timeout(120_000),
        });

        const { parsedData, rawText } = await parseUpstreamJson(upstreamRes);

        if (!upstreamRes.ok) {
          const upstreamMsg =
            typeof parsedData?.error === 'string'
              ? parsedData.error
              : parsedData?.error?.message ||
                (rawText ? rawText.slice(0, 240) : `上游服务返回状态码 ${upstreamRes.status}`);

          res
            .status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502)
            .json({
              error: `改图接口请求失败：${upstreamMsg}`,
            });
          return;
        }

        const extracted = await extractImagesFromUpstream(parsedData);
        if (extracted.length === 0) {
          res.status(502).json({ error: '改图接口未返回有效的图像数据。' });
          return;
        }

        const images = await persistImagesToR2IfConfigured(extracted, uploadKind, req.user!.id);

        res.json({
          model: requestedModel,
          size,
          quality,
          createdAt: Date.now(),
          images,
        });
      } catch (err: unknown) {
        const isTimeout =
          err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
        res.status(isTimeout ? 504 : 502).json({
          error: isTimeout
            ? '改图请求超时（超过 120 秒），请稍后重试。'
            : '无法连接到改图 API 服务器，请检查 Secrets 中的接口地址与网络连通性。',
        });
      }
    },
  );

  // Higher JSON body limit for saving drawing sessions that may contain newly uploaded reference images
  const handleUpsertSession = async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: '请求体必须为 JSON 对象。' });
      return;
    }

    const paramId = typeof req.params.sessionId === 'string' ? req.params.sessionId.trim() : '';
    const bodyId = typeof body.id === 'string' ? body.id.trim() : '';
    const sessionId = paramId || bodyId || undefined;

    const prompt = typeof body.prompt === 'string' ? body.prompt.slice(0, 4000) : '';
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 60) : undefined;
    const rawStyleId = typeof body.styleId === 'string' ? body.styleId.trim() : 'none';
    const styleId = SAFE_STYLE_ID_PATTERN.test(rawStyleId) ? rawStyleId : 'none';

    const rawSize = typeof body.size === 'string' ? body.size.trim() : 'auto';
    const size = ALLOWED_SIZES.has(rawSize) ? rawSize : 'auto';

    const rawQuality = typeof body.quality === 'string' ? body.quality.trim() : 'auto';
    const quality = ALLOWED_QUALITIES.has(rawQuality) ? rawQuality : 'auto';

    const rawModel = typeof body.model === 'string' ? body.model.trim() : 'gpt-image-2.6';
    const model = MODEL_PATTERN.test(rawModel) ? rawModel : 'gpt-image-2.6';

    const rawGenCount =
      typeof body.generateCount === 'number' && Number.isFinite(body.generateCount)
        ? Math.trunc(body.generateCount)
        : 1;
    const generateCount = Math.min(Math.max(rawGenCount, 1), 4);

    try {
      const referenceImages = await sanitizeAndPersistSessionReferences(
        body.referenceImages,
        req.user!.id,
      );
      const newOutputs = sanitizeSessionOutputs(body.newOutputs);

      const saved = await saveDrawingSession(req.user!.id, {
        id: sessionId,
        title,
        prompt,
        styleId,
        size,
        quality,
        model,
        generateCount,
        referenceImages,
        newOutputs,
      });

      res.json({ session: saved });
    } catch (err: unknown) {
      if (err instanceof SessionStorageError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(503).json({ error: '保存画图会话失败，请稍后重试。' });
    }
  };

  app.post('/api/sessions', requireAuth, express.json({ limit: '48mb' }), handleUpsertSession);
  app.put(
    '/api/sessions/:sessionId',
    requireAuth,
    express.json({ limit: '48mb' }),
    handleUpsertSession,
  );

  app.use(express.json({ limit: '1mb' }));

  // ============================================
  // Authentication & Multi-User Account Routes
  // ============================================
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const setupRequired = needsInitialSetup();
    const user = setupRequired ? null : getAuthenticatedUser(req);
    res.json({
      needsSetup: setupRequired,
      user,
    });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    if (!needsInitialSetup()) {
      res.status(403).json({ error: '管理员账号已完成初始化，请直接登录。' });
      return;
    }
    const body = req.body as Record<string, unknown> | null;
    const username = typeof body?.username === 'string' ? body.username : '';
    const displayName = typeof body?.displayName === 'string' ? body.displayName : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    const result = createInitialAdmin(username, displayName, password);
    if (result.error || !result.user) {
      res.status(400).json({ error: result.error || '初始化管理员失败。' });
      return;
    }

    const token = createSessionToken(result.user);
    setSessionCookie(req, res, token);
    res.status(201).json({ user: result.user, token });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    if (needsInitialSetup()) {
      res.status(400).json({ error: '系统尚未初始化，请先创建管理员账号。' });
      return;
    }
    const body = req.body as Record<string, unknown> | null;
    const username = typeof body?.username === 'string' ? body.username : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const clientIp = req.ip || 'unknown';

    const rate = checkLoginRateLimit(clientIp, username);
    if (!rate.allowed) {
      res.status(429).json({
        error: `尝试次数过多，请 ${Math.ceil((rate.retrySec || 60) / 60)} 分钟后再试。`,
      });
      return;
    }

    const user = authenticateCredentials(username, password);
    if (!user) {
      recordLoginFailure(clientIp, username);
      res.status(401).json({ error: '账号或密码不正确。' });
      return;
    }

    clearLoginFailures(clientIp, username);
    const token = createSessionToken(user);
    setSessionCookie(req, res, token);
    res.json({ user, token });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/password', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | null;
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    const verified = authenticateCredentials(req.user!.username, currentPassword);
    if (!verified) {
      res.status(400).json({ error: '当前密码不正确。' });
      return;
    }

    const updated = updateUserPassword(req.user!.id, newPassword);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error || '密码修改失败。' });
      return;
    }

    const refreshedToken = createSessionToken(req.user!);
    setSessionCookie(req, res, refreshedToken);
    res.json({ ok: true, token: refreshedToken });
  });

  // Admin-only Friend Account Management
  app.get('/api/admin/users', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ users: listAllUsers() });
  });

  app.post('/api/admin/users', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | null;
    const username = typeof body?.username === 'string' ? body.username : '';
    const displayName = typeof body?.displayName === 'string' ? body.displayName : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const role = body?.role === 'admin' ? 'admin' : 'member';

    const result = createFriendUser(username, displayName, password, role);
    if (result.error || !result.user) {
      res.status(400).json({ error: result.error || '创建账号失败。' });
      return;
    }
    res.status(201).json({ user: result.user });
  });

  app.post(
    '/api/admin/users/:userId/password',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const userId = String(req.params.userId || '').trim().toLowerCase();
      const body = req.body as Record<string, unknown> | null;
      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

      const result = updateUserPassword(userId, newPassword);
      if (!result.ok) {
        res.status(400).json({ error: result.error || '重置密码失败。' });
        return;
      }
      res.json({ ok: true });
    },
  );

  app.delete('/api/admin/users/:userId', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const userId = String(req.params.userId || '').trim().toLowerCase();
    const result = deleteUserById(userId, req.user!.id);
    if (!result.ok) {
      res.status(400).json({ error: result.error || '删除账号失败。' });
      return;
    }
    res.json({ ok: true });
  });

  // ============================================
  // Protected Studio & User-Isolated R2 Routes
  // ============================================
  app.get('/api/config', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const config = getValidatedApiConfig();
    const r2 = getR2Config();
    const optimizer = getPromptOptimizerStatus();
    const userR2Prefix = buildUserR2Prefix(r2.prefix, req.user!.id);
    res.json({
      configured: Boolean(config.url && config.key),
      editConfigured: Boolean(config.editUrl && config.key),
      defaultModel: config.defaultModel,
      endpointHost: config.endpointHost,
      message: config.error || null,
      r2Configured: r2.configured,
      r2Bucket: r2.bucket,
      r2Prefix: userR2Prefix,
      optimizerConfigured: optimizer.configured,
      optimizerProvider: optimizer.provider,
      optimizerModel: optimizer.model,
    });
  });

  app.post('/api/prompts/optimize', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: '请求体必须为 JSON 对象。' });
      return;
    }

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: '请先输入需要优化的画面提示词。' });
      return;
    }
    if (prompt.length > 2000) {
      res.status(400).json({ error: '待优化提示词长度不能超过 2000 个字符。' });
      return;
    }

    const mode = body.mode === 'edit' ? 'edit' : 'generate';
    const styleLabel =
      typeof body.styleLabel === 'string' ? body.styleLabel.trim().slice(0, 40) : undefined;
    const styleSuffix =
      typeof body.styleSuffix === 'string' ? body.styleSuffix.trim().slice(0, 300) : undefined;
    const aspectRatio =
      typeof body.aspectRatio === 'string' ? body.aspectRatio.trim().slice(0, 32) : undefined;
    const rawRefCount =
      typeof body.referenceCount === 'number' && Number.isFinite(body.referenceCount)
        ? Math.trunc(body.referenceCount)
        : 0;
    const referenceCount = Math.min(Math.max(rawRefCount, 0), 4);

    try {
      const result = await optimizeImagePrompt({
        prompt,
        mode,
        styleLabel,
        styleSuffix,
        aspectRatio,
        referenceCount,
      });
      res.json(result);
    } catch (err: unknown) {
      if (err instanceof PromptOptimizerError) {
        res.status(err.status).json({
          error: err.message,
          ...(err.code ? { code: err.code } : {}),
        });
        return;
      }
      res.status(502).json({ error: '提示词优化服务暂时不可用，请稍后重试。' });
    }
  });

  // ============================================
  // Drawing Session History Routes (PostgreSQL-backed, per-user isolated)
  // ============================================
  app.get('/api/sessions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessions = await listDrawingSessions(req.user!.id, 80);
      res.json({ sessions });
    } catch (err: unknown) {
      if (err instanceof SessionStorageError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(503).json({ error: '无法读取画图会话列表，请稍后重试。' });
    }
  });

  app.get(
    '/api/sessions/:sessionId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const sessionId = String(req.params.sessionId || '').trim();
      try {
        const session = await getDrawingSessionDetail(req.user!.id, sessionId);
        if (!session) {
          res.status(404).json({ error: '未找到对应的画图会话。' });
          return;
        }
        res.json({ session });
      } catch (err: unknown) {
        if (err instanceof SessionStorageError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        res.status(503).json({ error: '加载会话详情失败，请稍后重试。' });
      }
    },
  );

  app.patch(
    '/api/sessions/:sessionId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const sessionId = String(req.params.sessionId || '').trim();
      const body = req.body as Record<string, unknown> | null;
      const title = typeof body?.title === 'string' ? body.title.trim() : '';
      if (!title) {
        res.status(400).json({ error: '会话标题不能为空。' });
        return;
      }

      try {
        const updated = await renameDrawingSession(req.user!.id, sessionId, title);
        if (!updated) {
          res.status(404).json({ error: '未找到对应的画图会话。' });
          return;
        }
        res.json({ session: updated });
      } catch (err: unknown) {
        if (err instanceof SessionStorageError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        res.status(503).json({ error: '重命名会话失败，请稍后重试。' });
      }
    },
  );

  app.delete(
    '/api/sessions/:sessionId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const sessionId = String(req.params.sessionId || '').trim();
      try {
        const deleted = await deleteDrawingSession(req.user!.id, sessionId);
        if (!deleted) {
          res.status(404).json({ error: '未找到对应的画图会话。' });
          return;
        }
        res.json({ ok: true });
      } catch (err: unknown) {
        if (err instanceof SessionStorageError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        res.status(503).json({ error: '删除会话失败，请稍后重试。' });
      }
    },
  );

  app.delete(
    '/api/sessions/:sessionId/outputs/:outputId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const sessionId = String(req.params.sessionId || '').trim();
      const outputId = String(req.params.outputId || '').trim();
      try {
        await deleteDrawingSessionOutput(req.user!.id, sessionId, outputId);
        res.json({ ok: true });
      } catch (err: unknown) {
        if (err instanceof SessionStorageError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        res.status(503).json({ error: '移除会话作品失败，请稍后重试。' });
      }
    },
  );

  app.get('/api/r2/image', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const key = typeof req.query.key === 'string' ? req.query.key.trim() : '';
    if (!key) {
      res.status(400).json({ error: '缺少图片路径参数。' });
      return;
    }

    try {
      const obj = await getImageFromR2ForUser(key, req.user!.id);
      if (!obj) {
        res.status(404).json({ error: '未找到对应的云端图片或无权访问该路径。' });
        return;
      }
      res.setHeader('Content-Type', obj.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
      res.send(obj.buffer);
    } catch {
      res.status(404).json({ error: '读取 R2 图片失败。' });
    }
  });

  app.get('/api/r2/list', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const r2 = getR2Config();
    const userR2Prefix = buildUserR2Prefix(r2.prefix, req.user!.id);
    if (!r2.configured) {
      res.json({
        configured: false,
        bucket: null,
        prefix: userR2Prefix,
        items: [],
      });
      return;
    }

    try {
      const items = await listR2ImagesForUser(req.user!.id, 180);
      res.json({
        configured: true,
        bucket: r2.bucket,
        prefix: userR2Prefix,
        items,
      });
    } catch {
      res.status(502).json({
        error: '无法读取 R2 存储桶文件列表，请检查 Secrets 中的 R2 凭据与权限。',
      });
    }
  });

  app.post('/api/chapters/storyboard', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: '请求体必须为 JSON 对象。' });
      return;
    }

    const rawContent = typeof body.content === 'string' ? body.content.trim() : '';
    if (rawContent.length < 20) {
      res.status(400).json({ error: '章节内容过短，请至少提供 20 字的小说正文。' });
      return;
    }
    if (rawContent.length > 40_000) {
      res.status(400).json({ error: '单次上传章节正文不能超过 40,000 字。' });
      return;
    }

    const rawTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const requestedCount = typeof body.panelCount === 'number' ? Math.trunc(body.panelCount) : 8;
    const panelCount = Math.min(Math.max(requestedCount, 4), 16);

    const rawChars = Array.isArray(body.characters) ? body.characters : [];
    const characterSpecs = rawChars
      .filter(
        (c): c is { name: string; appearance: string } =>
          Boolean(c) &&
          typeof c === 'object' &&
          typeof (c as { name?: unknown }).name === 'string' &&
          typeof (c as { appearance?: unknown }).appearance === 'string',
      )
      .slice(0, 12)
      .map((c) => ({
        name: c.name.trim().slice(0, 40),
        appearance: c.appearance.trim().slice(0, 240),
      }));

    interface StoryboardPanelPayload {
      title: string;
      shotType: string;
      characters: string[];
      narration: string;
      dialogues: Array<{ speaker: string; text: string; position: 'left' | 'right' }>;
      promptZh: string;
      promptEn: string;
    }

    const buildFallbackPanels = (): {
      chapterTitle: string;
      panels: StoryboardPanelPayload[];
    } => {
      const lines = rawContent
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

      let chapterTitle = rawTitle || '新上传章节';
      const contentLines = [...lines];
      if (contentLines[0]?.startsWith('#')) {
        const heading = contentLines[0].replace(/^#+\s*/, '').trim();
        if (heading && !rawTitle) chapterTitle = heading;
        contentLines.shift();
      }

      const effectiveCount = Math.min(panelCount, Math.max(1, contentLines.length));
      const chunkSize = Math.ceil(contentLines.length / effectiveCount);
      const shotCycle = [
        '中景 · 开篇入戏',
        '近景 · 情绪细节',
        '双人中景 · 对话交锋',
        '特写 · 关键线索',
        '全景 · 氛围推进',
        '仰角中景 · 冲突升级',
      ];

      const panels: StoryboardPanelPayload[] = [];
      for (let i = 0; i < effectiveCount; i += 1) {
        const chunk = contentLines.slice(i * chunkSize, (i + 1) * chunkSize);
        if (chunk.length === 0) continue;
        const joined = chunk.join(' ');
        const matchedChars = characterSpecs
          .filter((c) => joined.includes(c.name))
          .map((c) => c.name);
        const presentChars = matchedChars.length > 0 ? matchedChars : ['主要角色'];

        const dialogues: Array<{ speaker: string; text: string; position: 'left' | 'right' }> = [];
        const quoteRegex = /[“"]([^”"]{2,60})[”"]/g;
        let qMatch: RegExpExecArray | null = quoteRegex.exec(joined);
        let dIdx = 0;
        while (qMatch && dialogues.length < 2) {
          dialogues.push({
            speaker: presentChars[dIdx % presentChars.length],
            text: qMatch[1].trim(),
            position: dIdx % 2 === 0 ? 'left' : 'right',
          });
          dIdx += 1;
          qMatch = quoteRegex.exec(joined);
        }

        const charAppearances = characterSpecs
          .filter((c) => presentChars.includes(c.name))
          .map((c) => `${c.name}（${c.appearance}）`)
          .join('；');

        const cleanExcerpt = joined.replace(/^>\s*/g, '').slice(0, 140);
        const titleSnippet = cleanExcerpt.replace(/[“”"，。！？：；\s]/g, '').slice(0, 10) || `分镜 ${i + 1}`;

        panels.push({
          title: titleSnippet,
          shotType: shotCycle[i % shotCycle.length],
          characters: presentChars,
          narration: cleanExcerpt.length > 90 ? `${cleanExcerpt.slice(0, 88)}…` : cleanExcerpt,
          dialogues,
          promptZh: `现代都市悬疑漫画分镜画面：${cleanExcerpt}。${
            charAppearances ? `出镜角色外貌参考：${charAppearances}。` : ''
          }电影级构图与光影，细节清晰，画面内不要出现文字和对话框。`,
          promptEn: `Modern Chinese urban mystery webtoon comic panel depicting: ${cleanExcerpt}. Cinematic lighting, expressive character acting, detailed background, no text or speech bubbles inside the artwork.`,
        });
      }

      return { chapterTitle, panels };
    };

    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
      try {
        const ai = new GoogleGenAI({
          apiKey: geminiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const characterBibleText =
          characterSpecs.length > 0
            ? characterSpecs.map((c) => `- ${c.name}：${c.appearance}`).join('\n')
            : '（无预设角色档案，请依据正文保持人物前后一致）';

        const prompt = `请把下面的中文小说章节改编为正好 ${panelCount} 镜连续的彩色条漫分镜脚本。

要求：
1. 完整覆盖本章从开篇到高潮与结尾悬念的剧情节奏，每一镜都有清晰的视觉动作、构图景别、光影与环境描写。
2. 凡是出现以下已知角色时，必须在 promptZh 和 promptEn 中保持一致的外貌、发型、衣着设定：
${characterBibleText}
3. promptZh 与 promptEn 是给文生图模型使用的纯画面描述（绝对不要在画面中生成文字或对白框，台词请放在 dialogues 字段里）。
4. narration 用简练的 1-2 句中文旁白承接剧情；dialogues 提取 0-2 句最有张力的角色台词。
5. 标题参考：${rawTitle || '请从正文提取章节标题'}。

小说正文如下：
${rawContent}`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction:
              '你是资深都市悬疑条漫分镜导演，擅长把小说章节拆解为高张力、视觉连贯、可直接用于 AI 绘图的漫画分镜脚本。',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                chapterTitle: { type: Type.STRING },
                panels: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      shotType: { type: Type.STRING },
                      characters: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      narration: { type: Type.STRING },
                      dialogues: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            speaker: { type: Type.STRING },
                            text: { type: Type.STRING },
                            position: { type: Type.STRING },
                          },
                        },
                      },
                      promptZh: { type: Type.STRING },
                      promptEn: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });

        const text = (response.text || '').trim();
        if (text) {
          const parsed = JSON.parse(text) as {
            chapterTitle?: string;
            panels?: Array<Partial<StoryboardPanelPayload>>;
          };

          if (Array.isArray(parsed.panels) && parsed.panels.length > 0) {
            const sanitizedPanels: StoryboardPanelPayload[] = parsed.panels
              .slice(0, 16)
              .map((p, idx) => ({
                title: typeof p.title === 'string' && p.title.trim() ? p.title.trim() : `第 ${idx + 1} 镜`,
                shotType:
                  typeof p.shotType === 'string' && p.shotType.trim()
                    ? p.shotType.trim()
                    : '中景 · 剧情推进',
                characters:
                  Array.isArray(p.characters) && p.characters.length > 0
                    ? p.characters.filter((c): c is string => typeof c === 'string' && Boolean(c.trim()))
                    : ['主要角色'],
                narration: typeof p.narration === 'string' ? p.narration.trim() : '',
                dialogues: Array.isArray(p.dialogues)
                  ? p.dialogues
                      .filter(
                        (d) =>
                          Boolean(d) &&
                          typeof d.speaker === 'string' &&
                          typeof d.text === 'string' &&
                          d.text.trim().length > 0,
                      )
                      .slice(0, 3)
                      .map((d, dIdx) => ({
                        speaker: d.speaker.trim(),
                        text: d.text.trim(),
                        position: d.position === 'right' || dIdx % 2 === 1 ? 'right' : 'left',
                      }))
                  : [],
                promptZh:
                  typeof p.promptZh === 'string' && p.promptZh.trim()
                    ? p.promptZh.trim()
                    : '现代都市悬疑漫画分镜场景，电影级光影与构图。',
                promptEn:
                  typeof p.promptEn === 'string' && p.promptEn.trim()
                    ? p.promptEn.trim()
                    : 'Modern Chinese urban mystery webtoon panel, cinematic lighting and composition.',
              }));

            res.json({
              chapterTitle:
                rawTitle ||
                (typeof parsed.chapterTitle === 'string' && parsed.chapterTitle.trim()) ||
                '新上传章节',
              mode: 'ai',
              panels: sanitizedPanels,
            });
            return;
          }
        }
      } catch {
        // Fallback smoothly to deterministic local storyboard splitter below
      }
    }

    const fallback = buildFallbackPanels();
    res.json({
      chapterTitle: fallback.chapterTitle,
      mode: 'local',
      panels: fallback.panels,
    });
  });

  app.post('/api/images/generate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const config = getValidatedApiConfig();
    if (!config.url || !config.key) {
      res.status(503).json({
        error: config.error || '服务端尚未配置生图 API 密钥与地址。',
        code: 'API_NOT_CONFIGURED',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: '请求体必须为 JSON 对象。' });
      return;
    }

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: '提示词不能为空。' });
      return;
    }
    if (prompt.length > 4000) {
      res.status(400).json({ error: '提示词长度不能超过 4000 个字符。' });
      return;
    }

    const requestedModel =
      typeof body.model === 'string' && body.model.trim()
        ? body.model.trim()
        : config.defaultModel;
    if (!MODEL_PATTERN.test(requestedModel)) {
      res.status(400).json({ error: '模型名称格式无效。' });
      return;
    }

    const size = typeof body.size === 'string' ? body.size.trim() : 'auto';
    if (!ALLOWED_SIZES.has(size)) {
      res.status(400).json({ error: '不支持的画布尺寸参数。' });
      return;
    }

    const quality = typeof body.quality === 'string' ? body.quality.trim() : 'auto';
    if (!ALLOWED_QUALITIES.has(quality)) {
      res.status(400).json({ error: '不支持的画质参数。' });
      return;
    }

    const rawCount = typeof body.n === 'number' ? Math.trunc(body.n) : 1;
    const n = Math.min(Math.max(rawCount, 1), 4);

    const payload = {
      prompt,
      model: requestedModel,
      n,
      size,
      quality,
      response_format: 'b64_json',
    };

    try {
      const upstreamRes = await fetch(config.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(120_000),
      });

      const { parsedData, rawText } = await parseUpstreamJson(upstreamRes);

      if (!upstreamRes.ok) {
        const upstreamMsg =
          typeof parsedData?.error === 'string'
            ? parsedData.error
            : parsedData?.error?.message ||
              (rawText ? rawText.slice(0, 240) : `上游服务返回状态码 ${upstreamRes.status}`);

        res
          .status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502)
          .json({
            error: `生图接口请求失败：${upstreamMsg}`,
          });
        return;
      }

      const extracted = await extractImagesFromUpstream(parsedData);
      if (extracted.length === 0) {
        res.status(502).json({ error: '生图接口未返回有效的图像数据。' });
        return;
      }

      const images = await persistImagesToR2IfConfigured(extracted, 'gen', req.user!.id);

      res.json({
        model: requestedModel,
        size,
        quality,
        createdAt: Date.now(),
        images,
      });
    } catch (err: unknown) {
      const isTimeout =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      res.status(isTimeout ? 504 : 502).json({
        error: isTimeout
          ? '生图请求超时（超过 120 秒），请稍后重试或减少生成数量。'
          : '无法连接到生图 API 服务器，请检查 Secrets 中的接口地址与网络连通性。',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
