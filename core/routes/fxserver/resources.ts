const modulename = 'WebServer:ResourcesJson';
import path from 'node:path';
import slash from 'slash';
import slug from 'slug';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { SYM_SYSTEM_AUTHOR } from '@lib/symbols';

const breakPath = (inPath: string) => slash(path.normalize(inPath)).split('/').filter(Boolean);

function getResourceSubPath(resPath: string, serverDataPath: string) {
    if (resPath.indexOf('system_resources') >= 0) return 'system_resources';
    if (!path.isAbsolute(resPath)) return resPath;

    const serverDataPathArr = breakPath(`${serverDataPath}/resources`);
    let resPathArr = breakPath(resPath);
    for (let i = 0; i < serverDataPathArr.length; i++) {
        if (resPathArr[i] === undefined) break;
        if (serverDataPathArr[i].toLowerCase() === resPathArr[i].toLowerCase()) {
            resPathArr[i] = '';
        }
    }
    resPathArr.pop();
    resPathArr = resPathArr.filter(Boolean);
    return resPathArr.length ? resPathArr.join('/') : 'root';
}

type RawResource = {
    name?: string;
    status?: string;
    path?: string;
    version?: string;
    author?: string;
    description?: string;
};

/**
 * Returns the active FXServer resources grouped by subpath as JSON
 */
export default async function ResourcesJson(ctx: AuthedCtx) {
    const targetFxResources = txCore.fxResources;
    const targetDataPath = txConfig.server.dataPath;
    if (!txCore.fxRunner.child?.isAlive) {
        return ctx.send({ error: 'The resources list is only available when the server is running.' });
    }

    const cmdSentAt = Date.now();
    const cmdSuccess = txCore.fxRunner.sendCommand('txaReportResources', [], SYM_SYSTEM_AUTHOR);
    if (!cmdSuccess) {
        return ctx.send({ error: 'Could not request resources report from FXServer.' });
    }

    let tListTimer: NodeJS.Timeout | undefined;
    let tErrorTimer: NodeJS.Timeout | undefined;

    const result = await Promise.race([
        new Promise<{ resGroups?: any[]; error?: string }>((resolve) => {
            tListTimer = setInterval(() => {
                const report = targetFxResources.resourceReport;
                if (
                    report
                    && report.ts
                    && report.ts.getTime() >= (cmdSentAt - 50)
                    && Array.isArray(report.resources)
                ) {
                    if (tListTimer) clearInterval(tListTimer);
                    if (tErrorTimer) clearTimeout(tErrorTimer);
                    const grouped: Record<string, any[]> = {};
                    for (const resource of report.resources as RawResource[]) {
                        if (!resource.name || !resource.status || !resource.path) continue;
                        const subPath = getResourceSubPath(resource.path, targetDataPath);
                        if (!grouped[subPath]) grouped[subPath] = [];
                        grouped[subPath].push({
                            name: resource.name,
                            divName: slug(resource.name),
                            status: resource.status,
                            version: resource.version ? resource.version.trim() : '',
                            author: resource.author ? resource.author.trim() : '',
                            description: resource.description ? resource.description.trim() : '',
                        });
                    }
                    const resGroups = Object.keys(grouped).map((subPath) => ({
                        subPath,
                        divName: slug(subPath),
                        resources: grouped[subPath].sort((a, b) => a.name.localeCompare(b.name)),
                    }));
                    resolve({ resGroups });
                }
            }, 50);
        }),
        new Promise<{ error: string }>((resolve) => {
            tErrorTimer = setTimeout(() => {
                if (tListTimer) clearInterval(tListTimer);
                resolve({ error: 'Timeout waiting for FXServer resources list.' });
            }, 5000);
        }),
    ]);

    if (result.error) {
        return ctx.send({ error: result.error });
    }
    return ctx.send({
        ok: true,
        resGroups: result.resGroups ?? [],
        disableActions: !ctx.admin.hasPermission('commands.resources'),
    });
}
