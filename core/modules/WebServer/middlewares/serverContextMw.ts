import { Next } from 'koa';
import { CtxWithSession } from '../ctxTypes';
import { runWithServer, txGlobal } from '@core/multiServer/context';
import type ServerInstance from '@core/multiServer/ServerInstance';

const extractSlugFromPath = (pathname: string): string | undefined => {
    const match = /^\/s\/([a-z0-9][a-z0-9_-]{0,31})(?:\/|$)/i.exec(pathname);
    return match ? match[1].toLowerCase() : undefined;
};

/**
 * Middleware that resolves the target ServerInstance for each HTTP request
 * and binds it into AsyncLocalStorage for downstream middlewares and route handlers.
 */
export default async function serverContextMw(ctx: CtxWithSession, next: Next) {
    const sm = txGlobal.serverManager;
    if (!sm) {
        return next();
    }

    let resolved: ServerInstance | undefined;
    let explicitSlug: string | undefined;

    // 1. NUI / WebPipe / Lua Auth Header Token
    const headerToken = ctx.headers['x-txadmin-token'];
    if (typeof headerToken === 'string' && headerToken.length) {
        resolved = sm.getByToken(headerToken);
    }

    // 2. Intercom / checkJoin POST Body Token
    const bodyToken = (ctx.request.body as any)?.txAdminToken;
    if (!resolved && typeof bodyToken === 'string' && bodyToken.length) {
        resolved = sm.getByToken(bodyToken);
    }

    // 3. Explicit X-TxAdmin-Server header (React frontend API calls)
    const headerServer = ctx.headers['x-txadmin-server'];
    if (!resolved && typeof headerServer === 'string' && headerServer.trim()) {
        explicitSlug = headerServer.trim().toLowerCase();
        resolved = sm.getBySlug(explicitSlug);
    }

    // 4. Explicit ?server=<slug> query param (legacy iframes, downloads)
    if (!resolved && typeof ctx.query?.server === 'string' && ctx.query.server.trim()) {
        explicitSlug = ctx.query.server.trim().toLowerCase();
        resolved = sm.getBySlug(explicitSlug);
    }

    // 5. URL path /s/<slug>/...
    if (!resolved) {
        const pathSlug = extractSlugFromPath(ctx.path);
        if (pathSlug) {
            explicitSlug = pathSlug;
            resolved = sm.getBySlug(pathSlug);
        }
    }

    // 6. Referer /s/<slug>/... or ?server=<slug> fallback (e.g. legacy iframe API calls)
    if (!resolved && typeof ctx.headers.referer === 'string') {
        try {
            const refUrl = new URL(ctx.headers.referer);
            const refQuerySlug = refUrl.searchParams.get('server')?.trim().toLowerCase();
            const refSlug = refQuerySlug || extractSlugFromPath(refUrl.pathname);
            if (refSlug) {
                resolved = sm.getBySlug(refSlug);
                if (resolved) explicitSlug = refSlug;
            }
        } catch {}
    }

    ctx.state.explicitServerSlug = explicitSlug;
    ctx.state.serverInstance = resolved ?? sm.getDefaultServer();

    if (ctx.state.serverInstance) {
        return runWithServer(ctx.state.serverInstance, () => next());
    }
    return next();
}
