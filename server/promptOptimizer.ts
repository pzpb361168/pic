import { GoogleGenAI, Type } from '@google/genai';
import net from 'node:net';

export type PromptOptimizeMode = 'generate' | 'edit';

export interface PromptOptimizeInput {
  prompt: string;
  mode?: PromptOptimizeMode;
  styleLabel?: string;
  styleSuffix?: string;
  aspectRatio?: string;
  referenceCount?: number;
}

export interface PromptOptimizeResult {
  optimizedPrompt: string;
  highlights: string[];
  provider: 'openai' | 'gemini';
  providerLabel: string;
  model: string;
}

export interface PromptOptimizerStatus {
  configured: boolean;
  provider: 'openai' | 'gemini' | null;
  providerLabel: string | null;
  model: string | null;
  error?: string;
}

export class PromptOptimizerError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 502, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const MODEL_PATTERN = /^[a-zA-Z0-9._:/-]{1,64}$/;
const DEFAULT_OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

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
    if (a === 10 || a === 127 || a === 0) return true;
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

function normalizeChatCompletionsUrl(rawUrl: string): { url: string | null; error?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { url: null, error: 'PROMPT_LLM_API_URL 必须使用 http 或 https 协议。' };
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return { url: null, error: 'PROMPT_LLM_API_URL 不能指向本地或内网保留地址。' };
    }

    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (/\/chat\/completions$/i.test(cleanPath)) {
      parsed.pathname = cleanPath;
    } else if (/\/images\/generations$/i.test(cleanPath)) {
      parsed.pathname = cleanPath.replace(/\/images\/generations$/i, '/chat/completions');
    } else if (/\/v1$/i.test(cleanPath)) {
      parsed.pathname = `${cleanPath}/chat/completions`;
    } else if (!cleanPath || cleanPath === '') {
      parsed.pathname = '/v1/chat/completions';
    }

    return { url: parsed.toString() };
  } catch {
    return { url: null, error: 'PROMPT_LLM_API_URL 格式无效，请填写完整的 URL。' };
  }
}

interface ResolvedOpenAiConfig {
  configured: boolean;
  url: string | null;
  key: string | null;
  model: string;
  error?: string;
}

function getOpenAiOptimizerConfig(): ResolvedOpenAiConfig {
  const rawUrl = (process.env.PROMPT_LLM_API_URL || '').trim();
  const rawKey = (process.env.PROMPT_LLM_API_KEY || '').trim();
  const rawImageKey = (process.env.IMAGE_API_KEY || '').trim();
  const rawModel = (process.env.PROMPT_LLM_MODEL || DEFAULT_OPENAI_MODEL).trim();
  const model = MODEL_PATTERN.test(rawModel) ? rawModel : DEFAULT_OPENAI_MODEL;

  const hasExplicitUrl = Boolean(rawUrl && rawUrl !== 'YOUR_PROMPT_LLM_API_URL');
  const hasExplicitKey = Boolean(rawKey && rawKey !== 'YOUR_PROMPT_LLM_API_KEY');
  const fallbackImageKey =
    rawImageKey && rawImageKey !== 'YOUR_IMAGE_API_KEY' ? rawImageKey : '';

  if (!hasExplicitUrl && !hasExplicitKey) {
    return { configured: false, url: null, key: null, model };
  }

  const key = hasExplicitKey ? rawKey : fallbackImageKey;
  if (!key) {
    return {
      configured: false,
      url: null,
      key: null,
      model,
      error: '已配置 PROMPT_LLM_API_URL，但缺少 PROMPT_LLM_API_KEY（或同源 IMAGE_API_KEY）。',
    };
  }

  const targetRawUrl = hasExplicitUrl ? rawUrl : DEFAULT_OPENAI_URL;
  const checked = normalizeChatCompletionsUrl(targetRawUrl);
  if (!checked.url) {
    return {
      configured: false,
      url: null,
      key: null,
      model,
      error: checked.error || 'PROMPT_LLM_API_URL 无效。',
    };
  }

  return {
    configured: true,
    url: checked.url,
    key,
    model,
  };
}

function getGeminiApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

