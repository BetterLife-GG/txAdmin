const modulename = 'WebServer:GlobalSettings';
import consoleFactory from '@lib/console';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { txGlobal } from '@core/multiServer/context';
import { z } from 'zod';

const console = consoleFactory(modulename);

const saveGlobalSettingsSchema = z.object({
    discordOAuth: z.object({
        clientId: z.string().trim().max(128).nullable().optional(),
        clientSecret: z.string().trim().max(256).nullable().optional(),
    }).strict().optional(),
    webServer: z.object({
        limiterMinutes: z.number().int().min(1).max(1440).optional(),
        limiterAttempts: z.number().int().min(1).max(1000).optional(),
        disableNuiSourceCheck: z.boolean().optional(),
    }).strict().optional(),
    defaultLanguage: z.string().trim().min(1).max(16).optional(),
}).strict();

/**
 * GET /globalSettings - Returns global panel settings (Discord OAuth2 & WebServer)
 * Strictly gated by global manage.servers to protect clientSecret.
 */
export async function getGlobalSettings(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('manage.servers', modulename)) {
        return ctx.send({ error: 'You do not have permission to view global settings.' });
    }

    const settings = txGlobal.globalConfig.getSettings();
    return ctx.send({
        settings,
    });
}

/**
 * POST /globalSettings - Saves global panel settings
 */
export async function saveGlobalSettings(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('manage.servers', modulename)) {
        return ctx.send({ error: 'You do not have permission to edit global settings.' });
    }

    const parsed = saveGlobalSettingsSchema.safeParse(ctx.request.body ?? {});
    if (!parsed.success) {
        return ctx.send({ error: `Invalid settings payload: ${parsed.error.issues[0]?.message ?? 'validation failed'}` });
    }

    try {
        const updated = await txGlobal.globalConfig.updateSettings(parsed.data as any);
        ctx.admin.logAction('Updated global txAdmin settings.');
        return ctx.send({
            success: true,
            settings: updated,
        });
    } catch (error) {
        return ctx.send({
            error: (error as Error).message,
        });
    }
}
