import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // Higher JSON body limit strictly for image edit DataURL payloads
  app.post(
    '/api/images/edit',
    express.json({ limit: '16mb' }),
    async (req: Request, res: Response) => {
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

      const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
      const match = DATA_URL_IMAGE_PATTERN.exec(imageDataUrl);
      if (!match) {
        res.status(400).json({ error: '请上传有效的 PNG、JPEG 或 WebP 格式图片。' });
        return;
      }

      const cleanBase64 = match[2].replace(/\s+/g, '');
      const imageBuffer = Buffer.from(cleanBase64, 'base64');
      if (imageBuffer.length === 0 || imageBuffer.length > MAX_UPLOAD_IMAGE_BYTES) {
        res.status(400).json({ error: '源图片大小不能超过 10 MB。' });
        return;
      }

      const detectedMime = detectImageMagicMime(imageBuffer);
      if (!detectedMime) {
        res.status(400).json({ error: '无法识别该图片文件内容，请上传标准 PNG、JPG 或 WebP 图片。' });
        return;
      }

      const ext =
        detectedMime === 'image/jpeg' ? 'jpg' : detectedMime === 'image/webp' ? 'webp' : 'png';

      const formData = new FormData();
      formData.append('prompt', prompt);
      formData.append('model', requestedModel);
      formData.append('n', String(n));
      formData.append('image', new Blob([imageBuffer], { type: detectedMime }), `source.${ext}`);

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

        const images = await extractImagesFromUpstream(parsedData);
        if (images.length === 0) {
          res.status(502).json({ error: '改图接口未返回有效的图像数据。' });
          return;
        }

        res.json({
          model: requestedModel,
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

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/config', (_req: Request, res: Response) => {
    const config = getValidatedApiConfig();
    res.json({
      configured: Boolean(config.url && config.key),
      editConfigured: Boolean(config.editUrl && config.key),
      defaultModel: config.defaultModel,
      endpointHost: config.endpointHost,
      message: config.error || null,
    });
  });

  app.post('/api/images/generate', async (req: Request, res: Response) => {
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

      const images = await extractImagesFromUpstream(parsedData);
      if (images.length === 0) {
        res.status(502).json({ error: '生图接口未返回有效的图像数据。' });
        return;
      }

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
