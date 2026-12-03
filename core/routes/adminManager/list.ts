const modulename = 'WebServer:AdminManagerList';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { txGlobal } from '@core/multiServer/context';

/**
 * GET /adminManager/list - JSON endpoint for React Multi-Server Admin Manager
 */
export default async function AdminManagerList(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('manage.admins', modulename)) {
        return ctx.send({ error: 'You do not have permission to manage admins.' });
    }

    const admins = txCore.adminStore.getAdminsList().map((adm: any) => ({
        name: adm.name,
        master: Boolean(adm.master),
        providers: adm.providers ?? {},
        permissions: Array.isArray(adm.permissions) ? adm.permissions : [],
        allowedServers: Array.isArray(adm.allowedServers) && adm.allowedServers.length ? adm.allowedServers : ['*'],
        serverPermissions: (adm.serverPermissions && typeof adm.serverPermissions === 'object') ? adm.serverPermissions : {},
        isSelf: ctx.admin.name.toLowerCase() === adm.name.toLowerCase(),
    }));

    const registeredPermissions = txCore.adminStore.getPermissionsList();
    const servers = txGlobal.serverManager.getServerSummaries().map((s) => ({
        slug: s.slug,
        name: s.name,
    }));

    return ctx.send({
        admins,
        registeredPermissions,
        servers,
    });
}
