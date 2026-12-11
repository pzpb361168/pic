let memorySessionToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setMemorySessionToken(token: string | null): void {
  memorySessionToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (memorySessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memorySessionToken}`);
  }

  const response = await fetch(input, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && !input.startsWith('/api/auth/')) {
    memorySessionToken = null;
    unauthorizedHandler?.();
  }

  return response;
}
