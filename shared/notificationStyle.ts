export type NotificationPositionOverride =
    | 'default'
    | 'top-center'
    | 'top-left'
    | 'top-right'
    | 'bottom-center'
    | 'bottom-left'
    | 'bottom-right';

export type NotificationBorderMode = 'all' | 'left';

export type InGameNotificationStyle = {
    titleTemplate: string;
    position: NotificationPositionOverride;
    backgroundColor: string;
    backgroundEndColor: string;
    textColor: string;
    titleColor: string;
    borderColor: string;
    borderWidth: number;
    borderMode: NotificationBorderMode;
    borderRadius: number;
    maxWidth: number;
    fontSize: number;
    titleFontSize: number;
    opacity: number;
    backdropBlur: boolean;
    showIcon: boolean;
    soundEnabled: boolean;
    durationSeconds: number;
};

export const DEFAULT_ANNOUNCEMENT_STYLE: InGameNotificationStyle = {
    titleTemplate: '',
    position: 'default',
    backgroundColor: '#F5B041',
    backgroundEndColor: '',
    textColor: '#141414',
    titleColor: '#141414',
    borderColor: '#D48806',
    borderWidth: 0,
    borderMode: 'all',
    borderRadius: 6,
    maxWidth: 420,
    fontSize: 16,
    titleFontSize: 16,
    opacity: 100,
    backdropBlur: false,
    showIcon: true,
    soundEnabled: true,
    durationSeconds: 0,
};

export const DEFAULT_DIRECT_MESSAGE_STYLE: InGameNotificationStyle = {
    titleTemplate: '',
    position: 'default',
    backgroundColor: '#5BACE1',
    backgroundEndColor: '',
    textColor: '#111827',
    titleColor: '#111827',
    borderColor: '#2B7BBB',
    borderWidth: 0,
    borderMode: 'all',
    borderRadius: 6,
    maxWidth: 420,
    fontSize: 16,
    titleFontSize: 16,
    opacity: 100,
    backdropBlur: false,
    showIcon: true,
    soundEnabled: true,
    durationSeconds: 0,
};

export type NotificationStylePreset = {
    id: string;
    label: string;
    announcement: Partial<InGameNotificationStyle>;
    directMessage: Partial<InGameNotificationStyle>;
};

export const NOTIFICATION_STYLE_PRESETS: NotificationStylePreset[] = [
    {
        id: 'classic',
        label: 'Klasyczny txAdmin',
        announcement: { ...DEFAULT_ANNOUNCEMENT_STYLE },
        directMessage: { ...DEFAULT_DIRECT_MESSAGE_STYLE },
    },
    {
        id: 'dark-accent',
        label: 'Ciemny + Akcent',
        announcement: {
            backgroundColor: '#111827',
            backgroundEndColor: '#1F2937',
            textColor: '#F3F4F6',
            titleColor: '#FBBF24',
            borderColor: '#F59E0B',
            borderWidth: 4,
            borderMode: 'left',
            borderRadius: 10,
            opacity: 94,
            backdropBlur: true,
        },
        directMessage: {
            backgroundColor: '#111827',
            backgroundEndColor: '#1E293B',
            textColor: '#F3F4F6',
            titleColor: '#60A5FA',
            borderColor: '#3B82F6',
            borderWidth: 4,
            borderMode: 'left',
            borderRadius: 10,
            opacity: 94,
            backdropBlur: true,
        },
    },
    {
        id: 'glass',
        label: 'Minimal Glass',
        announcement: {
            backgroundColor: '#09090B',
            backgroundEndColor: '',
            textColor: '#FAFAFA',
            titleColor: '#FCD34D',
            borderColor: '#F59E0B',
            borderWidth: 1,
            borderMode: 'all',
            borderRadius: 12,
            opacity: 84,
            backdropBlur: true,
        },
        directMessage: {
            backgroundColor: '#09090B',
            backgroundEndColor: '',
            textColor: '#FAFAFA',
            titleColor: '#93C5FD',
            borderColor: '#3B82F6',
            borderWidth: 1,
            borderMode: 'all',
            borderRadius: 12,
            opacity: 84,
            backdropBlur: true,
        },
    },
    {
        id: 'red-alert',
        label: 'Karmazynowy / Fiolet',
        announcement: {
            backgroundColor: '#7F1D1D',
            backgroundEndColor: '#450A0A',
            textColor: '#FEF2F2',
            titleColor: '#FCA5A5',
            borderColor: '#EF4444',
            borderWidth: 2,
            borderMode: 'all',
            borderRadius: 10,
            opacity: 96,
            backdropBlur: true,
        },
        directMessage: {
            backgroundColor: '#3B0764',
            backgroundEndColor: '#1E1B4B',
            textColor: '#F5F3FF',
            titleColor: '#C4B5FD',
            borderColor: '#A855F7',
            borderWidth: 2,
            borderMode: 'all',
            borderRadius: 10,
            opacity: 96,
            backdropBlur: true,
        },
    },
];

