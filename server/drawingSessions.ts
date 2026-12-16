import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolConfig } from 'pg';

export interface SessionReferenceRecord {
  id: string;
  name: string;
  src: string;
  r2Key?: string;
}

export interface SessionOutputRecord {
  id: string;
  src: string;
  prompt: string;
  revisedPrompt?: string;
  characterId: string;
  characterName: string;
  model: string;
  size: string;
  quality: string;
  createdAt: number;
  r2Key?: string;
  r2DateGroup?: string;
  r2PublicUrl?: string;
}

export interface DrawingSessionSummary {
  id: string;
  title: string;
  styleId: string;
  size: string;
  quality: string;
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
  referenceImages: SessionReferenceRecord[];
  outputs: SessionOutputRecord[];
}

export interface SaveDrawingSessionInput {
  id?: string;
  title?: string;
  prompt: string;
  styleId: string;
  size: string;
  quality: string;
  model: string;
  generateCount: number;
  referenceImages: SessionReferenceRecord[];
  newOutputs?: SessionOutputRecord[];
}

export class SessionStorageError extends Error {
  status: number;

  constructor(message: string, status = 500, options?: ErrorOptions) {
    super(message, options);
    this.status = status;
  }
}

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{4,80}$/;
const SAFE_USER_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const MAX_LOCAL_SESSIONS_PER_USER = 100;

function sanitizeUserId(userId: string): string {
  const normalized = userId.trim().toLowerCase();
  if (!SAFE_USER_ID_PATTERN.test(normalized)) {
    throw new SessionStorageError('无效的用户账号标识。', 400);
  }
  return normalized;
}

