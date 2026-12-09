export interface BlAdminWatchData {
    reason?: string | null;
    markedBy?: string | null;
    markedByName?: string | null;
    createdAt?: string | null;
}

export interface BlAdminVehicleTelemetry {
    netId: number;
    plate: string;
    model: number;
    type?: string | null;
    engineHealth: number;
    bodyHealth: number;
    locked: boolean;
    dbId?: number | null;
}

export interface BlAdminPlayerTelemetry {
    serverId: number;
    name: string;
    discordId?: string | null;
    cid?: number | null;
    charName?: string | null;
    health: number;
    maxHealth: number;
    armor: number;
    maxArmor: number;
    ping: number;
    bucket: number;
    coords: { x: number; y: number; z: number };
    heading: number;
    speed: number;
    statusLabel: string;
    handcuffed: boolean;
    dead: boolean;
    bagOnHead: boolean;
    adminInvisible: boolean;
    weaponHash: number;
    activeDuty?: { index?: string; label?: string } | string | null;
    cash: number;
    bankBalance?: number | null;
    bankAccount?: string | null;
    vehicle?: BlAdminVehicleTelemetry | null;
    watchData?: BlAdminWatchData | null;
    gameTime?: number;
}

export interface BlAdminWatchlistEntry {
    discordId: string;
    reason?: string | null;
    markedBy?: string | null;
    markedByName?: string | null;
    createdAt?: string | null;
    charactersCount: number;
    sampleCharName?: string | null;
    online: boolean;
    serverId?: number | null;
    telemetry?: BlAdminPlayerTelemetry | null;
}

export interface BlAdminEvidenceItem {
    id: string;
    kind: 'screenshot' | 'video';
    url: string;
    targetId: number;
    targetName: string;
    discordId?: string | null;
    capturedBy: string;
    capturedAt: number;
    duration?: number;
    note?: string;
}

export interface BlAdminReport {
    reportId: number;
    author: {
        serverId: number;
        character?: any;
        userInfo?: { username: string; discord?: string };
    };
    message: string;
    created: string;
    resolved: boolean;
    resolver?: string | null;
    claimedBy?: string | null;
}

export interface BlAdminWorldState {
    hour: number;
    minute: number;
    weather: string;
    nextWeather: string;
    weatherLabel: string;
    freezeTime: boolean;
    freezeWeather: boolean;
    blackout: boolean;
    currentFront?: string | null;
    currentFrontStage?: number | null;
    currentFrontDir?: 'H' | 'V' | null;
}

export interface BlAdminDbCharacterJob {
    job: string;
    jobLabel: string;
    jobType?: string;
    grade: number;
    gradeLabel: string;
    salary: number;
    hiredAt?: string | null;
    companyAccountId?: number | null;
}

export interface BlAdminDbBankTransaction {
    id: number;
    sender?: string | null;
    senderName?: string | null;
    recipient?: string | null;
    recipientName?: string | null;
    title?: string | null;
    amount: number;
    method?: string | null;
    date?: string | null;
}

export interface BlAdminDbBankAccount {
    id: number;
    cid?: number | null;
    bank: string;
    account: string;
    balance: number;
    phoneNumber?: string | null;
    companyLabel?: string | null;
    isCompany: boolean;
    transactions: BlAdminDbBankTransaction[];
}

export interface BlAdminDbInventoryItem {
    id: number;
    name: string;
    count: number;
    slot: number;
    damage?: number | null;
    meta?: Record<string, any> | null;
}

export interface BlAdminDbCharacter {
    cid: number;
    firstname: string;
    middlename?: string | null;
    lastname: string;
    fullName: string;
    nationality?: string | null;
    dateofbirth?: string | null;
    birthplace?: string | null;
    sex?: string | null;
    height?: number | null;
    disabled: boolean;
    playtime: number;
    createdAt?: string | null;
    lastPlayed?: string | null;
    online: boolean;
    onlineServerId?: number | null;
    basicNeeds?: Record<string, number> | null;
    position: { x: number; y: number; z: number; heading: number; property?: string | null };
    jobs: BlAdminDbCharacterJob[];
    bankAccounts: BlAdminDbBankAccount[];
    vehicles: any[];
    inventory?: {
        name: string;
        label: string;
        maxWeight: number;
        slotsCount: number;
        items: BlAdminDbInventoryItem[];
    } | null;
}

export interface BlAdminDbAccountInspect {
    discordId: string;
    online: boolean;
    onlineServerId?: number | null;
    onlineName?: string | null;
    telemetry?: BlAdminPlayerTelemetry | null;
    watchData?: BlAdminWatchData | null;
    characters: BlAdminDbCharacter[];
    jobsCatalog: {
        index: string;
        label: string;
        type: string;
        grades: { id: number; label: string; salary: number }[];
    }[];
    registeredItems: {
        name: string;
        label: string;
        weight: number;
        stackable: boolean;
        icon?: string;
    }[];
}
