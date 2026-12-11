import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

export interface StoredUser {
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'member';
  passwordSalt: string;
  passwordHash: string;
  createdAt: number;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'member';
  createdAt: number;
  isEnvManaged?: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

const SESSION_COOKIE_NAME = 'inkframe_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{1,31}$/;

let cachedFileSecret: Buffer | null = null;

function getSessionSecret(): Buffer {
  const configured = (process.env.SESSION_SECRET || '').trim();
  if (configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (cachedFileSecret) {
    return cachedFileSecret;
  }
  try {
    const dir = getDataDir();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const secretFile = path.join(dir, '.session_secret');
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) {
        cachedFileSecret = crypto.createHash('sha256').update(existing).digest();
        return cachedFileSecret;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
    cachedFileSecret = crypto.createHash('sha256').update(generated).digest();
    return cachedFileSecret;
  } catch {
    cachedFileSecret = crypto.randomBytes(32);
    return cachedFileSecret;
  }
}

function getDataDir(): string {
  return path.resolve(process.env.DATA_DIR?.trim() || path.join(process.cwd(), 'data'));
}

function getUsersFilePath(): string {
  return path.join(getDataDir(), 'users.json');
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPasswordHash(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getEnvAdminConfig(): { username: string; password: string } | null {
  const password = (process.env.AUTH_ADMIN_PASSWORD || '').trim();
  if (!password || password === 'YOUR_ADMIN_PASSWORD' || password.length < 6) {
    return null;
  }
  const rawUser = normalizeUsername(process.env.AUTH_ADMIN_USERNAME || 'admin');
  const username = isValidUsername(rawUser) ? rawUser : 'admin';
  return { username, password };
}

function readStoredUsers(): StoredUser[] {
  const filePath = getUsersFilePath();
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredUser =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as StoredUser).id === 'string' &&
        typeof (item as StoredUser).username === 'string' &&
        typeof (item as StoredUser).passwordSalt === 'string' &&
        typeof (item as StoredUser).passwordHash === 'string',
    );
  } catch {
    return [];
  }
}

function writeStoredUsers(users: StoredUser[]): void {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const filePath = getUsersFilePath();
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(users, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function needsInitialSetup(): boolean {
  if (getEnvAdminConfig()) return false;
  return readStoredUsers().length === 0;
}

export function listAllUsers(): PublicUser[] {
  const stored = readStoredUsers();
  const envAdmin = getEnvAdminConfig();
  const result: PublicUser[] = [];

  if (envAdmin) {
    result.push({
      id: envAdmin.username,
      username: envAdmin.username,
      displayName: '管理员',
      role: 'admin',
      createdAt: 0,
      isEnvManaged: true,
    });
  }

  for (const user of stored) {
    if (envAdmin && user.username === envAdmin.username) continue;
    result.push(toPublicUser(user));
  }

  return result;
}

function getPasswordFingerprint(user: PublicUser): string {
  const envAdmin = getEnvAdminConfig();
  if (envAdmin && user.username === envAdmin.username) {
    return crypto.createHash('sha256').update(envAdmin.password).digest('hex').slice(0, 12);
  }
  const stored = readStoredUsers().find((u) => u.id === user.id);
  return stored ? stored.passwordHash.slice(0, 12) : '';
}

export function createInitialAdmin(
  rawUsername: string,
  displayName: string,
  password: string,
): { user?: PublicUser; error?: string } {
  if (!needsInitialSetup()) {
    return { error: '系统已完成初始化，请直接登录。' };
  }
  const username = normalizeUsername(rawUsername);
  if (!isValidUsername(username)) {
    return { error: '用户名需为 2–32 位小写字母、数字、下划线或连字符。' };
  }
  if (password.length < 6 || password.length > 128) {
    return { error: '密码长度需在 6–128 个字符之间。' };
  }
  const cleanDisplay = displayName.trim().slice(0, 32) || username;
  const { salt, hash } = hashPassword(password);
  const newUser: StoredUser = {
    id: username,
    username,
    displayName: cleanDisplay,
    role: 'admin',
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: Date.now(),
  };
  writeStoredUsers([newUser]);
  return { user: toPublicUser(newUser) };
}

export function createFriendUser(
  rawUsername: string,
  displayName: string,
  password: string,
  role: 'admin' | 'member' = 'member',
): { user?: PublicUser; error?: string } {
  const username = normalizeUsername(rawUsername);
  if (!isValidUsername(username)) {
    return { error: '账号 ID 需为 2–32 位小写字母、数字、下划线或连字符（将用作 R2 独立目录名）。' };
  }
  if (password.length < 6 || password.length > 128) {
    return { error: '密码长度需在 6–128 个字符之间。' };
  }

  const envAdmin = getEnvAdminConfig();
  if (envAdmin && envAdmin.username === username) {
    return { error: '该账号 ID 已被环境变量管理员占用。' };
  }

  const users = readStoredUsers();
  if (users.some((u) => u.username === username)) {
    return { error: '该账号 ID 已存在，请换一个名称。' };
  }
  if (users.length >= 100) {
    return { error: '当前账号数量已达上限（100）。' };
  }

  const cleanDisplay = displayName.trim().slice(0, 32) || username;
  const { salt, hash } = hashPassword(password);
  const created: StoredUser = {
    id: username,
    username,
    displayName: cleanDisplay,
    role: role === 'admin' ? 'admin' : 'member',
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: Date.now(),
  };

  writeStoredUsers([...users, created]);
  return { user: toPublicUser(created) };
}

export function updateUserPassword(
  userId: string,
  newPassword: string,
): { ok: boolean; error?: string } {
  if (newPassword.length < 6 || newPassword.length > 128) {
    return { ok: false, error: '新密码长度需在 6–128 个字符之间。' };
  }
  const envAdmin = getEnvAdminConfig();
  if (envAdmin && envAdmin.username === userId) {
    return { ok: false, error: '环境变量管理员密码请在服务端环境变量中修改。' };
  }

  const users = readStoredUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) {
    return { ok: false, error: '未找到指定账号。' };
  }
  const { salt, hash } = hashPassword(newPassword);
  users[idx] = {
    ...users[idx],
    passwordSalt: salt,
    passwordHash: hash,
  };
  writeStoredUsers(users);
  return { ok: true };
}

export function deleteUserById(
  userId: string,
  actingAdminId: string,
): { ok: boolean; error?: string } {
  if (userId === actingAdminId) {
    return { ok: false, error: '不能删除当前正在登录的管理员账号。' };
  }
  const envAdmin = getEnvAdminConfig();
  if (envAdmin && envAdmin.username === userId) {
    return { ok: false, error: '不能删除由环境变量托管的管理员账号。' };
  }

  const users = readStoredUsers();
  const next = users.filter((u) => u.id !== userId);
  if (next.length === users.length) {
    return { ok: false, error: '未找到指定账号。' };
  }
  writeStoredUsers(next);
  return { ok: true };
}

export function authenticateCredentials(
  rawUsername: string,
  password: string,
): PublicUser | null {
  const trimmedInput = rawUsername.trim();
  const username = normalizeUsername(trimmedInput);
  if (!username || !password) return null;

  const envAdmin = getEnvAdminConfig();
  if (envAdmin && (envAdmin.username === username || trimmedInput === '管理员')) {
    if (timingSafeStringEqual(password, envAdmin.password)) {
      return {
        id: envAdmin.username,
        username: envAdmin.username,
        displayName: '管理员',
        role: 'admin',
        createdAt: 0,
        isEnvManaged: true,
      };
    }
    if (envAdmin.username === username) return null;
  }

  const allStored = readStoredUsers();
  let stored = allStored.find((u) => u.username === username);
  if (!stored) {
    const byDisplayName = allStored.filter(
      (u) => u.displayName.trim().toLowerCase() === username,
    );
    if (byDisplayName.length === 1) {
      stored = byDisplayName[0];
    }
  }
  if (!stored) return null;
  if (!verifyPasswordHash(password, stored.passwordSalt, stored.passwordHash)) {
    return null;
  }
  return toPublicUser(stored);
}

interface SessionPayload {
  sub: string;
  role: 'admin' | 'member';
  fp: string;
  iat: number;
  exp: number;
}

export function createSessionToken(user: PublicUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: user.id,
    role: user.role,
    fp: getPasswordFingerprint(user),
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string): PublicUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;

  let payload: SessionPayload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionPayload;
  } catch {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.sub !== 'string' || !payload.sub) return null;

