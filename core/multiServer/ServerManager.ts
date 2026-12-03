const modulename = 'ServerManager';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { txEnv, txHostConfig } from '@core/globalData';
import { ensureProfileStructure, setupProfile } from '@core/boot/setup';
import Database from '@modules/Database';
import type { AuthedAdminType } from '@modules/WebServer/authLogic';
import type { CreateServerReq, ServerDbMode, ServerSummaryType, UpdateServerReq } from '@shared/multiServerTypes';
import { SERVER_SLUG_REGEX } from '@shared/multiServerTypes';
import consoleFactory from '@lib/console';
import ServerInstance from './ServerInstance';
import { txGlobal } from './context';

const console = consoleFactory(modulename);

export { SERVER_SLUG_REGEX };

const serverEntrySchema = z.object({
    slug: z.string().regex(SERVER_SLUG_REGEX),
    name: z.string().min(1).max(64),
    profileName: z.string().min(1),
    profilePath: z.string().min(1),
    dbMode: z.enum(['shared', 'isolated']).default('shared'),
    customFxsPath: z.string().optional(),
    autoStart: z.boolean().optional(),
    order: z.number().int().default(0),
    createdAt: z.number().default(() => Date.now()),
});

const serversFileSchema = z.object({
    version: z.number().default(1),
    defaultSlug: z.string().min(1),
    servers: z.array(serverEntrySchema),
});

export type ServerRegistryEntry = z.infer<typeof serverEntrySchema>;
type ServersRegistryFile = z.infer<typeof serversFileSchema>;

export const normalizeServerSlug = (raw: string): string => {
    const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
    return cleaned || 'server';
};

export default class ServerManager {
    public readonly registryPath: string;
    public readonly sharedDbPath: string;
    private registry: ServersRegistryFile;
    private readonly servers = new Map<string, ServerInstance>();
    private readonly tokenToSlug = new Map<string, string>();
    private serverListTimer: NodeJS.Timeout | null = null;

    constructor() {
        this.registryPath = path.join(txHostConfig.dataPath, 'servers.json');
        this.sharedDbPath = txHostConfig.playersDbPath ?? path.join(txHostConfig.dataPath, 'playersDB.json');
        this.registry = this.loadOrDiscoverServers();
    }

    /**
     * Returns profile paths discovered before loading globalConfig
     */
    public static discoverSeedProfilePaths(): string[] {
        const paths: string[] = [];
        if (fs.existsSync(txEnv.profilePath)) {
            paths.push(txEnv.profilePath);
        }
        try {
            const entries = fs.readdirSync(txHostConfig.dataPath, { withFileTypes: true });
            for (const entry of entries) {
                if (!entry.isDirectory()) continue;
                const full = path.join(txHostConfig.dataPath, entry.name);
                if (fs.existsSync(path.join(full, 'config.json')) && !paths.includes(full)) {
                    paths.push(full);
                }
            }
        } catch {}
        return paths;
    }

