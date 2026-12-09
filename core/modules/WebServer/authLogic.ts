const modulename = 'WebServer:AuthLogic';
import { z } from "zod";
import { txEnv, txHostConfig } from '@core/globalData';
import consoleFactory from '@lib/console';
import type { SessToolsType } from "./middlewares/sessionMws";
import { ReactAuthDataType } from "@shared/authApiTypes";
import { getDiscordAvatarUrl } from "@modules/AdminStore/providers/Discord";
import { getActiveServerOrNull, txGlobal } from "@core/multiServer/context";
const console = consoleFactory(modulename);


/**
 * Admin class to be used as ctx.admin
 */
export class AuthedAdmin {
    public readonly name: string;
    public readonly isMaster: boolean;
    public readonly permissions: string[];
    public readonly allowedServers: string[];
    public readonly serverPermissions: Record<string, string[]>;
    public readonly isTempPassword: boolean;
    public readonly profilePicture: string | undefined;
    public readonly discordId: string | undefined;
    public readonly csrfToken?: string;

    constructor(vaultAdmin: any, csrfToken?: string) {
        this.name = vaultAdmin.name;
        this.isMaster = Boolean(vaultAdmin.master);
        this.permissions = Array.isArray(vaultAdmin.permissions) ? vaultAdmin.permissions : [];
        this.allowedServers = Array.isArray(vaultAdmin.allowedServers)
            ? vaultAdmin.allowedServers
            : ['*'];
        this.serverPermissions = (vaultAdmin.serverPermissions && typeof vaultAdmin.serverPermissions === 'object')
            ? vaultAdmin.serverPermissions
            : {};
        this.isTempPassword = (typeof vaultAdmin.password_temporary !== 'undefined');
        this.csrfToken = csrfToken;

        if (vaultAdmin.providers?.discord?.id || vaultAdmin.providers?.discord?.identifier) {
            const rawDiscordId = String(vaultAdmin.providers.discord.id || vaultAdmin.providers.discord.identifier);
            this.discordId = rawDiscordId.replace(/^discord:/, '');
        }
        const cachedPfp = txGlobal.adminStore?.getAdminPicture?.(vaultAdmin.name);
        if (typeof cachedPfp === 'string') {
            this.profilePicture = cachedPfp;
        } else if (this.discordId) {
            this.profilePicture = getDiscordAvatarUrl({ id: this.discordId });
            txGlobal.adminStore?.setAdminPicture?.(vaultAdmin.name, this.profilePicture);
        } else {
            this.profilePicture = undefined;
        }
    }

    /**
     * Checks if admin has access to a given server slug
     */
    public hasServerAccess(serverSlug?: string): boolean {
        if (this.isMaster) return true;
        if (!serverSlug) return true;
        if (this.allowedServers.includes('*')) return true;
        return this.allowedServers.includes(serverSlug);
    }

    /**
     * Resolves effective permissions for the active or specified server
     */
    public getEffectivePermissions(serverSlug?: string): string[] {
        if (this.isMaster) return ['all_permissions'];
        const targetSlug = serverSlug ?? getActiveServerOrNull()?.slug;
        if (targetSlug && !this.hasServerAccess(targetSlug)) {
            return [];
        }
        if (targetSlug && Array.isArray(this.serverPermissions[targetSlug])) {
            return this.serverPermissions[targetSlug];
        }
        return this.permissions;
    }

    /**
     * Checks global permission (not scoped to server override)
     */
    public hasGlobalPermission(perm: string): boolean {
        if (perm === 'master') return this.isMaster;
        return this.isMaster
            || this.permissions.includes('all_permissions')
            || this.permissions.includes(perm);
    }

    /**
     * Logs an action to the console and the action logger
     */
    public logAction(action: string): void {
        txCore.logger.admin.write(this.name, action);
    };

    /**
     * Logs a command to the console and the action logger
     */
    public logCommand(data: string): void {
        txCore.logger.admin.write(this.name, data, 'command');
    };

    /**
     * Returns if admin has permission or not - no message is printed
     */
    hasPermission(perm: string, serverSlug?: string): boolean {
        try {
            if (perm === 'master') {
                return this.isMaster;
            }
            if (perm === 'manage.servers' || perm === 'manage.admins') {
                return this.hasGlobalPermission(perm);
            }
            const effective = this.getEffectivePermissions(serverSlug);
            return (
                this.isMaster
                || effective.includes('all_permissions')
                || effective.includes(perm)
            );
        } catch (error) {
            console.verbose.warn(`Error validating permission '${perm}' denied.`);
            return false;
        }
    }

