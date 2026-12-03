const modulename = 'GlobalConfig';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { txHostConfig } from '@core/globalData';
import consoleFactory from '@lib/console';
import type { GlobalConfigSettingsType } from '@shared/multiServerTypes';

const console = consoleFactory(modulename);

const globalConfigSchema = z.object({
    version: z.number().default(1),
    discordOAuth: z.object({
        clientId: z.string().trim().nullable().default(null),
        clientSecret: z.string().trim().nullable().default(null),
    }).default({ clientId: null, clientSecret: null }),
    webServer: z.object({
        limiterMinutes: z.number().int().min(1).max(1440).default(15),
        limiterAttempts: z.number().int().min(1).max(1000).default(15),
        disableNuiSourceCheck: z.boolean().default(false),
    }).default({ limiterMinutes: 15, limiterAttempts: 15, disableNuiSourceCheck: false }),
    defaultLanguage: z.string().min(1).default('en'),
});

export type GlobalConfigFile = z.infer<typeof globalConfigSchema>;

export default class GlobalConfigStore {
    public readonly configPath: string;
    public data: GlobalConfigFile;

    constructor(seedProfilePaths: string[] = []) {
        this.configPath = path.join(txHostConfig.dataPath, 'globalConfig.json');
        this.data = this.loadOrInitialize(seedProfilePaths);
    }

    private loadOrInitialize(seedProfilePaths: string[]): GlobalConfigFile {
        if (fs.existsSync(this.configPath)) {
            try {
                const raw = fs.readFileSync(this.configPath, 'utf8');
                const parsed = globalConfigSchema.safeParse(JSON.parse(raw));
                if (parsed.success) {
                    return parsed.data;
                }
                console.warn('Invalid globalConfig.json schema, merging with defaults.');
                return globalConfigSchema.parse({});
            } catch (error) {
                console.warn(`Failed to read globalConfig.json: ${(error as Error).message}`);
                return globalConfigSchema.parse({});
            }
        }

        // First boot migration: seed global Discord OAuth2 & WebServer config from existing profiles
        const initial = globalConfigSchema.parse({});
        for (const pPath of seedProfilePaths) {
            const cfgPath = path.join(pPath, 'config.json');
            if (!fs.existsSync(cfgPath)) continue;
            try {
                const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
                if (!initial.discordOAuth.clientId && cfg?.discordBot?.oauthClientId) {
                    initial.discordOAuth.clientId = String(cfg.discordBot.oauthClientId);
                }
                if (!initial.discordOAuth.clientSecret && cfg?.discordBot?.oauthClientSecret) {
                    initial.discordOAuth.clientSecret = String(cfg.discordBot.oauthClientSecret);
                }
                if (typeof cfg?.webServer?.limiterMinutes === 'number') {
                    initial.webServer.limiterMinutes = cfg.webServer.limiterMinutes;
                }
                if (typeof cfg?.webServer?.limiterAttempts === 'number') {
                    initial.webServer.limiterAttempts = cfg.webServer.limiterAttempts;
                }
                if (typeof cfg?.webServer?.disableNuiSourceCheck === 'boolean') {
                    initial.webServer.disableNuiSourceCheck = cfg.webServer.disableNuiSourceCheck;
                }
                if (typeof cfg?.general?.language === 'string' && cfg.general.language) {
                    initial.defaultLanguage = cfg.general.language;
                }
            } catch {
                // ignore broken profile json during seed
            }
        }

        this.saveSync(initial);
        return initial;
    }

    public getSettings(): GlobalConfigSettingsType {
        return {
            discordOAuth: {
                clientId: this.data.discordOAuth.clientId,
                clientSecret: this.data.discordOAuth.clientSecret,
            },
            webServer: {
                limiterMinutes: this.data.webServer.limiterMinutes,
                limiterAttempts: this.data.webServer.limiterAttempts,
                disableNuiSourceCheck: this.data.webServer.disableNuiSourceCheck,
            },
            defaultLanguage: this.data.defaultLanguage,
        };
    }

    public async updateSettings(partial: Partial<GlobalConfigSettingsType>): Promise<GlobalConfigSettingsType> {
        const merged = {
            ...this.data,
            discordOAuth: {
                ...this.data.discordOAuth,
                ...(partial.discordOAuth ?? {}),
            },
            webServer: {
                ...this.data.webServer,
                ...(partial.webServer ?? {}),
            },
            defaultLanguage: partial.defaultLanguage ?? this.data.defaultLanguage,
        };
        const validated = globalConfigSchema.parse(merged);
        this.data = validated;
        await fsp.writeFile(this.configPath, JSON.stringify(this.data, null, 2), 'utf8');
        return this.getSettings();
    }

    private saveSync(cfg: GlobalConfigFile) {
        try {
            fs.writeFileSync(this.configPath, JSON.stringify(cfg, null, 2), 'utf8');
        } catch (error) {
            console.warn(`Failed to save globalConfig.json: ${(error as Error).message}`);
        }
    }
}
