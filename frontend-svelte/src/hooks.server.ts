import { dev } from '$app/environment';
import type { Handle } from '@sveltejs/kit';

const DEV_BACKEND_ORIGIN = 'http://127.0.0.1:8787';

function buildForwardHeaders(event: Parameters<Handle>[0]['event']): Headers {
  const headers = new Headers(event.request.headers);
  headers.delete('host');
  headers.set('X-Forwarded-Host', event.url.host);
  headers.set('X-Forwarded-Proto', event.url.protocol.replace(/:$/, ''));
  return headers;
}

const STRIPPED_RESPONSE_HEADERS = new Set([
  'set-cookie',
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection'
]);

function cloneProxyResponse(upstream: Response): Response {
  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!STRIPPED_RESPONSE_HEADERS.has(key.toLowerCase())) {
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

  // In production Cloudflare Workers, route through the BACKEND Service Binding.
  // In local `vite dev`, always proxy directly to DEV_BACKEND_ORIGIN (`127.0.0.1:8787`)
  // so adapter-cloudflare's local Miniflare platformProxy registry cannot hijack or fail `/api/*`.
  const backend = !dev ? event.platform?.env?.BACKEND : undefined;
  if (backend) {
    // Explicitly pass redirect: 'manual' so 302 OAuth redirects reach the browser
    const forwardReq = new Request(event.request.url, {
      method,
      headers,
      body,
      redirect: 'manual'
    });
    try {
      const upstream = (await backend.fetch(
        forwardReq as unknown as Parameters<typeof backend.fetch>[0]
      )) as unknown as Response;
      return cloneProxyResponse(upstream);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Service binding request failed';
      return new Response(
        JSON.stringify({
          error: 'Backend Service Binding Error',
          message
        }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
  }

  const targetUrl = new URL(event.url.pathname + event.url.search, DEV_BACKEND_ORIGIN);
  headers.delete('accept-encoding');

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