    private loadOrDiscoverServers(): ServersRegistryFile {
        if (fs.existsSync(this.registryPath)) {
            try {
                const raw = fs.readFileSync(this.registryPath, 'utf8');
                const parsed = serversFileSchema.parse(JSON.parse(raw));
                if (parsed.servers.length > 0) {
                    return parsed;
                }
            } catch (error) {
                console.warn(`Failed to parse servers.json (${(error as Error).message}), re-discovering profiles.`);
            }
        }

        // First boot auto-discovery
        const discovered: ServerRegistryEntry[] = [];
        const usedSlugs = new Set<string>();
        const addProfileEntry = (profileName: string, profilePath: string, order: number) => {
            let slug = normalizeServerSlug(profileName);
            let idx = 2;
            while (usedSlugs.has(slug)) {
                slug = `${normalizeServerSlug(profileName).slice(0, 28)}-${idx++}`;
            }
            usedSlugs.add(slug);

            let displayName = profileName === 'default' ? 'Default Server' : profileName;
            try {
                const cfgPath = path.join(profilePath, 'config.json');
                if (fs.existsSync(cfgPath)) {
                    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
                    if (cfg?.general?.serverName) {
                        displayName = String(cfg.general.serverName).slice(0, 64);
                    }
                }
            } catch {}

            discovered.push({
                slug,
                name: displayName,
                profileName,
                profilePath,
                dbMode: 'shared',
                order,
                createdAt: Date.now(),
            });
        };

        // Always include the boot profile first (creating if needed)
        if (!fs.existsSync(txEnv.profilePath)) {
            setupProfile(txEnv.profilePath, txEnv.profileName, false);
        } else {
            ensureProfileStructure(txEnv.profilePath);
        }
        addProfileEntry(txEnv.profileName, txEnv.profilePath, 0);

        // Scan any other profile directories in txData
        try {
            const entries = fs.readdirSync(txHostConfig.dataPath, { withFileTypes: true });
            let order = 1;
            for (const entry of entries) {
                if (!entry.isDirectory()) continue;
                if (entry.name === txEnv.profileName) continue;
                const full = path.join(txHostConfig.dataPath, entry.name);
                if (fs.existsSync(path.join(full, 'config.json'))) {
                    ensureProfileStructure(full);
                    addProfileEntry(entry.name, full, order++);
                }
            }
        } catch (error) {
            console.warn(`Failed scanning txData for existing profiles: ${(error as Error).message}`);
        }

        // Non-destructive playersDB migration if shared DB doesn't exist yet
        if (!txHostConfig.playersDbPath && !fs.existsSync(this.sharedDbPath)) {
            for (const entry of discovered) {
                const oldDbPath = path.join(entry.profilePath, 'data', 'playersDB.json');
                if (fs.existsSync(oldDbPath)) {
                    try {
                        fs.copyFileSync(oldDbPath, this.sharedDbPath);
                        console.ok(`Migrated existing playersDB.json from '${entry.profileName}' to shared '${this.sharedDbPath}'.`);
                        break;
                    } catch (err) {
                        console.warn(`Failed to copy playersDB.json from '${entry.profileName}': ${(err as Error).message}`);
                    }
                }
            }
        }

        const initialRegistry: ServersRegistryFile = {
            version: 1,
            defaultSlug: discovered[0].slug,
            servers: discovered,
        };
        this.saveRegistrySync(initialRegistry);
        return initialRegistry;
    }

    /**
     * Instantiates shared database and all registered server instances.
     */
    public bootAllServers() {
        const needsSharedDb = this.registry.servers.some((s) => s.dbMode === 'shared');
        if (needsSharedDb && !txGlobal.sharedDatabase) {
            txGlobal.sharedDatabase = new Database(this.sharedDbPath);
        }

        const sorted = [...this.registry.servers].sort((a, b) => a.order - b.order);
        for (const entry of sorted) {
            try {
                if (!fs.existsSync(entry.profilePath)) {
                    setupProfile(entry.profilePath, entry.profileName, false);
                } else {
                    ensureProfileStructure(entry.profilePath);
                }
                const instance = new ServerInstance({
                    ...entry,
                    luaComToken: nanoid(),
                    sharedDatabase: txGlobal.sharedDatabase,
                });
                this.servers.set(instance.slug, instance);
                this.tokenToSlug.set(instance.luaComToken, instance.slug);
            } catch (error) {
                console.error(`Failed to boot server '${entry.slug}': ${(error as Error).message}`);
            }
        }

        // Periodically push refreshed server summaries to connected clients
        this.serverListTimer = setInterval(() => {
            this.pushServerListUpdate();
        }, 5000);
    }

    public updateTokenMapping(oldToken: string | undefined, newToken: string, slug: string) {
        if (oldToken) this.tokenToSlug.delete(oldToken);
        this.tokenToSlug.set(newToken, slug);
    }

    public getDefaultServer(): ServerInstance | undefined {
        return this.servers.get(this.registry.defaultSlug)
            ?? this.servers.values().next().value;
    }

