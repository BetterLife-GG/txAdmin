const modulename = 'WebServer:MultiServer';
import consoleFactory from '@lib/console';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { txGlobal } from '@core/multiServer/context';
import type { CreateServerReq, UpdateServerReq } from '@shared/multiServerTypes';

const console = consoleFactory(modulename);

/**
 * GET /servers - List accessible servers (and importable profiles for managers)
 */
export async function listServers(ctx: AuthedCtx) {
    const canManage = ctx.admin.hasPermission('manage.servers');
    const servers = txGlobal.serverManager.getServerSummaries(ctx.admin);
    const availableProfiles = canManage
        ? txGlobal.serverManager.listAvailableProfilesToImport()
        : [];
    return ctx.send({
        servers,
        availableProfiles,
    });
}

/**
 * POST /servers - Create or import a server instance
 */
export async function createServer(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('manage.servers', modulename)) {
        return ctx.send({ error: 'You do not have permission to create servers.' });
    }

    const body = (ctx.request.body ?? {}) as Partial<CreateServerReq>;
    if (typeof body.slug !== 'string' || typeof body.name !== 'string') {
        return ctx.send({ error: 'Missing required fields: slug and name.' });
    }

    try {
        const created = await txGlobal.serverManager.createServer({
            slug: body.slug,
            name: body.name,
            dbMode: body.dbMode === 'isolated' ? 'isolated' : 'shared',
            customFxsPath: typeof body.customFxsPath === 'string' && body.customFxsPath.trim() ? body.customFxsPath.trim() : undefined,
            importProfileName: typeof body.importProfileName === 'string' && body.importProfileName.trim() ? body.importProfileName.trim() : undefined,
        });
        ctx.admin.logAction(`Created server '${created.slug}' (${created.name}).`);
        return ctx.send({
            success: true,
            server: created.getSummary(),
        });
    } catch (error) {
        return ctx.send({
            error: (error as Error).message,
        });
    }
}

/**
 * POST /servers/:slug/update - Update server metadata, dbMode, or customFxsPath
 */
export async function updateServer(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('manage.servers', modulename)) {
        return ctx.send({ error: 'You do not have permission to edit servers.' });
    }

    const slug = ctx.params?.slug;
    if (typeof slug !== 'string' || !slug) {
        return ctx.send({ error: 'Invalid server slug.' });
    }

    const body = (ctx.request.body ?? {}) as UpdateServerReq;
    try {
        const updated = await txGlobal.serverManager.updateServer(slug, body);
        ctx.admin.logAction(`Updated server '${slug}'.`);
        return ctx.send({
            success: true,
            server: updated.getSummary(),
        });
    } catch (error) {
        return ctx.send({
            error: (error as Error).message,
        });
    }
}

/**
 * POST /servers/:slug/delete - Remove a server instance
 */
export async function deleteServer(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('manage.servers', modulename)) {
        return ctx.send({ error: 'You do not have permission to delete servers.' });
    }

    const slug = ctx.params?.slug;
    if (typeof slug !== 'string' || !slug) {
        return ctx.send({ error: 'Invalid server slug.' });
    }

    const deleteFiles = Boolean((ctx.request.body as any)?.deleteFiles);
    try {
        await txGlobal.serverManager.deleteServer(slug, deleteFiles);
        ctx.admin.logAction(`Deleted server '${slug}' (deleteFiles=${deleteFiles}).`);
        return ctx.send({
            success: true,
            servers: txGlobal.serverManager.getServerSummaries(ctx.admin),
        });
    } catch (error) {
        return ctx.send({
            error: (error as Error).message,
        });
    }
}
