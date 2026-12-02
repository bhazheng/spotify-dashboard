import type { Handle } from '@sveltejs/kit';

const DEV_BACKEND_ORIGIN = 'http://127.0.0.1:8787';

export const handle: Handle = async ({ event, resolve }) => {
  if (!event.url.pathname.startsWith('/api/')) {
    return resolve(event);
  }

  const backend = event.platform?.env?.BACKEND;
  if (backend) {
    return backend.fetch(
      event.request as unknown as Parameters<typeof backend.fetch>[0]
    ) as unknown as Promise<Response>;
  }

  const targetUrl = new URL(event.url.pathname + event.url.search, DEV_BACKEND_ORIGIN);
  const headers = new Headers(event.request.headers);
  headers.delete('host');

  const method = event.request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && event.request.body !== null;
  const body = hasBody ? await event.request.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method,
      headers,
      body,
      redirect: 'manual'
    });

    const responseHeaders = new Headers(upstream.headers);
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Backend worker unavailable';
    return new Response(
      JSON.stringify({
        error: 'Backend Unavailable',
        message: `Failed to reach local backend worker at ${DEV_BACKEND_ORIGIN}: ${message}`
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
};
