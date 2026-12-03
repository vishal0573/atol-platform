import { net, protocol, session } from 'electron';
import log from 'electron-log/main';
import { existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP_HOST, APP_SCHEME, buildCsp, safeRelativePath } from './security';

/** Must run before app 'ready'. */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ]);
}

interface ProtocolOptions {
  root: string;
  apiBaseUrl: string;
  connectOrigins: string[];
}

const PROXIED = ['/api/', '/socket.io/'];

/**
 * Serves the bundled web build at atol://app/ (SPA fallback to index.html) and proxies /api/* to the
 * channel API (so the web build keeps its relative `/api/v1` base and needs no CORS). Files are only
 * ever read from inside `root`.
 */
export function registerAppProtocol(opts: ProtocolOptions): void {
  const csp = buildCsp({ connectOrigins: opts.connectOrigins });
  const secure = (res: Response): Response => {
    res.headers.set('Content-Security-Policy', csp);
    res.headers.set('X-Content-Type-Options', 'nosniff');
    return res;
  };

  protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    if (url.host !== APP_HOST) return new Response('Not found', { status: 404 });

    if (PROXIED.some((p) => url.pathname.startsWith(p))) {
      const target = new URL(url.pathname + url.search, opts.apiBaseUrl);
      try {
        return await net.fetch(target.toString(), {
          method: request.method,
          headers: request.headers,
          body: request.body,
          // @ts-expect-error duplex is required by undici for streamed bodies
          duplex: 'half',
          credentials: 'include',
          bypassCustomProtocolHandlers: true,
        });
      } catch (err) {
        log.warn('api proxy failed', String(err));
        return new Response('Bad gateway', { status: 502 });
      }
    }

    const rel = safeRelativePath(url.pathname);
    if (rel === null) return new Response('Bad request', { status: 400 });
    let file = join(opts.root, rel);
    const isFile = existsSync(file) && statSync(file).isFile();
    if (!isFile) {
      // A missing asset must 404; only extension-less routes fall back to the SPA shell.
      if (extname(rel)) return new Response('Not found', { status: 404 });
      file = join(opts.root, 'index.html');
    }
    const res = await net.fetch(pathToFileURL(file).toString(), {
      bypassCustomProtocolHandlers: true,
    });
    const type = res.headers.get('content-type');
    return secure(
      new Response(res.body, {
        status: res.status,
        headers: type ? { 'content-type': type } : {},
      }),
    );
  });
}

/** CSP for remote mode (dev server / hosted portal): injected on responses for the window session. */
export function applyRemoteCsp(connectOrigins: string[], dev: boolean): void {
  const csp = buildCsp({ connectOrigins, dev });
  session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
    if (details.resourceType !== 'mainFrame' && details.resourceType !== 'subFrame') return cb({});
    cb({
      responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [csp] },
    });
  });
}