export function normalizeSessionId(rawId?: string): string {
  const trimmed = (rawId || '').trim();
  if (trimmed && SAFE_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return `sess_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

export function deriveSessionTitle(explicitTitle: string | undefined, prompt: string): string {
  const cleanExplicit = (explicitTitle || '').trim().replace(/\s+/g, ' ');
  if (cleanExplicit) {
    return cleanExplicit.slice(0, 60);
  }
  const cleanPrompt = prompt.trim().replace(/\s+/g, ' ');
  if (cleanPrompt) {
    return cleanPrompt.length > 20 ? `${cleanPrompt.slice(0, 20)}…` : cleanPrompt;
  }
  return '未命名画图会话';
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

interface ResolvedPgConfig {
  poolConfig: PoolConfig;
  sslExplicit: boolean;
}

function resolveSslOption(rawSsl: string): PoolConfig['ssl'] | undefined {
  const normalized = rawSsl.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'require') {
    return { rejectUnauthorized: false };
  }
  if (normalized === 'verify-full' || normalized === 'verify-ca') {
    return { rejectUnauthorized: true };
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'disable') {
    return false;
  }
  return undefined;
}

function getResolvedPgConfig(): ResolvedPgConfig | null {
  const rawUrl = stripWrappingQuotes(
    process.env.DATABASE_URL ||
      process.env.PG_CONNECTION_URL ||
      process.env.POSTGRES_URL ||
      process.env.POSTGRESQL_URL ||
      '',
  );
  const rawHost = stripWrappingQuotes(process.env.PG_HOST || process.env.PGHOST || '');
  const rawUser = stripWrappingQuotes(process.env.PG_USER || process.env.PGUSER || '');
  const rawPassword = process.env.PG_PASSWORD ?? process.env.PGPASSWORD ?? '';
  const rawDatabase = stripWrappingQuotes(
    process.env.PG_DATABASE || process.env.PGDATABASE || '',
  );
  const rawPort = stripWrappingQuotes(process.env.PG_PORT || process.env.PGPORT || '');
  const rawSsl = stripWrappingQuotes(process.env.PG_SSL || process.env.PGSSLMODE || '');

  const explicitSsl = resolveSslOption(rawSsl);
  const basePoolOptions = {
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
    statement_timeout: 15_000,
  };

  let urlHost = '';
  let urlPort = '';
  let urlUser = '';
  let urlPassword = '';
  let urlDatabase = '';
  let urlSslMode = '';
  let urlParsed = false;

  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:') {
        urlParsed = true;
        urlHost = parsed.hostname;
        urlPort = parsed.port;
        urlUser = parsed.username ? safeDecodeURIComponent(parsed.username) : '';
        urlPassword = parsed.password ? safeDecodeURIComponent(parsed.password) : '';
        const cleanedPath = parsed.pathname.replace(/^\/+/, '');
        urlDatabase = cleanedPath ? safeDecodeURIComponent(cleanedPath) : '';
        urlSslMode = parsed.searchParams.get('sslmode') || '';
      }
    } catch {
      urlParsed = false;
    }
  }

  // Merge URL components with discrete PG_* variables so a partial DATABASE_URL
  // (e.g. missing password or database name) seamlessly picks up PG_PASSWORD / PG_DATABASE.
  const host = urlHost || rawHost;
  const user = urlUser || rawUser;
  const password = urlPassword || rawPassword;
  const database = urlDatabase || rawDatabase;
  const portStr = urlPort || rawPort || '5432';
  const parsedPort = Number.parseInt(portStr, 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 5432;

  const inferredUrlSsl = urlSslMode ? resolveSslOption(urlSslMode) : undefined;
  const effectiveSsl = explicitSsl !== undefined ? explicitSsl : inferredUrlSsl;
  const sslExplicit = explicitSsl !== undefined;

  if (host && (user || database)) {
    const poolConfig: PoolConfig = {
      host,
      port,
      user: user || undefined,
      password: password || undefined,
      database: database || undefined,
      ...basePoolOptions,
    };
    if (effectiveSsl !== undefined) {
      poolConfig.ssl = effectiveSsl;
    }
    return { poolConfig, sslExplicit };
  }

  // Fallback when rawUrl exists with custom syntax that URL() couldn't parse
  if (rawUrl && !urlParsed) {
    const poolConfig: PoolConfig = {
      connectionString: rawUrl,
      ...(rawPassword ? { password: rawPassword } : {}),
      ...(rawDatabase ? { database: rawDatabase } : {}),
      ...(rawUser ? { user: rawUser } : {}),
      ...basePoolOptions,
    };
    if (effectiveSsl !== undefined) {
      poolConfig.ssl = effectiveSsl;
    } else if (/sslmode=(require|verify-ca|verify-full)/i.test(rawUrl)) {
      poolConfig.ssl = { rejectUnauthorized: false };
    }
    return { poolConfig, sslExplicit };
  }

  return null;
}

export function isPostgresConfigured(): boolean {
  return getResolvedPgConfig() !== null;
}

function classifyPgError(err: unknown, fallbackMessage: string): SessionStorageError {
  if (err instanceof SessionStorageError) return err;
  const pgErr = err as { code?: string; message?: string } | null;
  const code = typeof pgErr?.code === 'string' ? pgErr.code : '';
  const msg = typeof pgErr?.message === 'string' ? pgErr.message : '';

  if (code === '28P01' || code === '28000' || /password authentication failed/i.test(msg)) {
    return new SessionStorageError('PostgreSQL 数据库账号或密码验证失败，请检查配置。', 503, {
      cause: err,
    });
  }
  if (/client password must be a string|SASL/i.test(msg)) {
    return new SessionStorageError('PostgreSQL 缺少有效的数据库密码，请检查连接配置。', 503, {
      cause: err,
    });
  }
  if (code === '3D000' || /database .* does not exist/i.test(msg)) {
    return new SessionStorageError('PostgreSQL 目标数据库不存在，请检查数据库名是否正确。', 503, {
      cause: err,
    });
  }
  if (code === '42501' || /permission denied/i.test(msg)) {
    return new SessionStorageError('PostgreSQL 数据库账号缺少建表或写入权限，请检查权限设置。', 503, {
      cause: err,
    });
  }
  if (
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'ENOTFOUND' ||
    code === 'EHOSTUNREACH' ||
    /timeout|ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i.test(msg)
  ) {
    return new SessionStorageError(
      '无法连接到 PostgreSQL 服务器，请检查地址、端口及防火墙/白名单设置。',
      503,
      { cause: err },
    );
  }
  if (/SSL|certificate|self-signed|pg_hba\.conf/i.test(msg)) {
    return new SessionStorageError(
      'PostgreSQL SSL 连接协商失败，请在环境变量中设置 PG_SSL=true 或 PG_SSL=false。',
      503,
      { cause: err },
    );
  }
  return new SessionStorageError(fallbackMessage, 503, { cause: err });
}

let cachedPool: Pool | null = null;
let cachedPoolKey = '';
let schemaReadyPromise: Promise<void> | null = null;

function getPoolSignature(): string {
  return [
    process.env.DATABASE_URL || '',
    process.env.PG_CONNECTION_URL || '',
    process.env.POSTGRES_URL || '',
    process.env.POSTGRESQL_URL || '',
    process.env.PG_HOST || process.env.PGHOST || '',
    process.env.PG_PORT || process.env.PGPORT || '',
    process.env.PG_USER || process.env.PGUSER || '',
    process.env.PG_PASSWORD || process.env.PGPASSWORD ? '1' : '0',
    process.env.PG_DATABASE || process.env.PGDATABASE || '',
    process.env.PG_SSL || process.env.PGSSLMODE || '',
  ].join('|');
}

function createManagedPool(config: PoolConfig): Pool {
  const pool = new Pool(config);
  pool.on('error', (err) => {
    console.error('[PostgreSQL Pool Error]:', err.message);
  });
  return pool;
}

async function ensureDrawingSessionSchema(targetPool: Pool): Promise<void> {
  await targetPool.query(`
    CREATE TABLE IF NOT EXISTS drawing_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      prompt TEXT NOT NULL DEFAULT '',
      style_id TEXT NOT NULL DEFAULT 'none',
      size TEXT NOT NULL DEFAULT 'auto',
      quality TEXT NOT NULL DEFAULT 'auto',
      model TEXT NOT NULL DEFAULT 'gpt-image-2.6',
      generate_count INTEGER NOT NULL DEFAULT 1,
      reference_images JSONB NOT NULL DEFAULT '[]'::jsonb,
      cover_src TEXT,
      output_count INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
  `);
  await targetPool.query(`
    CREATE INDEX IF NOT EXISTS idx_drawing_sessions_user_updated
      ON drawing_sessions (user_id, updated_at DESC);
  `);
  await targetPool.query(`
    CREATE TABLE IF NOT EXISTS drawing_session_outputs (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES drawing_sessions(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      src TEXT NOT NULL,
      prompt TEXT NOT NULL DEFAULT '',
      revised_prompt TEXT,
      character_id TEXT NOT NULL DEFAULT 'prompt-draw',
      character_name TEXT NOT NULL DEFAULT '',
      model TEXT NOT NULL DEFAULT '',
      size TEXT NOT NULL DEFAULT 'auto',
      quality TEXT NOT NULL DEFAULT 'auto',
      r2_key TEXT,
      r2_date_group TEXT,
      r2_public_url TEXT,
      created_at BIGINT NOT NULL
    );
  `);
  await targetPool.query(`
    CREATE INDEX IF NOT EXISTS idx_drawing_session_outputs_session_created
      ON drawing_session_outputs (session_id, created_at DESC);
  `);
  await targetPool.query(`
    CREATE INDEX IF NOT EXISTS idx_drawing_session_outputs_user_created
      ON drawing_session_outputs (user_id, created_at DESC);
  `);
}

async function getReadyPgPool(): Promise<Pool | null> {
  const resolved = getResolvedPgConfig();
  if (!resolved) return null;

  const sig = getPoolSignature();
  if (!cachedPool || cachedPoolKey !== sig) {
    if (cachedPool) {
      void cachedPool.end().catch(() => {});
    }
    cachedPool = createManagedPool(resolved.poolConfig);
    cachedPoolKey = sig;
    schemaReadyPromise = null;
  }

  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      try {
        await ensureDrawingSessionSchema(cachedPool!);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        // Auto-retry once with toggled SSL when PG_SSL was not explicitly forced
        if (!resolved.sslExplicit) {
          const needsSsl = /no pg_hba\.conf entry.*SSL off|SSL is required|requires SSL/i.test(msg);
          const rejectsSsl = /server does not support SSL connections/i.test(msg);
          if (needsSsl || rejectsSsl) {
            const retryConfig: PoolConfig = {
              ...resolved.poolConfig,
              ssl: needsSsl ? { rejectUnauthorized: false } : false,
            };
            const oldPool = cachedPool;
            const retryPool = createManagedPool(retryConfig);
            cachedPool = retryPool;
            if (oldPool) {
              void oldPool.end().catch(() => {});
            }
            await ensureDrawingSessionSchema(retryPool);
            return;
          }
        }
        throw err;
      }
    })().catch((err: unknown) => {
      schemaReadyPromise = null;
      throw err;
    });
  }

  await schemaReadyPromise;
  return cachedPool;
}

function parseReferenceImagesJson(raw: unknown): SessionReferenceRecord[] {
  if (!Array.isArray(raw)) return [];
  const items: SessionReferenceRecord[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
    const src = typeof obj.src === 'string' && obj.src.trim() ? obj.src.trim() : '';
    if (!id || !src) continue;
    items.push({
      id: id.slice(0, 80),
      name: typeof obj.name === 'string' ? obj.name.trim().slice(0, 120) : '参考图',
      src,
      r2Key: typeof obj.r2Key === 'string' && obj.r2Key.trim() ? obj.r2Key.trim() : undefined,
    });
  }
  return items.slice(0, 4);
}

// ============================================
// Local File Fallback (when PostgreSQL env vars are unset)
// ============================================
function getLocalSessionsDir(): string {
  const baseDataDir = path.resolve(process.env.DATA_DIR?.trim() || path.join(process.cwd(), 'data'));
  return path.join(baseDataDir, 'sessions');
}

function getLocalUserSessionsPath(userId: string): string {
  const safeUser = sanitizeUserId(userId);
  const dir = getLocalSessionsDir();
  const target = path.resolve(dir, `${safeUser}.json`);
  if (!target.startsWith(`${dir}${path.sep}`)) {
    throw new SessionStorageError('无效的会话存储路径。', 400);
  }
  return target;
}

function readLocalSessions(userId: string): DrawingSessionDetail[] {
  const filePath = getLocalUserSessionsPath(userId);
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as DrawingSessionDetail[];
  } catch {
    return [];
  }
}

function writeLocalSessions(userId: string, sessions: DrawingSessionDetail[]): void {
  const dir = getLocalSessionsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const filePath = getLocalUserSessionsPath(userId);
  const sorted = [...sessions]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_LOCAL_SESSIONS_PER_USER);
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(sorted), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function toSummary(detail: DrawingSessionDetail): DrawingSessionSummary {
  return {
    id: detail.id,
    title: detail.title,
    styleId: detail.styleId,
    size: detail.size,
    quality: detail.quality,
    model: detail.model,
    generateCount: detail.generateCount,
    coverSrc: detail.coverSrc,
    referenceCount: detail.referenceImages.length,
    outputCount: detail.outputCount,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
  };
}

// ============================================
// Public CRUD API (PostgreSQL primary, local fallback)
// ============================================
export async function listDrawingSessions(
  userId: string,
  limit = 80,
): Promise<DrawingSessionSummary[]> {
  const safeUser = sanitizeUserId(userId);
  const clampedLimit = Math.min(Math.max(Math.trunc(limit), 1), 120);

  if (!isPostgresConfigured()) {
    return readLocalSessions(safeUser).slice(0, clampedLimit).map(toSummary);
  }

  try {
    const pool = await getReadyPgPool();
    if (!pool) return [];
    const result = await pool.query(
      `
      SELECT
        id,
        title,
        style_id,
        size,
        quality,
        model,
        generate_count,
        cover_src,
        jsonb_array_length(COALESCE(reference_images, '[]'::jsonb)) AS reference_count,
        output_count,
        created_at,
        updated_at
      FROM drawing_sessions
      WHERE user_id = $1
      ORDER BY updated_at DESC
      LIMIT $2
      `,
      [safeUser, clampedLimit],
    );

    return result.rows.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      styleId: String(row.style_id || 'none'),
      size: String(row.size || 'auto'),
      quality: String(row.quality || 'auto'),
      model: String(row.model || 'gpt-image-2.6'),
      generateCount: Number(row.generate_count) || 1,
      coverSrc: typeof row.cover_src === 'string' ? row.cover_src : null,
      referenceCount: Number(row.reference_count) || 0,
      outputCount: Number(row.output_count) || 0,
      createdAt: Number(row.created_at) || Date.now(),
      updatedAt: Number(row.updated_at) || Date.now(),
    }));
  } catch (err: unknown) {
    console.error(
      '[SessionStorage listDrawingSessions Error]:',
      err instanceof Error ? err.message : String(err),
    );
    throw classifyPgError(err, '无法读取画图会话列表，请检查数据库连接配置。');
  }
}

export async function getDrawingSessionDetail(
  userId: string,
  sessionId: string,
): Promise<DrawingSessionDetail | null> {
  const safeUser = sanitizeUserId(userId);
  const trimmedId = sessionId.trim();
  if (!SAFE_ID_PATTERN.test(trimmedId)) {
    return null;
  }

  if (!isPostgresConfigured()) {
    const found = readLocalSessions(safeUser).find((s) => s.id === trimmedId);
    return found || null;
  }

  try {
    const pool = await getReadyPgPool();
    if (!pool) return null;

    const sessionRes = await pool.query(
      `
      SELECT
        id, title, prompt, style_id, size, quality, model, generate_count,
        reference_images, cover_src, output_count, created_at, updated_at
      FROM drawing_sessions
      WHERE id = $1 AND user_id = $2
      LIMIT 1
      `,
      [trimmedId, safeUser],
    );

    if (sessionRes.rows.length === 0) return null;
    const row = sessionRes.rows[0];
    const referenceImages = parseReferenceImagesJson(row.reference_images);

    const outputsRes = await pool.query(
      `
      SELECT
        id, src, prompt, revised_prompt, character_id, character_name,
        model, size, quality, r2_key, r2_date_group, r2_public_url, created_at
      FROM drawing_session_outputs
      WHERE session_id = $1 AND user_id = $2
      ORDER BY created_at DESC
      LIMIT 60
      `,
      [trimmedId, safeUser],
    );

    const outputs: SessionOutputRecord[] = outputsRes.rows.map((o) => ({
      id: String(o.id),
      src: String(o.src),
      prompt: String(o.prompt || ''),
      revisedPrompt: typeof o.revised_prompt === 'string' ? o.revised_prompt : undefined,
      characterId: String(o.character_id || 'prompt-draw'),
      characterName: String(o.character_name || ''),
      model: String(o.model || ''),
      size: String(o.size || 'auto'),
      quality: String(o.quality || 'auto'),
      r2Key: typeof o.r2_key === 'string' ? o.r2_key : undefined,
      r2DateGroup: typeof o.r2_date_group === 'string' ? o.r2_date_group : undefined,
      r2PublicUrl: typeof o.r2_public_url === 'string' ? o.r2_public_url : undefined,
      createdAt: Number(o.created_at) || Date.now(),
    }));

    return {
      id: String(row.id),
      title: String(row.title),
      prompt: String(row.prompt || ''),
      styleId: String(row.style_id || 'none'),
      size: String(row.size || 'auto'),
      quality: String(row.quality || 'auto'),
      model: String(row.model || 'gpt-image-2.6'),
      generateCount: Number(row.generate_count) || 1,
      referenceImages,
      coverSrc: typeof row.cover_src === 'string' ? row.cover_src : null,
      referenceCount: referenceImages.length,
      outputCount: outputs.length,
      createdAt: Number(row.created_at) || Date.now(),
      updatedAt: Number(row.updated_at) || Date.now(),
      outputs,
    };
  } catch (err: unknown) {
    console.error(
      '[SessionStorage getDrawingSessionDetail Error]:',
      err instanceof Error ? err.message : String(err),
    );
    throw classifyPgError(err, '无法加载会话详情，请稍后重试。');
  }
}

export async function saveDrawingSession(
  userId: string,
  input: SaveDrawingSessionInput,
): Promise<DrawingSessionDetail> {
  const safeUser = sanitizeUserId(userId);
  const now = Date.now();
  const sessionId = normalizeSessionId(input.id);
  const cleanRefs = input.referenceImages.slice(0, 4);
  const newOutputs = Array.isArray(input.newOutputs) ? input.newOutputs.slice(0, 8) : [];

  if (!isPostgresConfigured()) {
    const all = readLocalSessions(safeUser);
    const existingIdx = all.findIndex((s) => s.id === sessionId);
    const existing = existingIdx >= 0 ? all[existingIdx] : null;

    const mergedOutputsMap = new Map<string, SessionOutputRecord>();
    for (const out of [...newOutputs, ...(existing?.outputs || [])]) {
      if (!mergedOutputsMap.has(out.id)) {
        mergedOutputsMap.set(out.id, out);
      }
    }
    const mergedOutputs = Array.from(mergedOutputsMap.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 60);

    const isDefaultOldTitle = !existing?.title || existing.title === '未命名画图会话';
    const nextTitle = input.title?.trim()
      ? deriveSessionTitle(input.title, input.prompt)
      : isDefaultOldTitle
        ? deriveSessionTitle(undefined, input.prompt)
        : existing.title;

    const coverSrc = mergedOutputs[0]?.src || cleanRefs[0]?.src || null;

    const saved: DrawingSessionDetail = {
      id: sessionId,
      title: nextTitle,
      prompt: input.prompt,
      styleId: input.styleId || 'none',
      size: input.size || 'auto',
      quality: input.quality || 'auto',
      model: input.model || 'gpt-image-2.6',
      generateCount: Math.min(Math.max(Math.trunc(input.generateCount) || 1, 1), 4),
      referenceImages: cleanRefs,
      coverSrc,
      referenceCount: cleanRefs.length,
      outputCount: mergedOutputs.length,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      outputs: mergedOutputs,
    };

    const nextList =
      existingIdx >= 0
        ? all.map((s, idx) => (idx === existingIdx ? saved : s))
        : [saved, ...all];
    writeLocalSessions(safeUser, nextList);
    return saved;
  }

  try {
    const pool = await getReadyPgPool();
    if (!pool) {
      throw new SessionStorageError('数据库未初始化。', 503);
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const existingRes = await client.query(
        `
        SELECT id, user_id, title, created_at
        FROM drawing_sessions
        WHERE id = $1
        LIMIT 1
        `,
        [sessionId],
      );

      let existingTitle: string | null = null;
      let createdAt = now;
      if (existingRes.rows.length > 0) {
        const row = existingRes.rows[0];
        if (String(row.user_id) !== safeUser) {
          throw new SessionStorageError('无权修改该画图会话。', 403);
        }
        existingTitle = typeof row.title === 'string' ? row.title : null;
        createdAt = Number(row.created_at) || now;
      }

      const nextTitle: string = input.title?.trim()
        ? deriveSessionTitle(input.title, input.prompt)
        : existingTitle && existingTitle !== '未命名画图会话'
          ? existingTitle
          : deriveSessionTitle(undefined, input.prompt);

      const clampedCount = Math.min(Math.max(Math.trunc(input.generateCount) || 1, 1), 4);
      const initialCover = newOutputs[0]?.src || cleanRefs[0]?.src || null;

      await client.query(
        `
        INSERT INTO drawing_sessions (
          id, user_id, title, prompt, style_id, size, quality, model,
          generate_count, reference_images, cover_src, output_count, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, 0, $12, $13)
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          prompt = EXCLUDED.prompt,
          style_id = EXCLUDED.style_id,
          size = EXCLUDED.size,
          quality = EXCLUDED.quality,
          model = EXCLUDED.model,
          generate_count = EXCLUDED.generate_count,
          reference_images = EXCLUDED.reference_images,
          updated_at = EXCLUDED.updated_at
        `,
        [
          sessionId,
          safeUser,
          nextTitle,
          input.prompt,
          input.styleId || 'none',
          input.size || 'auto',
          input.quality || 'auto',
          input.model || 'gpt-image-2.6',
          clampedCount,
          JSON.stringify(cleanRefs),
          initialCover,
          createdAt,
          now,
        ],
      );

      for (const out of newOutputs) {
        await client.query(
          `
          INSERT INTO drawing_session_outputs (
            id, session_id, user_id, src, prompt, revised_prompt,
            character_id, character_name, model, size, quality,
            r2_key, r2_date_group, r2_public_url, created_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          ON CONFLICT (id) DO NOTHING
          `,
          [
            out.id,
            sessionId,
            safeUser,
            out.src,
            out.prompt,
            out.revisedPrompt || null,
            out.characterId || 'prompt-draw',
            out.characterName || nextTitle,
            out.model || '',
            out.size || 'auto',
            out.quality || 'auto',
            out.r2Key || null,
            out.r2DateGroup || null,
            out.r2PublicUrl || null,
            out.createdAt || now,
          ],
        );
      }

      const outputsRes = await client.query(
        `
        SELECT
          id, src, prompt, revised_prompt, character_id, character_name,
          model, size, quality, r2_key, r2_date_group, r2_public_url, created_at
        FROM drawing_session_outputs
        WHERE session_id = $1 AND user_id = $2
        ORDER BY created_at DESC
        LIMIT 60
        `,
        [sessionId, safeUser],
      );

      const outputs: SessionOutputRecord[] = outputsRes.rows.map((o) => ({
        id: String(o.id),
        src: String(o.src),
        prompt: String(o.prompt || ''),
        revisedPrompt: typeof o.revised_prompt === 'string' ? o.revised_prompt : undefined,
        characterId: String(o.character_id || 'prompt-draw'),
        characterName: String(o.character_name || ''),
        model: String(o.model || ''),
        size: String(o.size || 'auto'),
        quality: String(o.quality || 'auto'),
        r2Key: typeof o.r2_key === 'string' ? o.r2_key : undefined,
        r2DateGroup: typeof o.r2_date_group === 'string' ? o.r2_date_group : undefined,
        r2PublicUrl: typeof o.r2_public_url === 'string' ? o.r2_public_url : undefined,
        createdAt: Number(o.created_at) || now,
      }));

      const coverSrc = outputs[0]?.src || cleanRefs[0]?.src || null;

      await client.query(
        `
        UPDATE drawing_sessions
        SET output_count = $1, cover_src = $2
        WHERE id = $3 AND user_id = $4
        `,
        [outputs.length, coverSrc, sessionId, safeUser],
      );

      await client.query('COMMIT');

      return {
        id: sessionId,
        title: nextTitle,
        prompt: input.prompt,
        styleId: input.styleId || 'none',
        size: input.size || 'auto',
        quality: input.quality || 'auto',
        model: input.model || 'gpt-image-2.6',
        generateCount: clampedCount,
        referenceImages: cleanRefs,
        coverSrc,
        referenceCount: cleanRefs.length,
        outputCount: outputs.length,
        createdAt,
        updatedAt: now,
        outputs,
      };
    } catch (txErr: unknown) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err: unknown) {
    if (err instanceof SessionStorageError) throw err;
    console.error(
      '[SessionStorage saveDrawingSession Error]:',
      err instanceof Error ? err.message : String(err),
    );
    throw classifyPgError(err, '保存画图会话失败，请稍后重试。');
  }
}

export async function renameDrawingSession(
  userId: string,
  sessionId: string,
  newTitle: string,
): Promise<DrawingSessionSummary | null> {
  const safeUser = sanitizeUserId(userId);
  const trimmedId = sessionId.trim();
  const cleanTitle = newTitle.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!SAFE_ID_PATTERN.test(trimmedId) || !cleanTitle) {
    throw new SessionStorageError('会话标题不能为空。', 400);
  }

  const now = Date.now();

  if (!isPostgresConfigured()) {
    const all = readLocalSessions(safeUser);
    const idx = all.findIndex((s) => s.id === trimmedId);
    if (idx === -1) return null;
    const updated: DrawingSessionDetail = {
      ...all[idx],
      title: cleanTitle,
      updatedAt: now,
    };
    const next = all.map((s, i) => (i === idx ? updated : s));
    writeLocalSessions(safeUser, next);
    return toSummary(updated);
  }

  try {
    const pool = await getReadyPgPool();
    if (!pool) return null;
    const res = await pool.query(
      `
      UPDATE drawing_sessions
      SET title = $1, updated_at = $2
      WHERE id = $3 AND user_id = $4
      RETURNING
        id, title, style_id, size, quality, model, generate_count, cover_src,
        jsonb_array_length(COALESCE(reference_images, '[]'::jsonb)) AS reference_count,
        output_count, created_at, updated_at
      `,
      [cleanTitle, now, trimmedId, safeUser],
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      id: String(row.id),
      title: String(row.title),
      styleId: String(row.style_id || 'none'),
      size: String(row.size || 'auto'),
      quality: String(row.quality || 'auto'),
      model: String(row.model || 'gpt-image-2.6'),
      generateCount: Number(row.generate_count) || 1,
      coverSrc: typeof row.cover_src === 'string' ? row.cover_src : null,
      referenceCount: Number(row.reference_count) || 0,
      outputCount: Number(row.output_count) || 0,
      createdAt: Number(row.created_at) || now,
      updatedAt: Number(row.updated_at) || now,
    };
  } catch (err: unknown) {
    console.error(
      '[SessionStorage renameDrawingSession Error]:',
      err instanceof Error ? err.message : String(err),
    );
    throw classifyPgError(err, '重命名会话失败，请稍后重试。');
  }
}

export async function deleteDrawingSession(userId: string, sessionId: string): Promise<boolean> {
  const safeUser = sanitizeUserId(userId);
  const trimmedId = sessionId.trim();
  if (!SAFE_ID_PATTERN.test(trimmedId)) return false;

  if (!isPostgresConfigured()) {
    const all = readLocalSessions(safeUser);
    const filtered = all.filter((s) => s.id !== trimmedId);
    if (filtered.length === all.length) return false;
    writeLocalSessions(safeUser, filtered);
    return true;
  }

  try {
    const pool = await getReadyPgPool();
    if (!pool) return false;
    const res = await pool.query(
      `
      DELETE FROM drawing_sessions
      WHERE id = $1 AND user_id = $2
      `,
      [trimmedId, safeUser],
    );
    return (res.rowCount || 0) > 0;
  } catch (err: unknown) {
    console.error(
      '[SessionStorage deleteDrawingSession Error]:',
      err instanceof Error ? err.message : String(err),
    );
    throw classifyPgError(err, '删除会话失败，请稍后重试。');
  }
}

export async function deleteDrawingSessionOutput(
  userId: string,
  sessionId: string,
  outputId: string,
): Promise<boolean> {
  const safeUser = sanitizeUserId(userId);
  const trimmedSessionId = sessionId.trim();
  const trimmedOutputId = outputId.trim();
  if (!SAFE_ID_PATTERN.test(trimmedSessionId) || !trimmedOutputId || trimmedOutputId.length > 100) {
    return false;
  }

  if (!isPostgresConfigured()) {
    const all = readLocalSessions(safeUser);
    const idx = all.findIndex((s) => s.id === trimmedSessionId);
    if (idx === -1) return false;
    const target = all[idx];
    const nextOutputs = target.outputs.filter((o) => o.id !== trimmedOutputId);
    if (nextOutputs.length === target.outputs.length) return false;
    const updated: DrawingSessionDetail = {
      ...target,
      outputs: nextOutputs,
      outputCount: nextOutputs.length,
      coverSrc: nextOutputs[0]?.src || target.referenceImages[0]?.src || null,
      updatedAt: Date.now(),
    };
    const next = all.map((s, i) => (i === idx ? updated : s));
    writeLocalSessions(safeUser, next);
    return true;
  }

  try {
    const pool = await getReadyPgPool();
    if (!pool) return false;

    const delRes = await pool.query(
      `
      DELETE FROM drawing_session_outputs
      WHERE id = $1 AND session_id = $2 AND user_id = $3
      `,
      [trimmedOutputId, trimmedSessionId, safeUser],
    );

    if ((delRes.rowCount || 0) === 0) return false;

    await pool.query(
      `
      UPDATE drawing_sessions ds
      SET
        output_count = (
          SELECT COUNT(*)::int FROM drawing_session_outputs o
          WHERE o.session_id = ds.id AND o.user_id = ds.user_id
        ),
        cover_src = COALESCE(
          (
            SELECT o.src FROM drawing_session_outputs o
            WHERE o.session_id = ds.id AND o.user_id = ds.user_id
            ORDER BY o.created_at DESC
            LIMIT 1
          ),
          ds.reference_images->0->>'src'
        )
      WHERE ds.id = $1 AND ds.user_id = $2
      `,
      [trimmedSessionId, safeUser],
    );

    return true;
  } catch (err: unknown) {
    console.error(
      '[SessionStorage deleteDrawingSessionOutput Error]:',
      err instanceof Error ? err.message : String(err),
    );
    throw classifyPgError(err, '移除会话作品失败，请稍后重试。');
  }
}
