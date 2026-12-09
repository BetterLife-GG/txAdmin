const modulename = 'WebServer:BlRuncode';
import fs from 'node:fs';
import path from 'node:path';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import type { BridgeAdminContext } from '@modules/FxBridge';

const ALLOWED_ASSETS: Record<string, string> = {
    'index.html': 'text/html; charset=utf-8',
    'style.css': 'text/css; charset=utf-8',
    'script.js': 'application/javascript; charset=utf-8',
    'natives.json': 'application/json; charset=utf-8',
};

const nuiDirCache = new Map<string, string>();

function escapeAttr(val: string): string {
    return val
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function getAdminCtx(ctx: AuthedCtx): BridgeAdminContext {
    return {
        adminName: ctx.admin.name,
        discordId: ctx.admin.discordId,
    };
}

function hasRuncodeAccess(ctx: AuthedCtx): boolean {
    return ctx.admin.isMaster || ctx.admin.hasPermission('all_permissions');
}

function failBridge(ctx: AuthedCtx, err: unknown) {
    return ctx.send({
        ok: false,
        error: (err as Error)?.message || 'Brak połączenia z serwerem gry.',
    });
}

function findRuncodeNuiRecursive(baseDir: string, depth = 0): string | null {
    if (depth > 3 || !baseDir || !fs.existsSync(baseDir)) return null;
    const direct = path.join(baseDir, 'bl-runcode', 'nui', 'index.html');
    if (fs.existsSync(direct)) {
        return path.join(baseDir, 'bl-runcode', 'nui');
    }
    let entries: fs.Dirent[] = [];
    try {
        entries = fs.readdirSync(baseDir, { withFileTypes: true });
    } catch {
        return null;
    }
    for (const ent of entries) {
        if (!ent.isDirectory()) continue;
        if (ent.name === 'node_modules' || ent.name.startsWith('.')) continue;
        const found = findRuncodeNuiRecursive(path.join(baseDir, ent.name), depth + 1);
        if (found) return found;
    }
    return null;
}

function resolveRuncodeNuiDir(): string | null {
    const dataPath = txConfig?.server?.dataPath || '';
    if (nuiDirCache.has(dataPath)) {
        const cached = nuiDirCache.get(dataPath)!;
        if (fs.existsSync(path.join(cached, 'index.html'))) return cached;
        nuiDirCache.delete(dataPath);
    }

    const candidates = [
        dataPath ? path.join(dataPath, 'resources') : '',
        path.join(process.cwd(), 'resources'),
    ].filter(Boolean);

    for (const root of candidates) {
        const found = findRuncodeNuiRecursive(root, 0);
        if (found) {
            nuiDirCache.set(dataPath, found);
            return found;
        }
    }
    return null;
}

export async function blRuncode_uiAsset(ctx: AuthedCtx) {
    if (!hasRuncodeAccess(ctx)) {
        ctx.status = 403;
        ctx.type = 'text/html; charset=utf-8';
        return ctx.body = '<html><body style="background:#0c101b;color:#f87171;font-family:sans-serif;padding:24px;">Brak uprawnień (wymagane all_permissions / Master).</body></html>';
    }

    const fileName = String(ctx.params?.file || 'index.html').trim();
    const mimeType = ALLOWED_ASSETS[fileName];
    if (!mimeType) {
        ctx.status = 404;
        return ctx.send({ error: 'Not found' });
    }

    const nuiDir = resolveRuncodeNuiDir();
    if (!nuiDir) {
        ctx.status = 404;
        ctx.type = 'text/html; charset=utf-8';
        return ctx.body = '<html><body style="background:#0c101b;color:#fbbf24;font-family:sans-serif;padding:24px;">Nie znaleziono zasobu bl-runcode/nui w folderze resources serwera.</body></html>';
    }

    const resolvedDir = path.resolve(nuiDir);
    const fullPath = path.resolve(resolvedDir, fileName);
    if (!fullPath.startsWith(resolvedDir + path.sep) || !fs.existsSync(fullPath)) {
        ctx.status = 404;
        return ctx.send({ error: 'Asset not found' });
    }

    ctx.type = mimeType;
    ctx.set('Cache-Control', 'no-cache');
    let body = fs.readFileSync(fullPath, 'utf8');
    if (fileName === 'index.html') {
        const csrf = escapeAttr(String(ctx.admin.csrfToken || ''));
        const slug = escapeAttr(String(ctx.state?.explicitServerSlug || (ctx.query as any)?.server || 'default'));
        const metaInject = `<meta name="bl-csrf" content="${csrf}"><meta name="bl-server" content="${slug}">`;
        body = body.includes('<head>') ? body.replace('<head>', `<head>\n    ${metaInject}`) : `${metaInject}\n${body}`;
    }
    ctx.body = body;
}

export async function blRuncode_snippets(ctx: AuthedCtx) {
    if (!hasRuncodeAccess(ctx)) {
        return ctx.send({ ok: false, snippets: [], error: 'Brak uprawnień do Runcode.' });
    }
    try {
        const res = await txCore.fxBridge.callBridge('runcode.snippets', {}, getAdminCtx(ctx), 10000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blRuncode_saveSnippet(ctx: AuthedCtx) {
    if (!hasRuncodeAccess(ctx)) {
        return ctx.send({ ok: false, success: false, message: 'Brak uprawnień do Runcode.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('runcode.saveSnippet', body, getAdminCtx(ctx), 10000);
        if (res?.success) {
            ctx.admin.logAction(`Saved runcode snippet '${body.name}' (${body.env || 'client'})`);
        }
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blRuncode_deleteSnippet(ctx: AuthedCtx) {
    if (!hasRuncodeAccess(ctx)) {
        return ctx.send({ ok: false, success: false, message: 'Brak uprawnień do Runcode.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('runcode.deleteSnippet', body, getAdminCtx(ctx), 10000);
        if (res?.success) {
            ctx.admin.logAction(`Deleted runcode snippet '${body.id}'`);
        }
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blRuncode_execute(ctx: AuthedCtx) {
    if (!hasRuncodeAccess(ctx)) {
        return ctx.send({ ok: false, error: 'Wymagane uprawnienia Master / all_permissions do wykonywania Lua.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    const code = String(body.code || '').trim();
    if (!code) {
        return ctx.send({ ok: false, error: 'Kod Lua nie może być pusty.' });
    }
    if (code.length > 32_768) {
        return ctx.send({ ok: false, error: 'Kod Lua przekracza maksymalny limit 32 KB.' });
    }
    const target = String(body.target || 'server').slice(0, 32);
    const execId = String(body.execId || `tx_rc_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `tx_rc_${Date.now()}`;

    ctx.admin.logAction(`Executed remote Lua on target '${target}' via bl-runcode (${code.slice(0, 80)})`);

    try {
        const res = await txCore.fxBridge.callBridge(
            'runcode.execute',
            { execId, target, code },
            getAdminCtx(ctx),
            15000
        );
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blRuncode_poll(ctx: AuthedCtx) {
    if (!hasRuncodeAccess(ctx)) {
        return ctx.send({ ok: false, error: 'Brak uprawnień.' });
    }
    const q = (ctx.query || {}) as Record<string, any>;
    const execId = String(q.execId || '');
    const offset = Number(q.offset) || 0;
    try {
        const res = await txCore.fxBridge.callBridge('runcode.poll', { execId, offset }, getAdminCtx(ctx), 10000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}
