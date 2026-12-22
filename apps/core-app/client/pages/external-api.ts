export async function call<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  const base = location.pathname.split(/\/(?:settings|designer)(?:\/|$)/)[0];
  const res = await fetch(base + '/api/externalSources/' + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Core-Explorer': '1' },
    ...(signal ? { signal } : {}),
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const value = (await res.json()) as { data: T; error?: unknown };
  if (!res.ok)
    throw new Error(
      typeof value.error === 'string'
        ? value.error
        : '请使用 Core 超级管理员账号登录',
    );
  return value.data;
}