    public getDefaultSlug(): string {
        return this.getDefaultServer()?.slug ?? this.registry.defaultSlug;
    }

    public getBySlug(slug: string): ServerInstance | undefined {
        return this.servers.get(slug);
    }

    public getByToken(token: string): ServerInstance | undefined {
        const slug = this.tokenToSlug.get(token);
        if (slug) return this.servers.get(slug);
        if (txHostConfig.luaComToken && token === txHostConfig.luaComToken) {
            return this.getDefaultServer();
        }
        return undefined;
    }

    public getAllServers(): ServerInstance[] {
        return Array.from(this.servers.values()).sort((a, b) => a.order - b.order);
    }

    public getServerSummaries(admin?: AuthedAdminType): ServerSummaryType[] {
        return this.getAllServers()
            .filter((srv) => !admin || admin.hasServerAccess(srv.slug))
            .map((srv) => srv.getSummary());
    }

    public areAllDatabasesReady(): boolean {
        if (txGlobal.sharedDatabase && !txGlobal.sharedDatabase.isReady) {
            return false;
        }
        for (const srv of this.servers.values()) {
            if (!srv.database?.isReady) return false;
        }
        return this.servers.size > 0;
    }

    public signalAllServersStartReady() {
        const servers = this.getAllServers();
        servers.forEach((srv, idx) => {
            setTimeout(() => {
                srv.runInContext(() => {
                    srv.fxRunner.signalStartReady();
                });
            }, idx * 400);
        });
    }

    public listAvailableProfilesToImport(): { profileName: string; profilePath: string; serverName?: string }[] {
        const registeredPaths = new Set(this.registry.servers.map((s) => path.resolve(s.profilePath).toLowerCase()));
        const available: { profileName: string; profilePath: string; serverName?: string }[] = [];
        try {
            const entries = fs.readdirSync(txHostConfig.dataPath, { withFileTypes: true });
            for (const entry of entries) {
                if (!entry.isDirectory()) continue;
                const full = path.join(txHostConfig.dataPath, entry.name);
                if (registeredPaths.has(path.resolve(full).toLowerCase())) continue;
                const cfgPath = path.join(full, 'config.json');
                if (fs.existsSync(cfgPath)) {
                    let serverName: string | undefined;
                    try {
                        const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
                        serverName = cfg?.general?.serverName;
                    } catch {}
                    available.push({
                        profileName: entry.name,
                        profilePath: full,
                        serverName,
                    });
                }
            }
        } catch {}
        return available;
    }

    public async createServer(input: CreateServerReq): Promise<ServerInstance> {
        const slug = input.slug.trim().toLowerCase();
        if (!SERVER_SLUG_REGEX.test(slug)) {
            throw new Error('Invalid slug. Use 1-32 lowercase letters, numbers, "-" or "_".');
        }
        if (this.servers.has(slug)) {
            throw new Error(`Server with slug '${slug}' already exists.`);
        }
        const name = input.name.trim();
        if (!name || name.length > 64) {
            throw new Error('Server name must be between 1 and 64 characters.');
        }

        const profileName = input.importProfileName?.trim() || slug;
        if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(profileName)) {
            throw new Error('Invalid profile name. Use 1-64 alphanumeric, "-" or "_" characters.');
        }
        const resolvedDataRoot = path.resolve(txHostConfig.dataPath);
        const resolvedProfilePath = path.resolve(resolvedDataRoot, profileName);
        const relProfilePath = path.relative(resolvedDataRoot, resolvedProfilePath);
        if (!relProfilePath || relProfilePath.startsWith('..') || path.isAbsolute(relProfilePath)) {
            throw new Error('Invalid profile path: directory traversal is not allowed.');
        }
        const profilePath = resolvedProfilePath.replace(/\\/g, '/');

