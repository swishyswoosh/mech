export class RemoteRequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export interface RemoteRequestTransport {
  fetch: typeof fetch;
  base: string;
  csrf: string;
}
export async function remoteRequest<T>(
  transport: RemoteRequestTransport,
  path: string,
  method = 'GET',
  body?: unknown,
  extra?: HeadersInit,
): Promise<T> {
  const response = await transport.fetch(new URL(path, transport.base), {
    method,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(method !== 'GET' ? { 'X-CSRF-Token': transport.csrf } : {}),
      ...extra,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(path === 'ui/release' ? { keepalive: true } : {}),
  });
  const value = await response.json();
  if (!response.ok)
    throw new RemoteRequestError(
      response.status,
      value.error?.message ?? value.message ?? `Service request failed (${response.status})`,
    );
  return value as T;
}