    /**
     * Test for a permission and prints warn if test fails and verbose
     */
    testPermission(perm: string, fromCtx: string, serverSlug?: string): boolean {
        if (!this.hasPermission(perm, serverSlug)) {
            console.verbose.warn(`[${this.name}] Permission '${perm}' denied.`, fromCtx);
            return false;
        }
        return true;
    }

    /**
     * Resolves requested server slug if accessible, otherwise falls back to first accessible server
     */
    public resolveAccessibleServerSlug(requestedSlug?: string): string | undefined {
        if (typeof requestedSlug === 'string' && requestedSlug.trim()) {
            const normalized = requestedSlug.trim().toLowerCase();
            if (txGlobal.serverManager?.getBySlug(normalized) && this.hasServerAccess(normalized)) {
                return normalized;
            }
        }
        return txGlobal.serverManager?.getServerSummaries(this)[0]?.slug;
    }

    /**
     * Returns the data used for the frontend or sv_admins.lua
     */
    getAuthData(serverSlug?: string): ReactAuthDataType {
        const targetSlug = serverSlug ?? getActiveServerOrNull()?.slug;
        return {
            name: this.name,
            permissions: this.getEffectivePermissions(targetSlug),
            basePermissions: this.isMaster ? ['all_permissions'] : this.permissions,
            allowedServers: this.isMaster ? ['*'] : this.allowedServers,
            serverPermissions: this.isMaster ? {} : this.serverPermissions,
            activeServerSlug: targetSlug,
            isMaster: this.isMaster,
            isTempPassword: this.isTempPassword,
            profilePicture: this.profilePicture,
            csrfToken: this.csrfToken ?? 'not_set',
        }
    }
}

export type AuthedAdminType = InstanceType<typeof AuthedAdmin>;


/**
 * Return type helper - null reason indicates nothing to print
 */
type AuthLogicReturnType = {
    success: true,
    admin: AuthedAdmin;
} | {
    success: false;
    rejectReason?: string;
};
const successResp = (vaultAdmin: any, csrfToken?: string) => ({
    success: true,
    admin: new AuthedAdmin(vaultAdmin, csrfToken),
} as const)
const failResp = (reason?: string) => ({
    success: false,
    rejectReason: reason,
} as const)


/**
 * ZOD schemas for session auth
 */
const validPassSessAuthSchema = z.object({
    type: z.literal('password'),
    username: z.string(),
    csrfToken: z.string(),
    expiresAt: z.literal(false),
    password_hash: z.string(),
});
export type PassSessAuthType = z.infer<typeof validPassSessAuthSchema>;

const validCfxreSessAuthSchema = z.object({
    type: z.literal('cfxre'),
    username: z.string(),
    csrfToken: z.string(),
    expiresAt: z.number(),
    identifier: z.string(),
});
export type CfxreSessAuthType = z.infer<typeof validCfxreSessAuthSchema>;

const validDiscordSessAuthSchema = z.object({
    type: z.literal('discord'),
    username: z.string(),
    csrfToken: z.string(),
    expiresAt: z.number(),
    identifier: z.string(),
});
export type DiscordSessAuthType = z.infer<typeof validDiscordSessAuthSchema>;

const validSessAuthSchema = z.discriminatedUnion('type', [
    validPassSessAuthSchema,
    validCfxreSessAuthSchema,
    validDiscordSessAuthSchema,
]);


/**
 * Autentication logic used in both websocket and webserver, for both web and nui requests.
 */
export const checkRequestAuth = (
    reqHeader: { [key: string]: unknown },
    reqIp: string,
    isLocalRequest: boolean,
    sessTools: SessToolsType,
) => {
    return typeof reqHeader['x-txadmin-token'] === 'string'
        ? nuiAuthLogic(reqIp, isLocalRequest, reqHeader)
        : normalAuthLogic(sessTools);
}


/**
 * Autentication logic used in both websocket and webserver
 */
