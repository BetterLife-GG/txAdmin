const modulename = 'WebServer:MultiServer';
import consoleFactory from '@lib/console';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { txGlobal } from '@core/multiServer/context';
import { SERVER_SLUG_REGEX } from '@shared/multiServerTypes';
import { z } from 'zod';

const console = consoleFactory(modulename);

const createServerBodySchema = z.object({
    slug: z.string().trim().regex(SERVER_SLUG_REGEX, 'Invalid slug format.'),
    name: z.string().trim().min(1).max(64),
    dbMode: z.enum(['shared', 'isolated']).default('shared'),
    customFxsPath: z.string().trim().max(512).optional(),
    importProfileName: z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/i, 'Invalid profile name.').optional(),
});

const updateServerBodySchema = z.object({
    slug: z.string().trim().regex(SERVER_SLUG_REGEX, 'Invalid URL slug format.').optional(),
    name: z.string().trim().min(1).max(64).optional(),
    dbMode: z.enum(['shared', 'isolated']).optional(),
    customFxsPath: z.string().trim().max(512).nullable().optional(),
    autoStart: z.boolean().optional(),
});

const deleteServerBodySchema = z.object({
    deleteFiles: z.boolean().optional().default(false),
});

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

    const parsed = createServerBodySchema.safeParse(ctx.request.body ?? {});
    if (!parsed.success) {
        return ctx.send({ error: parsed.error.issues[0]?.message ?? 'Invalid create server payload.' });
    }
    const body = parsed.data;

    try {
        const created = await txGlobal.serverManager.createServer({
            slug: body.slug,
            name: body.name,
            dbMode: body.dbMode,
            customFxsPath: body.customFxsPath || undefined,
            importProfileName: body.importProfileName || undefined,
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
    if (typeof slug !== 'string' || !SERVER_SLUG_REGEX.test(slug)) {
        return ctx.send({ error: 'Invalid server slug.' });
    }

    const parsed = updateServerBodySchema.safeParse(ctx.request.body ?? {});
    if (!parsed.success) {
        return ctx.send({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
    }

    try {
        const updated = await txGlobal.serverManager.updateServer(slug, parsed.data);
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
    if (typeof slug !== 'string' || !SERVER_SLUG_REGEX.test(slug)) {
        return ctx.send({ error: 'Invalid server slug.' });
    }

    const parsed = deleteServerBodySchema.safeParse(ctx.request.body ?? {});
    const deleteFiles = parsed.success ? parsed.data.deleteFiles : false;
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
