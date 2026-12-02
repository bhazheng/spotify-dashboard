import type { Handle } from '@sveltejs/kit';

const DEV_BACKEND_ORIGIN = 'http://127.0.0.1:8787';

function buildForwardHeaders(event: Parameters<Handle>[0]['event']): Headers {
  const headers = new Headers(event.request.headers);
  headers.delete('host');
  headers.set('X-Forwarded-Host', event.url.host);
  headers.set('X-Forwarded-Proto', event.url.protocol.replace(/:$/, ''));
  return headers;
}

function cloneProxyResponse(upstream: Response): Response {
  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (key.toLowerCase() !== 'set-cookie') {
      responseHeaders.append(key, value);
    }
  });
  const getSetCookie = (upstream.headers as Headers & { getSetCookie?: () => string[] })
    .getSetCookie;
  if (typeof getSetCookie === 'function') {
    for (const cookie of getSetCookie.call(upstream.headers)) {
      responseHeaders.append('set-cookie', cookie);
    }
  } else {
    const single = upstream.headers.get('set-cookie');
    if (single) responseHeaders.append('set-cookie', single);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}

export const handle: Handle = async ({ event, resolve }) => {
  if (!event.url.pathname.startsWith('/api/')) {
    return resolve(event);
  }

  const headers = buildForwardHeaders(event);
  const method = event.request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && event.request.body !== null;
  const body = hasBody ? await event.request.arrayBuffer() : undefined;

  const backend = event.platform?.env?.BACKEND;
  if (backend) {
    // Explicitly pass redirect: 'manual' so 302 OAuth redirects reach the browser
    const forwardReq = new Request(event.request.url, {
      method,
      headers,
      body,
      redirect: 'manual'
    });
    const upstream = (await backend.fetch(
      forwardReq as unknown as Parameters<typeof backend.fetch>[0]
    )) as unknown as Response;
    return cloneProxyResponse(upstream);
  }

  const targetUrl = new URL(event.url.pathname + event.url.search, DEV_BACKEND_ORIGIN);

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method,
      headers,
      body,
      redirect: 'manual'
    });

    return cloneProxyResponse(upstream);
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