        if (input.importProfileName) {
            if (!fs.existsSync(path.join(profilePath, 'config.json'))) {
                throw new Error(`Profile '${profileName}' does not contain a config.json.`);
            }
            ensureProfileStructure(profilePath);
        } else {
            if (fs.existsSync(profilePath) && fs.existsSync(path.join(profilePath, 'config.json'))) {
                throw new Error(`Profile folder '${profileName}' already exists. Use import instead.`);
            }
            setupProfile(profilePath, profileName, false);
        }

        let customFxsPath = input.customFxsPath?.trim() || undefined;
        if (customFxsPath) {
            if (/[\0\r\n]/.test(customFxsPath) || !path.isAbsolute(customFxsPath)) {
                throw new Error('Custom FXServer path must be a valid absolute directory path.');
            }
            customFxsPath = path.resolve(customFxsPath).replace(/\\/g, '/');
            const binCheck = txEnv.isWindows
                ? path.join(customFxsPath, 'FXServer.exe')
                : path.resolve(customFxsPath, '../../opt/cfx-server/FXServer');
            if (!fs.existsSync(binCheck) || !fs.statSync(binCheck).isFile()) {
                throw new Error(`FXServer binary not found at custom path '${customFxsPath}'.`);
            }
        }

        if (input.dbMode === 'shared' && !txGlobal.sharedDatabase) {
            txGlobal.sharedDatabase = new Database(this.sharedDbPath);
        }

        const entry: ServerRegistryEntry = {
            slug,
            name,
            profileName,
            profilePath,
            dbMode: input.dbMode,
            customFxsPath,
            order: this.registry.servers.length,
            createdAt: Date.now(),
        };

        const instance = new ServerInstance({
            ...entry,
            luaComToken: nanoid(),
            sharedDatabase: txGlobal.sharedDatabase,
        });

        // Apply display name to config if newly created
        if (!input.importProfileName) {
            try {
                instance.runInContext(() => {
                    instance.configStore.saveConfigs({ general: { serverName: name } }, 'System');
                });
            } catch {}
        }

        this.registry.servers.push(entry);
        this.servers.set(slug, instance);
        this.tokenToSlug.set(instance.luaComToken, slug);
        await this.saveRegistry();
        this.pushServerListUpdate();