export function getPromptOptimizerStatus(): PromptOptimizerStatus {
  const openAi = getOpenAiOptimizerConfig();
  if (openAi.configured) {
    return {
      configured: true,
      provider: 'openai',
      providerLabel: 'OpenAI 兼容模型',
      model: openAi.model,
    };
  }

  const geminiKey = getGeminiApiKey();
  if (geminiKey) {
    return {
      configured: true,
      provider: 'gemini',
      providerLabel: 'Gemini 语言模型',
      model: DEFAULT_GEMINI_MODEL,
    };
  }

  return {
    configured: false,
    provider: null,
    providerLabel: null,
    model: null,
    error:
      openAi.error ||
      '尚未配置语言大模型密钥。请在环境变量中设置 PROMPT_LLM_API_KEY（及可选 PROMPT_LLM_API_URL）或 GEMINI_API_KEY。',
  };
}

const GENERATE_SYSTEM_INSTRUCTION = `你是一名资深视觉艺术总监与 AI 生图提示词专家，擅长把用户的简短灵感扩写为结构清晰、画面感极强、可直接用于高质量图像生成模型的专业提示词。

优化准则：
1. 严格保留用户的核心主体、动作意图与原始语言（用户用中文就输出精炼高水准中文；用户用英文就输出专业英文）。
2. 如果用户选择了特定画风倾向，请将该画风的笔触、色彩、媒介质感自然融入画面描述中，而不是生硬堆砌标签。
3. 补全关键视觉维度：主体细节与神态姿态、前景/中景/背景空间层次、镜头景别与构图角度（贴合所给画布比例）、光源方向与光影冷暖对比、材质纹理与环境氛围。
4. 如果用户附加了参考图，切勿凭空编造与参考图冲突的人物外貌、服装或物品细节，应重点强调保持参考图特征一致，同时强化构图、光影、环境氛围与画质细节。
5. 画面提示词必须直接可用、紧凑凝练（中文约 80～200 字，英文约 50～120 词），不要包含“好的”“优化如下”等对话废话，不要添加无意义的“8k, masterpiece, best quality”堆砌词，也不要在画面中凭空加入文字水印。
6. 严格返回 JSON 对象，格式为：
{
  "optimizedPrompt": "可直接用于生图的完整优化提示词",
  "highlights": ["简短概括补全了哪些构图/光影/材质提升点（2到3条，每条不超过24字）"]
}`;

const EDIT_SYSTEM_INSTRUCTION = `你是一名资深商业修图师与 AI 图像编辑（图生图 / 局部重绘）提示词专家，擅长将用户简短的改图需求改写为指令精准、融合自然、不破坏原图结构的高质量改图提示词。

优化准则：
1. 严格保留用户的核心修改意图与原始语言（用户用中文就输出精准自然的中文指令；用户用英文就输出专业英文指令）。
2. 明确“改动范围”与“保持不变范围”：清晰指出图1中需要修改的目标区域或元素，并显式强调未提及的人物外貌、构图机位、姿态比例、背景结构与整体画风保持与图1一致，切勿把改图指令扩写成脱离原图的新场景。
3. 强化融合真实感：针对修改部分补全材质纹理、颜色层次、边缘过渡、环境光反射、投影方向与景深匹配，确保改动自然贴合图1原本的光影条件。
4. 尊重多图编号：图1始终是待修改主图；如果用户附加了参考图（编号依次为图2、图3等），请准确沿用或澄清图片编号对应关系，强调融合时的透视贴合、光影统一与细节一致，不要凭空捏造与参考图冲突的外观。
5. 改图指令必须直接可用、紧凑精准（中文约 60～180 字，英文约 40～110 词），不要包含“好的”“修改如下”等对话废话，不要堆砌无意义标签，也不要在画面中凭空加入文字水印。
6. 严格返回 JSON 对象，格式为：
{
  "optimizedPrompt": "可直接用于 AI 改图的完整优化指令",
  "highlights": ["简短概括优化了哪些局部指令/原图保持/光影融合要点（2到3条，每条不超过24字）"]
}`;

function getSystemInstruction(mode: PromptOptimizeMode): string {
  return mode === 'edit' ? EDIT_SYSTEM_INSTRUCTION : GENERATE_SYSTEM_INSTRUCTION;
}

