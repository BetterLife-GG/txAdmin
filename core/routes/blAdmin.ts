const modulename = 'WebServer:BlAdmin';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import type { BridgeAdminContext } from '@modules/FxBridge';

const ACTION_PERMISSION_MAP: Record<string, string> = {
    dm: 'players.direct_message',
    warn: 'players.warn',
    kick: 'players.kick',
    unWl: 'players.ban',
    revive: 'players.heal',
    healAllNeeds: 'players.heal',
    updateBasicNeed: 'players.heal',
    slap: 'players.troll',
    kill: 'players.troll',
    ragdoll: 'players.troll',
    engineoff: 'players.troll',
    headbag: 'players.troll',
    setPed: 'players.troll',
    unhandcuff: 'players.troll',
    freeze: 'players.freeze',
    teleportCoords: 'players.teleport',
    teleportToPlayer: 'players.teleport',
    repairVehicle: 'menu.vehicle',
    deleteVehicle: 'menu.vehicle',
    toggleVehicleLock: 'menu.vehicle',
    sendVehicleToGarage: 'menu.vehicle',
    giveWeapon: 'all_permissions',
    removeWeapons: 'all_permissions',
    openClothShop: 'players.troll',
    openCreator: 'players.troll',
    openTattooMenu: 'players.troll',
    forceLogout: 'players.kick',
    setBucket: 'players.teleport',
    setSkill: 'all_permissions',
    getSkills: 'players.spectate',
    setJob: 'all_permissions',
    setGrade: 'all_permissions',
    fire: 'all_permissions',
    switchDuty: 'all_permissions',
};

function getAdminCtx(ctx: AuthedCtx): BridgeAdminContext {
    return {
        adminName: ctx.admin.name,
        discordId: ctx.admin.discordId,
    };
}

function failBridge(ctx: AuthedCtx, err: unknown) {
    return ctx.send({
        ok: false,
        error: (err as Error)?.message || 'Nieznany błąd połączenia z serwerem gry.',
    });
}

function hasAnyPerm(ctx: AuthedCtx, perms: string[]): boolean {
    if (ctx.admin.isMaster || ctx.admin.hasPermission('all_permissions')) return true;
    for (let i = 0; i < perms.length; i++) {
        if (ctx.admin.hasPermission(perms[i])) return true;
    }
    return false;
}