        return instance;
    }

    public async updateServer(slug: string, patch: UpdateServerReq): Promise<ServerInstance> {
        const instance = this.servers.get(slug);
        const entry = this.registry.servers.find((s) => s.slug === slug);
        if (!instance || !entry) {
            throw new Error(`Server '${slug}' not found.`);
        }

        if (patch.slug !== undefined) {
            const nextSlug = patch.slug.trim().toLowerCase();
            if (nextSlug !== slug) {
                if (!SERVER_SLUG_REGEX.test(nextSlug)) {
                    throw new Error('Invalid URL slug. Use 1-32 lowercase letters, numbers, "-" or "_".');
                }
                if (this.servers.has(nextSlug)) {
                    throw new Error(`Server with URL slug '${nextSlug}' already exists.`);
                }
                if (!instance.fxRunner.isIdle) {
                    throw new Error('Stop the FXServer before changing its URL slug.');
                }

                this.servers.delete(slug);
                entry.slug = nextSlug;
                instance.slug = nextSlug;
                this.servers.set(nextSlug, instance);
                this.tokenToSlug.set(instance.luaComToken, nextSlug);
                if (this.registry.defaultSlug === slug) {
                    this.registry.defaultSlug = nextSlug;
                }
                txGlobal.webServer?.webSocket?.removeServerRooms(slug);
                await (txGlobal.adminStore as any)?.renameServerSlug?.(slug, nextSlug);
            }
        }

        if (patch.name !== undefined) {
            const trimmed = patch.name.trim();
            if (!trimmed || trimmed.length > 64) {
                throw new Error('Server name must be between 1 and 64 characters.');
            }
            entry.name = trimmed;
            instance.name = trimmed;
        }

        if (patch.customFxsPath !== undefined) {
            const rawPath = patch.customFxsPath ? patch.customFxsPath.trim() : '';
            let nextPath: string | undefined = undefined;
            if (rawPath) {
                if (/[\0\r\n]/.test(rawPath) || !path.isAbsolute(rawPath)) {
                    throw new Error('Custom FXServer path must be a valid absolute directory path.');
                }
                nextPath = path.resolve(rawPath).replace(/\\/g, '/');
                const binCheck = txEnv.isWindows
                    ? path.join(nextPath, 'FXServer.exe')
                    : path.resolve(nextPath, '../../opt/cfx-server/FXServer');
                if (!fs.existsSync(binCheck) || !fs.statSync(binCheck).isFile()) {
                    throw new Error(`FXServer binary not found at custom path '${nextPath}'.`);
                }
            }
            entry.customFxsPath = nextPath;
            instance.customFxsPath = nextPath;
        }

        if (patch.autoStart !== undefined) {
            entry.autoStart = patch.autoStart;
            instance.autoStartOverride = patch.autoStart;
            instance.runInContext(() => {
                instance.configStore.saveConfigs({ server: { autoStart: patch.autoStart } }, 'System');
            });
        }

        if (patch.dbMode && patch.dbMode !== entry.dbMode) {
            if (!instance.fxRunner.isIdle) {
                throw new Error('Stop the FXServer before changing its database mode.');
            }
            if (patch.dbMode === 'shared') {
                if (!txGlobal.sharedDatabase) {
                    txGlobal.sharedDatabase = new Database(this.sharedDbPath);
                }
                if (instance.database && instance.database !== txGlobal.sharedDatabase) {
                    instance.database.handleShutdown();
                }
                instance.database = txGlobal.sharedDatabase;
            } else {
                const isolatedPath = path.join(instance.profilePath, 'data', 'playersDB.json');
                instance.database = new Database(isolatedPath);
            }
            entry.dbMode = patch.dbMode;
            instance.dbMode = patch.dbMode;
        }

        await this.saveRegistry();
        this.pushServerListUpdate();
        return instance;
    }

    public async deleteServer(slug: string, deleteFiles = false): Promise<void> {
        if (this.servers.size <= 1) {
            throw new Error('Cannot delete the last remaining server.');
        }
        const instance = this.servers.get(slug);
        if (!instance) {
            throw new Error(`Server '${slug}' not found.`);
        }

        await instance.shutdown(true);
        this.tokenToSlug.delete(instance.luaComToken);
        this.servers.delete(slug);
        this.registry.servers = this.registry.servers.filter((s) => s.slug !== slug);
        if (this.registry.defaultSlug === slug) {
            this.registry.defaultSlug = this.registry.servers[0].slug;
        }

        txGlobal.webServer?.webSocket?.removeServerRooms(slug);
        await (txGlobal.adminStore as any)?.removeServerSlug?.(slug);
        await this.saveRegistry();

        if (deleteFiles) {
            const resolvedDataPath = path.resolve(txHostConfig.dataPath);
            const resolvedProfile = path.resolve(instance.profilePath);
            const rel = path.relative(resolvedDataPath, resolvedProfile);
            if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
                await fsp.rm(resolvedProfile, { recursive: true, force: true });
            }
        }

        this.pushServerListUpdate();
    }

    public pushServerListUpdate() {
        txGlobal.webServer?.webSocket?.pushServerListUpdate();
    }

    public async shutdownAll() {
        if (this.serverListTimer) {
            clearInterval(this.serverListTimer);
            this.serverListTimer = null;
        }
        await Promise.allSettled(
            Array.from(this.servers.values()).map((srv) => srv.shutdown(true))
        );
        if (txGlobal.sharedDatabase) {
            try {
                txGlobal.sharedDatabase.handleShutdown();
            } catch {}
        }
    }

    private saveRegistrySync(data: ServersRegistryFile) {
        fs.writeFileSync(this.registryPath, JSON.stringify(data, null, 2), 'utf8');
    }

    private async saveRegistry() {
        await fsp.writeFile(this.registryPath, JSON.stringify(this.registry, null, 2), 'utf8');
    }
}