function buildUserMessage(input: PromptOptimizeInput): string {
  if (input.mode === 'edit') {
    const lines: string[] = [`原始修改指令：${input.prompt}`];
    const refCount = input.referenceCount && input.referenceCount > 0 ? input.referenceCount : 0;

    if (refCount > 0) {
      const refLabels = Array.from({ length: refCount }, (_, idx) => `图${idx + 2}`).join('、');
      lines.push(
        `图片输入情况：共 ${refCount + 1} 张图。其中「图1」为待修改主图，另外附带 ${refCount} 张参考图（${refLabels}）。请准确维护编号语义，明确局部替换或风格参考的融合细节。`,
      );
    } else {
      lines.push(
        '图片输入情况：仅 1 张待修改主图（图1）。请在保持原图未改动区域高度一致的前提下，精准强化局部修改描述与光影融合细节。',
      );
    }

    lines.push('请输出严格符合要求的 JSON 对象。');
    return lines.join('\n');
  }

  const lines: string[] = [`原始提示词：${input.prompt}`];

  if (input.styleLabel && input.styleLabel !== '原样绘制') {
    lines.push(
      `当前所选画风倾向：${input.styleLabel}${input.styleSuffix ? `（风格参考：${input.styleSuffix}）` : ''}`,
    );
  } else {
    lines.push('当前所选画风倾向：原样绘制（忠实于用户原文的自然视觉风格）');
  }

  if (input.aspectRatio) {
    lines.push(`当前画布比例：${input.aspectRatio}`);
  }

  if (input.referenceCount && input.referenceCount > 0) {
    lines.push(
      `参考图情况：用户已上传 ${input.referenceCount} 张参考图，请在优化提示词时尊重参考图的主体一致性，避免虚构冲突外观。`,
    );
  }

  lines.push('请输出严格符合要求的 JSON 对象。');
  return lines.join('\n');
}

