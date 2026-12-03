const modulename = 'WebServer:GlobalSettings';
import consoleFactory from '@lib/console';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { txGlobal } from '@core/multiServer/context';
import type { GlobalConfigSettingsType } from '@shared/multiServerTypes';

const console = consoleFactory(modulename);

/**
 * GET /globalSettings - Returns global panel settings (Discord OAuth2 & WebServer)
 */
export async function getGlobalSettings(ctx: AuthedCtx) {
    if (!ctx.admin.hasPermission('manage.servers') && !ctx.admin.hasPermission('settings.view')) {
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

    try {
        const body = (ctx.request.body ?? {}) as Partial<GlobalConfigSettingsType>;
        const updated = await txGlobal.globalConfig.updateSettings(body);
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