export const normalAuthLogic = (
    sessTools: SessToolsType
): AuthLogicReturnType => {
    try {
        // Getting session
        const sess = sessTools.get();
        if (!sess) {
            return failResp();
        }

        // Parsing session auth
        const validationResult = validSessAuthSchema.safeParse(sess?.auth);
        if (!validationResult.success) {
            return failResp();
        }
        const sessAuth = validationResult.data;

        // Checking for expiration
        if (sessAuth.expiresAt !== false && Date.now() > sessAuth.expiresAt) {
            return failResp(`Expired session from '${sess.auth?.username}'.`);
        }

        // Searching for admin in AdminStore
        const vaultAdmin = txCore.adminStore.getAdminByName(sessAuth.username);
        if (!vaultAdmin) {
            return failResp(`Admin '${sessAuth.username}' not found.`);
        }

        // Checking for auth types
        if (sessAuth.type === 'password') {
            if (vaultAdmin.password_hash !== sessAuth.password_hash) {
                return failResp(`Password hash doesn't match for '${sessAuth.username}'.`);
            }
            return successResp(vaultAdmin, sessAuth.csrfToken);
        } else if (sessAuth.type === 'cfxre') {
            if (
                !vaultAdmin.providers?.citizenfx || typeof vaultAdmin.providers.citizenfx !== 'object'
                || vaultAdmin.providers.citizenfx.identifier !== sessAuth.identifier
            ) {
                return failResp(`Cfxre identifier doesn't match for '${sessAuth.username}'.`);
            }
            return successResp(vaultAdmin, sessAuth.csrfToken);
        } else if (sessAuth.type === 'discord') {
            const discordProvider = vaultAdmin.providers?.discord;
            if (!discordProvider || typeof discordProvider !== 'object') {
                return failResp(`Discord provider not found for '${sessAuth.username}'.`);
            }
            const cleanId = sessAuth.identifier.replace(/^discord:/, '');
            const idMatches = discordProvider.id === cleanId;
            const identifierMatches = discordProvider.identifier === sessAuth.identifier;
            if (!idMatches && !identifierMatches) {
                return failResp(`Discord identifier doesn't match for '${sessAuth.username}'.`);
            }
            return successResp(vaultAdmin, sessAuth.csrfToken);
        } else {
            return failResp('Invalid auth type.');
        }
    } catch (error) {
        console.debug(`Error validating session data: ${(error as Error).message}`);
        return failResp('Error validating session data.');
    }
};


/**
 * Autentication & authorization logic used in for nui requests
 */
export const nuiAuthLogic = (
    reqIp: string,
    isLocalRequest: boolean,
    reqHeader: { [key: string]: unknown }
): AuthLogicReturnType => {
    try {
        // Check missing headers
        if (typeof reqHeader['x-txadmin-token'] !== 'string') {
            return failResp('Invalid Request: token header');
        }
        if (typeof reqHeader['x-txadmin-identifiers'] !== 'string') {
            return failResp('Invalid Request: identifiers header');
        }

        // Resolve target server by luaComToken
        const token = reqHeader['x-txadmin-token'];
        const targetServer = txGlobal.serverManager?.getByToken(token);
        const hasValidToken = Boolean(targetServer) || token === txCore.webServer.luaComToken;

        // Check sus IPs
        if (
            !isLocalRequest
            && !txEnv.isZapHosting
            && !txConfig.webServer.disableNuiSourceCheck
            && !(txHostConfig.luaComToken && hasValidToken)
        ) {
            console.verbose.warn(`NUI Auth Failed: reqIp "${reqIp}" not a local or allowed address.`);
            return failResp('Invalid Request: source');
        }

        if (!hasValidToken) {
            console.verbose.warn(`NUI Auth Failed: unrecognized luaComToken received.`);
            return failResp('Unauthorized: token value');
        }

        // Check identifier array
        const identifiers = reqHeader['x-txadmin-identifiers']
            .split(',')
            .filter((i) => i.length);
        if (!identifiers.length) {
            return failResp('Unauthorized: empty identifier array');
        }

        // Searching for admin in AdminStore
        const vaultAdmin = txGlobal.adminStore.getAdminByIdentifiers(identifiers);
        if (!vaultAdmin) {
            if (!reqHeader['x-txadmin-identifiers'].includes('license:')) {
                return failResp('Unauthorized: you do not have a license identifier, which means the server probably has sv_lan enabled. Please disable sv_lan and restart the server to use the in-game menu.');
            } else {
                //this one is handled differently in resource/menu/client/cl_base.lua
                return failResp('nui_admin_not_found');
            }
        }

        const authedAdmin = new AuthedAdmin(vaultAdmin, undefined);
        if (targetServer && !authedAdmin.hasServerAccess(targetServer.slug)) {
            return failResp('nui_admin_not_found');
        }
        return {
            success: true,
            admin: authedAdmin,
        };
    } catch (error) {
        console.debug(`Error validating session data: ${(error as Error).message}`);
        return failResp('Error validating auth header');
    }
};
