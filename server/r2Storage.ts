import {
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import crypto from 'node:crypto';
import net from 'node:net';

export interface R2Config {
  configured: boolean;
  endpointUrl: string | null;
  accessKeyId: string | null;
  secretAccessKey: string | null;
  region: string;
  bucket: string | null;
  publicBaseUrl: string | null;
  prefix: string;
  error?: string;
}

export interface R2UploadResult {
  key: string;
  dateGroup: string;
  proxyUrl: string;
  publicUrl: string | null;
}

export interface R2ListedImage {
  key: string;
  dateGroup: string;
  size: number;
  lastModified: number;
  src: string;
  publicUrl: string | null;
}

const SAFE_PREFIX_PATTERN = /^[a-zA-Z0-9/_-]{0,64}$/;
const SAFE_USER_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const SAFE_KEY_PATTERN = /^[a-zA-Z0-9/_.-]{1,256}$/;
const ALLOWED_IMAGE_EXT_PATTERN = /\.(png|jpe?g|webp)$/i;
const DATE_GROUP_PATTERN = /(?:^|\/)(\d{4}\/\d{2}\/\d{2})\//;

function isPrivateHost(hostname: string): boolean {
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
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

function validateExternalUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isPrivateHost(parsed.hostname)) return null;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function sanitizePrefix(raw: string): string {
  const trimmed = raw.trim().replace(/^\/+|\/+$/g, '');
  if (!trimmed) return 'images';
  if (trimmed.includes('..') || !SAFE_PREFIX_PATTERN.test(trimmed)) {
    return 'images';
  }
  return trimmed;
}

function sanitizeUserScope(userId: string): string {
  const normalized = userId.trim().toLowerCase();
  if (!SAFE_USER_ID_PATTERN.test(normalized)) {
    throw new Error('无效的用户目录标识');
  }
  return normalized;
}

export function buildUserR2Prefix(basePrefix: string, userId: string): string {
  const safeUser = sanitizeUserScope(userId);
  return basePrefix ? `${basePrefix}/${safeUser}` : safeUser;
}

export function getR2Config(): R2Config {
  const rawEndpoint = (process.env.R2_ENDPOINT_URL || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const region = (process.env.R2_REGION || 'auto').trim() || 'auto';
  const bucket = (process.env.R2_BUCKET || '').trim();
  const rawPublicBase = (process.env.R2_PUBLIC_BASE_URL || '').trim();
  const prefix = sanitizePrefix(process.env.R2_PREFIX || 'images');

  if (!rawEndpoint || !accessKeyId || !secretAccessKey || !bucket) {
    return {
      configured: false,
      endpointUrl: null,
      accessKeyId: null,
      secretAccessKey: null,
      region,
      bucket: null,
      publicBaseUrl: null,
      prefix,
    };
  }

  const endpointUrl = validateExternalUrl(rawEndpoint);
  if (!endpointUrl) {
    return {
      configured: false,
      endpointUrl: null,
      accessKeyId: null,
      secretAccessKey: null,
      region,
      bucket: null,
      publicBaseUrl: null,
      prefix,
      error: 'R2_ENDPOINT_URL 格式无效。',
    };
  }

  const publicBaseUrl = rawPublicBase ? validateExternalUrl(rawPublicBase) : null;

  return {
    configured: true,
    endpointUrl,
    accessKeyId,
    secretAccessKey,
    region,
    bucket,
    publicBaseUrl,
    prefix,
  };
}

let cachedClient: S3Client | null = null;
let cachedClientSig = '';

function getS3Client(config: R2Config): S3Client {
  const sig = `${config.endpointUrl}|${config.region}|${config.accessKeyId}`;
  if (cachedClient && cachedClientSig === sig) {
    return cachedClient;
  }
  cachedClient = new S3Client({
    region: config.region,
    endpoint: config.endpointUrl!,
    credentials: {
      accessKeyId: config.accessKeyId!,
      secretAccessKey: config.secretAccessKey!,
    },
  });
  cachedClientSig = sig;
  return cachedClient;
}

export function getBeijingDateGroup(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? String(now.getUTCFullYear());
  const month =
    parts.find((p) => p.type === 'month')?.value ?? String(now.getUTCMonth() + 1).padStart(2, '0');
  const day =
    parts.find((p) => p.type === 'day')?.value ?? String(now.getUTCDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

export function isValidR2ImageKeyForUser(key: string, basePrefix: string, userId: string): boolean {
  if (!key || key.includes('..') || key.startsWith('/')) return false;
  if (!SAFE_KEY_PATTERN.test(key)) return false;
  if (!ALLOWED_IMAGE_EXT_PATTERN.test(key)) return false;
  try {
    const userPrefix = buildUserR2Prefix(basePrefix, userId);
    return key.startsWith(`${userPrefix}/`);
  } catch {
    return false;
  }
}

export async function uploadImageToR2ForUser(
  buffer: Buffer,
  mime: 'image/png' | 'image/jpeg' | 'image/webp',
  kind: 'gen' | 'edit' | 'ref',
  userId: string,
): Promise<R2UploadResult> {
  const config = getR2Config();
  if (!config.configured || !config.bucket) {
    throw new Error('R2 存储未配置');
  }

  const userPrefix = buildUserR2Prefix(config.prefix, userId);
  const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
  const dateGroup = getBeijingDateGroup();
  const fileName = `${kind}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const key =
    kind === 'ref'
      ? `${userPrefix}/_refs/${dateGroup}/${fileName}`
      : `${userPrefix}/${dateGroup}/${fileName}`;

  const client = getS3Client(config);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: buffer,
      ContentType: mime,
      CacheControl: 'private, max-age=31536000, immutable',
    }),
  );

  const proxyUrl = `/api/r2/image?key=${encodeURIComponent(key)}`;
  const publicUrl = config.publicBaseUrl ? `${config.publicBaseUrl}/${key}` : null;

  return {
    key,
    dateGroup,
    proxyUrl,
    publicUrl,
  };
}

export async function getImageFromR2ForUser(
  key: string,
  userId: string,
): Promise<{
  buffer: Buffer;
  contentType: string;
} | null> {
  const config = getR2Config();
  if (!config.configured || !config.bucket) return null;
  if (!isValidR2ImageKeyForUser(key, config.prefix, userId)) return null;

  const client = getS3Client(config);
  const res = await client.send(
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: key,
    }),
  );

  if (!res.Body) return null;
  const bytes = await res.Body.transformToByteArray();
  const buffer = Buffer.from(bytes);

  const lower = key.toLowerCase();
  const fallbackMime =
    lower.endsWith('.jpg') || lower.endsWith('.jpeg')
      ? 'image/jpeg'
      : lower.endsWith('.webp')
        ? 'image/webp'
        : 'image/png';
  const contentType =
    res.ContentType && res.ContentType.startsWith('image/') ? res.ContentType : fallbackMime;

  return { buffer, contentType };
}

export async function listR2ImagesForUser(userId: string, maxKeys = 180): Promise<R2ListedImage[]> {
  const config = getR2Config();
  if (!config.configured || !config.bucket) return [];

  const userPrefix = buildUserR2Prefix(config.prefix, userId);
  const client = getS3Client(config);
  const response = await client.send(
    new ListObjectsV2Command({
      Bucket: config.bucket,
      Prefix: `${userPrefix}/`,
      MaxKeys: Math.min(Math.max(maxKeys, 1), 300),
    }),
  );

  const contents = Array.isArray(response.Contents) ? response.Contents : [];
  const items: R2ListedImage[] = [];

  for (const obj of contents) {
    const key = obj.Key || '';
    if (!isValidR2ImageKeyForUser(key, config.prefix, userId)) continue;
    if (key.includes('/_refs/')) continue;
    const match = DATE_GROUP_PATTERN.exec(key);
    const lastModified = obj.LastModified ? obj.LastModified.getTime() : Date.now();
    const dateGroup = match ? match[1] : getBeijingDateGroup(new Date(lastModified));
    items.push({
      key,
      dateGroup,
      size: obj.Size || 0,
      lastModified,
      src: `/api/r2/image?key=${encodeURIComponent(key)}`,
      publicUrl: config.publicBaseUrl ? `${config.publicBaseUrl}/${key}` : null,
    });
  }

  items.sort((a, b) => b.lastModified - a.lastModified);
  return items;
}