function cleanPromptText(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json|text|markdown)?\s*/i, '')
    .replace(/\s*```$/, '')
    .replace(/^[「“"']|[」”"']$/g, '')
    .trim();
}

function parseOptimizerResponse(rawText: string): { optimizedPrompt: string; highlights: string[] } {
  const trimmed = rawText.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const tryParseJson = (candidate: string): { optimizedPrompt?: unknown; highlights?: unknown } | null => {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as { optimizedPrompt?: unknown; highlights?: unknown };
      }
      return null;
    } catch {
      return null;
    }
  };

  let parsed = tryParseJson(withoutFence);
  if (!parsed) {
    const start = withoutFence.indexOf('{');
    const end = withoutFence.lastIndexOf('}');
    if (start !== -1 && end > start) {
      parsed = tryParseJson(withoutFence.slice(start, end + 1));
    }
  }

  if (parsed && typeof parsed.optimizedPrompt === 'string' && parsed.optimizedPrompt.trim()) {
    const optimizedPrompt = cleanPromptText(parsed.optimizedPrompt);
    const highlights = Array.isArray(parsed.highlights)
      ? parsed.highlights
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 60))
          .slice(0, 3)
      : [];
    return { optimizedPrompt, highlights };
  }

  // Graceful fallback if an OpenAI-compatible model returned plain text instead of JSON
  const fallback = cleanPromptText(withoutFence);
  if (fallback.length > 0 && !fallback.startsWith('{')) {
    return {
      optimizedPrompt: fallback,
      highlights: ['已补全画面构图、光影层次与材质细节'],
    };
  }

  throw new PromptOptimizerError('语言模型未返回可解析的优化结果，请稍后重试。', 502);
}

async function callOpenAiCompatibleOptimizer(
  config: ResolvedOpenAiConfig,
  systemInstruction: string,
  userMessage: string,
): Promise<PromptOptimizeResult> {
  const makeRequest = async (useJsonMode: boolean) => {
    const payload: Record<string, unknown> = {
      model: config.model,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.7,
    };
    if (useJsonMode) {
      payload.response_format = { type: 'json_object' };
    }

    return fetch(config.url!, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.key!}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45_000),
    });
  };

  try {
    let upstreamRes = await makeRequest(true);
    let rawBody = await upstreamRes.text();

    // Retry once without response_format if the gateway/model rejects json_object mode
    if (
      upstreamRes.status === 400 &&
      /response_format|json_object|unsupported/i.test(rawBody)
    ) {
      upstreamRes = await makeRequest(false);
      rawBody = await upstreamRes.text();
    }

    interface OpenAiChatResponse {
      choices?: Array<{
        message?: { content?: string | Array<{ type?: string; text?: string }> };
      }>;
      error?: { message?: string } | string;
    }

    let parsedBody: OpenAiChatResponse | null = null;
    try {
      parsedBody = JSON.parse(rawBody) as OpenAiChatResponse;
    } catch {
      parsedBody = null;
    }

    if (!upstreamRes.ok) {
      const upstreamMsg =
        typeof parsedBody?.error === 'string'
          ? parsedBody.error
          : parsedBody?.error?.message ||
            (rawBody ? rawBody.slice(0, 220) : `上游服务返回状态码 ${upstreamRes.status}`);
      throw new PromptOptimizerError(
        `语言模型优化失败：${upstreamMsg}`,
        upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502,
      );
    }

    const rawContent = parsedBody?.choices?.[0]?.message?.content;
    const contentText =
      typeof rawContent === 'string'
        ? rawContent
        : Array.isArray(rawContent)
          ? rawContent
              .map((part) => (typeof part?.text === 'string' ? part.text : ''))
              .join('\n')
          : '';

    if (!contentText.trim()) {
      throw new PromptOptimizerError('语言模型返回内容为空，请稍后重试。', 502);
    }

    const { optimizedPrompt, highlights } = parseOptimizerResponse(contentText);
    return {
      optimizedPrompt,
      highlights,
      provider: 'openai',
      providerLabel: 'OpenAI 兼容模型',
      model: config.model,
    };
  } catch (err: unknown) {
    if (err instanceof PromptOptimizerError) throw err;
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new PromptOptimizerError(
      isTimeout
        ? '提示词优化请求超时（超过 45 秒），请稍后重试。'
        : '无法连接到语言模型接口，请检查 PROMPT_LLM_API_URL 与网络连通性。',
      isTimeout ? 504 : 502,
    );
  }
}

async function callGeminiFallbackOptimizer(
  apiKey: string,
  systemInstruction: string,
  userMessage: string,
): Promise<PromptOptimizeResult> {
  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: userMessage,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            optimizedPrompt: {
              type: Type.STRING,
              description: '可直接用于高质量 AI 图像生成或局部改图的完整优化提示词',
            },
            highlights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 到 3 条简短优化亮点摘要',
            },
          },
          required: ['optimizedPrompt', 'highlights'],
        },
      },
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      throw new PromptOptimizerError('Gemini 未返回有效的优化结果，请稍后重试。', 502);
    }

    const { optimizedPrompt, highlights } = parseOptimizerResponse(text);
    return {
      optimizedPrompt,
      highlights,
      provider: 'gemini',
      providerLabel: 'Gemini',
      model: DEFAULT_GEMINI_MODEL,
    };
  } catch (err: unknown) {
    if (err instanceof PromptOptimizerError) throw err;
    const msg = err instanceof Error ? err.message : '未知错误';
    if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
      throw new PromptOptimizerError(
        'Gemini API 密钥无效或无权限，请检查 Settings > Secrets 中的 GEMINI_API_KEY。',
        403,
      );
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
      throw new PromptOptimizerError('语言模型请求频率受限，请稍后再试。', 429);
    }
    throw new PromptOptimizerError(`Gemini 提示词优化失败：${msg.slice(0, 180)}`, 502);
  }
}

export async function optimizeImagePrompt(
  input: PromptOptimizeInput,
): Promise<PromptOptimizeResult> {
  const mode: PromptOptimizeMode = input.mode === 'edit' ? 'edit' : 'generate';
  const systemInstruction = getSystemInstruction(mode);
  const userMessage = buildUserMessage({ ...input, mode });
  const openAi = getOpenAiOptimizerConfig();

  if (openAi.configured) {
    return callOpenAiCompatibleOptimizer(openAi, systemInstruction, userMessage);
  }

  const geminiKey = getGeminiApiKey();
  if (geminiKey) {
    return callGeminiFallbackOptimizer(geminiKey, systemInstruction, userMessage);
  }

  throw new PromptOptimizerError(
    openAi.error ||
      '尚未配置提示词优化语言模型，请在环境变量中配置 PROMPT_LLM_API_KEY（及可选 PROMPT_LLM_API_URL）或 GEMINI_API_KEY。',
    503,
    'OPTIMIZER_NOT_CONFIGURED',
  );
}