export async function blAdmin_overview(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['players.spectate', 'players.warn', 'players.kick', 'players.ban', 'console.view'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do podglądu panelu administracyjnego.' });
    }
    try {
        const res = await txCore.fxBridge.callBridge('overview', {}, getAdminCtx(ctx), 15000);
        return ctx.send({
            ...res,
            evidence: txCore.fxBridge.getEvidenceList(),
        });
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_catalogs(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['players.spectate', 'players.warn', 'players.ban', 'console.view'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień.' });
    }
    try {
        const res = await txCore.fxBridge.callBridge('catalogs', {}, getAdminCtx(ctx), 12000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_watchlist(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['players.spectate', 'players.warn', 'players.ban'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do listy obserwowanych.' });
    }
    try {
        const res = await txCore.fxBridge.callBridge('watchlist.list', {}, getAdminCtx(ctx), 12000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_watchlistSet(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('players.spectate', modulename) && !ctx.admin.testPermission('players.warn', modulename)) {
        return ctx.send({ ok: false, error: 'Brak uprawnień.' });
    }
    try {
        const body = (ctx.request.body || {}) as Record<string, any>;
        const res = await txCore.fxBridge.callBridge('watchlist.set', body, getAdminCtx(ctx), 12000);
        ctx.admin.logAction(`${body.enabled ? 'Added' : 'Removed'} watchlist mark (${body.discordId || body.serverId})`);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_telemetry(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['players.spectate', 'players.warn', 'players.kick', 'players.ban'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do telemetrii gracza.' });
    }
    const targetId = Number((ctx.query as any)?.targetId);
    if (!targetId) return ctx.send({ ok: false, error: 'Brak targetId.' });
    try {
        const res = await txCore.fxBridge.callBridge('player.telemetry', { targetId }, getAdminCtx(ctx), 8000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_action(ctx: AuthedCtx) {
    const body = (ctx.request.body || {}) as Record<string, any>;
    const action = String(body.action || '');
    const requiredPerm = ACTION_PERMISSION_MAP[action] || 'all_permissions';

    if (!ctx.admin.testPermission(requiredPerm, modulename)) {
        return ctx.send({ ok: false, error: `Brak uprawnienia panelu (${requiredPerm}).` });
    }

    try {
        const res = await txCore.fxBridge.callBridge('player.action', body, getAdminCtx(ctx), 15000);
        if (res?.ok) {
            ctx.admin.logAction(`Executed bl-admin '${action}' on target=${body.targetId ?? body.cid ?? 'N/A'}`);
        }
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_screenshot(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('players.spectate', modulename)) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do obserwacji graczy.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('surveillance.screenshot', body, getAdminCtx(ctx), 25000);
        if (res?.ok && res?.url) {
            txCore.fxBridge.recordEvidence({
                kind: 'screenshot',
                url: res.url,
                targetId: Number(res.targetId || body.targetId),
                targetName: String(res.targetName || 'Gracz'),
                discordId: res.discordId ?? null,
                capturedBy: ctx.admin.name,
                capturedAt: Number(res.capturedAt || Date.now()),
            });
            ctx.admin.logAction(`Captured screenshot of #${body.targetId}`);
        }
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_video(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('players.spectate', modulename)) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do nagrywania graczy.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const duration = Math.max(3, Math.min(20, Number(body.duration) || 10));
        const res = await txCore.fxBridge.callBridge('surveillance.video', { ...body, duration }, getAdminCtx(ctx), (duration + 25) * 1000);
        if (res?.ok && res?.url) {
            txCore.fxBridge.recordEvidence({
                kind: 'video',
                url: res.url,
                targetId: Number(res.targetId || body.targetId),
                targetName: String(res.targetName || 'Gracz'),
                discordId: res.discordId ?? null,
                capturedBy: ctx.admin.name,
                capturedAt: Number(res.capturedAt || Date.now()),
                duration,
            });
            ctx.admin.logAction(`Recorded ${duration}s video of #${body.targetId}`);
        }
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_liveStart(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('players.spectate', modulename)) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do podglądu live.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('surveillance.liveStart', body, getAdminCtx(ctx), 15000);
        ctx.admin.logAction(`Started WebRTC Live stream for #${body.targetId}`);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_liveSignal(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('players.spectate', modulename)) {
        return ctx.send({ ok: false, error: 'Brak uprawnień.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('surveillance.liveSignal', body, getAdminCtx(ctx), 8000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_evidence(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['players.spectate', 'players.ban'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do materiałów dowodowych.' });
    }
    return ctx.send({
        ok: true,
        evidence: txCore.fxBridge.getEvidenceList(),
    });
}

export async function blAdmin_reports(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['players.spectate', 'players.warn', 'players.kick', 'players.ban'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do zgłoszeń.' });
    }
    try {
        const res = await txCore.fxBridge.callBridge('reports.list', {}, getAdminCtx(ctx), 10000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_reportAction(ctx: AuthedCtx) {
    const body = (ctx.request.body || {}) as Record<string, any>;
    const action = String(body.action || '');
    if (action !== 'claim' && action !== 'resolve') {
        return ctx.send({ ok: false, error: 'Nieprawidłowa akcja zgłoszenia.' });
    }
    try {
        const res = await txCore.fxBridge.callBridge(`reports.${action}`, body, getAdminCtx(ctx), 10000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_dbSearch(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['players.spectate', 'players.ban'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do bazy danych graczy.' });
    }
    const query = String((ctx.query as any)?.q ?? '');
    try {
        const res = await txCore.fxBridge.callBridge('db.search', { query }, getAdminCtx(ctx), 15000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_dbAccount(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['players.spectate', 'players.ban'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do inspekcji konta gracza.' });
    }
    const { discordId, cid, serverId } = (ctx.query || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('db.accountInspect', { discordId, cid, serverId }, getAdminCtx(ctx), 20000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_dbInventory(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('all_permissions', modulename) && !ctx.admin.testPermission('players.ban', modulename)) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do modyfikacji ekwipunku.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('db.inventoryMutate', body, getAdminCtx(ctx), 15000);
        if (res?.ok) {
            ctx.admin.logAction(`Inventory ${body.operation} (${body.item} x${body.count}) on cid=${body.cid}`);
        }
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_dbBank(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('all_permissions', modulename)) {
        return ctx.send({ ok: false, error: 'Wymagane pełne uprawnienia do korekty salda bankowego.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('db.bankMutate', body, getAdminCtx(ctx), 15000);
        if (res?.ok) {
            ctx.admin.logAction(`Bank ${body.operation} $${body.amount} on ${body.account || body.accountId}`);
        }
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_worldGet(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['console.view', 'console.write', 'announcement'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do podglądu stanu świata.' });
    }
    try {
        const res = await txCore.fxBridge.callBridge('world.getState', {}, getAdminCtx(ctx), 10000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_worldPost(ctx: AuthedCtx) {
    const body = (ctx.request.body || {}) as Record<string, any>;
    const neededPerm = body.action === 'announcement' ? 'announcement' : 'console.write';
    if (!ctx.admin.testPermission(neededPerm, modulename)) {
        return ctx.send({ ok: false, error: `Brak uprawnień (${neededPerm}).` });
    }
    try {
        const res = await txCore.fxBridge.callBridge('world.action', body, getAdminCtx(ctx), 12000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_scriptsPost(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('console.write', modulename) && !ctx.admin.testPermission('all_permissions', modulename)) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do zarządzania skryptami.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('scripts.action', body, getAdminCtx(ctx), 15000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_vehiclesList(ctx: AuthedCtx) {
    if (!hasAnyPerm(ctx, ['menu.vehicle', 'players.spectate'])) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do bazy pojazdów.' });
    }
    const search = String((ctx.query as any)?.search ?? '');
    try {
        const res = await txCore.fxBridge.callBridge('vehicles.list', { search }, getAdminCtx(ctx), 15000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}

export async function blAdmin_vehiclesAction(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('menu.vehicle', modulename) && !ctx.admin.testPermission('all_permissions', modulename)) {
        return ctx.send({ ok: false, error: 'Brak uprawnień do zarządzania pojazdami.' });
    }
    const body = (ctx.request.body || {}) as Record<string, any>;
    try {
        const res = await txCore.fxBridge.callBridge('vehicles.action', body, getAdminCtx(ctx), 15000);
        return ctx.send(res);
    } catch (err) {
        return failBridge(ctx, err);
    }
}