export const normalizeNotificationStyle = (
    raw: Partial<InGameNotificationStyle> | undefined | null,
    defaults: InGameNotificationStyle,
): InGameNotificationStyle => {
    const merged = {
        ...defaults,
        ...(raw && typeof raw === 'object' ? raw : {}),
    };
    const clampNum = (v: unknown, min: number, max: number, fb: number) => {
        const n = typeof v === 'number' && Number.isFinite(v) ? v : fb;
        return Math.min(max, Math.max(min, n));
    };
    return {
        titleTemplate: typeof merged.titleTemplate === 'string' ? merged.titleTemplate : defaults.titleTemplate,
        position: (['default', 'top-center', 'top-left', 'top-right', 'bottom-center', 'bottom-left', 'bottom-right'] as const).includes(merged.position)
            ? merged.position
            : defaults.position,
        backgroundColor: typeof merged.backgroundColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(merged.backgroundColor)
            ? merged.backgroundColor
            : defaults.backgroundColor,
        backgroundEndColor: typeof merged.backgroundEndColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(merged.backgroundEndColor)
            ? merged.backgroundEndColor
            : '',
        textColor: typeof merged.textColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(merged.textColor)
            ? merged.textColor
            : defaults.textColor,
        titleColor: typeof merged.titleColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(merged.titleColor)
            ? merged.titleColor
            : defaults.titleColor,
        borderColor: typeof merged.borderColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(merged.borderColor)
            ? merged.borderColor
            : defaults.borderColor,
        borderWidth: clampNum(merged.borderWidth, 0, 12, defaults.borderWidth),
        borderMode: merged.borderMode === 'left' ? 'left' : 'all',
        borderRadius: clampNum(merged.borderRadius, 0, 32, defaults.borderRadius),
        maxWidth: clampNum(merged.maxWidth, 240, 800, defaults.maxWidth),
        fontSize: clampNum(merged.fontSize, 11, 28, defaults.fontSize),
        titleFontSize: clampNum(merged.titleFontSize, 11, 32, defaults.titleFontSize),
        opacity: clampNum(merged.opacity, 20, 100, defaults.opacity),
        backdropBlur: Boolean(merged.backdropBlur),
        showIcon: typeof merged.showIcon === 'boolean' ? merged.showIcon : defaults.showIcon,
        soundEnabled: typeof merged.soundEnabled === 'boolean' ? merged.soundEnabled : defaults.soundEnabled,
        durationSeconds: clampNum(merged.durationSeconds, 0, 120, defaults.durationSeconds),
    };
};

export const hexToRgba = (hex: string, alpha01: number): string => {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return hex;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha01)).toFixed(2)})`;
};

export const formatNotificationTitle = (
    template: string,
    author: string,
    fallbackTitle: string,
): string => {
    const trimmed = template.trim();
    if (!trimmed) return fallbackTitle;
    return trimmed.replaceAll('{author}', author);
};
