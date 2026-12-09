const modulename = 'WebServer:CFGEditorData';
import path from 'node:path';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { resolveCFGFilePath, readRawCFGFile } from '@lib/fxserver/fxsConfigHelper';
import consoleFactory from '@lib/console';
const console = consoleFactory(modulename);

/**
 * Returns the raw server.cfg content and editor permissions as JSON
 */
export default async function CFGEditorData(ctx: AuthedCtx) {
    if (!ctx.admin.hasPermission('server.cfg.editor')) {
        return ctx.send({ error: 'You don\'t have permission to view this page.' });
    }
    if (!txCore.fxRunner.isConfigured) {
        return ctx.send({ error: 'You need to configure your server data path before being able to edit the CFG file.' });
    }

    try {
        const cfgFilePath = resolveCFGFilePath(txConfig.server.cfgPath, txConfig.server.dataPath);
        const rawFile = await readRawCFGFile(cfgFilePath);
        return ctx.send({
            ok: true,
            rawFile,
            cfgFileName: path.basename(cfgFilePath),
            disableRestart: !ctx.admin.hasPermission('control.server'),
        });
    } catch (error) {
        console.verbose.warn(`Failed to read CFG file: ${(error as Error).message}`);
        return ctx.send({ error: `Failed to read CFG File with error: ${(error as Error).message}` });
    }
}
