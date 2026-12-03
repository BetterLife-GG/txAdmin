import type { FxMonitorHealth, TxConfigState } from './enums';

export const SERVER_SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{0,31}$/;

export type ServerDbMode = 'shared' | 'isolated';

export type ServerSummaryType = {
    slug: string;
    name: string;
    profileName: string;
    profilePath: string;
    dbMode: ServerDbMode;
    customFxsPath?: string;
    autoStart?: boolean;
    order: number;
    status: FxMonitorHealth;
    configState: TxConfigState;
    playerCount: number;
    playerSlots: number | null;
    isChildAlive: boolean;
    isIdle: boolean;
    uptime: number;
    serverName: string;
};

export type CreateServerReq = {
    slug: string;
    name: string;
    dbMode: ServerDbMode;
    customFxsPath?: string;
    importProfileName?: string;
};

export type UpdateServerReq = {
    slug?: string;
    name?: string;
    dbMode?: ServerDbMode;
    customFxsPath?: string | null;
    autoStart?: boolean;
};

export type GlobalConfigSettingsType = {
    discordOAuth: {
        clientId: string | null;
        clientSecret: string | null;
    };
    webServer: {
        limiterMinutes: number;
        limiterAttempts: number;
        disableNuiSourceCheck: boolean;
    };
    defaultLanguage: string;
};

export type AdminServerPermissionsMap = Record<string, string[]>;