  const user = listAllUsers().find((u) => u.id === payload.sub);
  if (!user) return null;

  const currentFp = getPasswordFingerprint(user);
  if (!currentFp || !timingSafeStringEqual(payload.fp || '', currentFp)) {
    return null;
  }

  return user;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isRequestHttps(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isRequestHttps(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    'HttpOnly',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isRequestHttps(req);
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'Max-Age=0', 'HttpOnly'];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractRequestAuth(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function isOriginSafeForMutation(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : '') ||
      req.headers.host ||
      ''
    ).toLowerCase();
    return Boolean(expectedHost) && originHost === expectedHost;
  } catch {
    return false;
  }
}

export function getAuthenticatedUser(req: Request): PublicUser | null {
  const { token } = extractRequestAuth(req);
  if (!token) return null;
  return verifySessionToken(token);
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const { token, viaCookie } = extractRequestAuth(req);
  if (!token) {
    res.status(401).json({ error: '请先登录账号后再使用此功能。', code: 'AUTH_REQUIRED' });
    return;
  }

  if (
    viaCookie &&
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    req.method !== 'OPTIONS' &&
    !isOriginSafeForMutation(req)
  ) {
    res.status(403).json({ error: '非法跨站请求，请刷新页面后重试。' });
    return;
  }

  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: '登录已过期，请重新登录。', code: 'AUTH_REQUIRED' });
    return;
  }

  req.user = user;
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: '仅管理员可执行此操作。' });
      return;
    }
    next();
  });
}

// Lightweight login brute-force protection (login attempts only, NOT image generation quotas)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 10;

export function checkLoginRateLimit(ip: string, username: string): { allowed: boolean; retrySec?: number } {
  const now = Date.now();
  const key = `${ip}|${normalizeUsername(username)}`;
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true };
  }
  if (entry.count >= MAX_LOGIN_FAILURES) {
    return { allowed: false, retrySec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

export function recordLoginFailure(ip: string, username: string): void {
  const now = Date.now();
  const key = `${ip}|${normalizeUsername(username)}`;
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(ip: string, username: string): void {
  loginAttempts.delete(`${ip}|${normalizeUsername(username)}`);
}
