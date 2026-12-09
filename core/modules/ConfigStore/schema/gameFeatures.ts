import { z } from "zod";
import { typeDefinedConfig } from "./utils";
import { SYM_FIXER_DEFAULT } from "@lib/symbols";
import {
    DEFAULT_ANNOUNCEMENT_STYLE,
    DEFAULT_DIRECT_MESSAGE_STYLE,
} from "@shared/notificationStyle";


const menuEnabled = typeDefinedConfig({
    name: 'Menu Enabled',
    default: true,
    validator: z.boolean(),
    fixer: SYM_FIXER_DEFAULT,
});

const menuAlignRight = typeDefinedConfig({
    name: 'Align Menu Right',
    default: false,
    validator: z.boolean(),
    fixer: SYM_FIXER_DEFAULT,
});

const menuPageKey = typeDefinedConfig({
    name: 'Menu Page Switch Key',
    default: 'Tab',
    validator: z.string().min(1),
    fixer: SYM_FIXER_DEFAULT,
});

const playerModePtfx = typeDefinedConfig({
    name: 'Player Mode Change Effect',
    default: true,
    validator: z.boolean(),
    fixer: SYM_FIXER_DEFAULT,
});

const hideAdminInPunishments = typeDefinedConfig({
    name: 'Hide Admin Name In Punishments',
    default: true,
    validator: z.boolean(),
    fixer: SYM_FIXER_DEFAULT,
});

const hideAdminInMessages = typeDefinedConfig({
    name: 'Hide Admin Name In Messages',
    default: false,
    validator: z.boolean(),
    fixer: SYM_FIXER_DEFAULT,
});

const hideDefaultAnnouncement = typeDefinedConfig({
    name: 'Hide Announcement Notifications',
    default: false,
    validator: z.boolean(),
    fixer: SYM_FIXER_DEFAULT,
});

const hideDefaultDirectMessage = typeDefinedConfig({
    name: 'Hide Direct Message Notification',
    default: false,
    validator: z.boolean(),
    fixer: SYM_FIXER_DEFAULT,
});

const hideDefaultWarning = typeDefinedConfig({
    name: 'Hide Warning Notification',
    default: false,
    validator: z.boolean(),
    fixer: SYM_FIXER_DEFAULT,
});

const hideDefaultScheduledRestartWarning = typeDefinedConfig({
    name: 'Hide Scheduled Restart Warnings',
    default: false,
    validator: z.boolean(),
    fixer: SYM_FIXER_DEFAULT,
});


const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const notificationStyleSchema = z.object({
    titleTemplate: z.string().max(120).default(''),
    position: z.enum(['default', 'top-center', 'top-left', 'top-right', 'bottom-center', 'bottom-left', 'bottom-right']).default('default'),
    backgroundColor: hexColorSchema,
    backgroundEndColor: z.union([z.literal(''), hexColorSchema]).default(''),
    textColor: hexColorSchema,
    titleColor: hexColorSchema,
    borderColor: hexColorSchema,
    borderWidth: z.number().int().min(0).max(12),
    borderMode: z.enum(['all', 'left']).default('all'),
    borderRadius: z.number().int().min(0).max(32),
    maxWidth: z.number().int().min(240).max(800),
    fontSize: z.number().int().min(11).max(28),
    titleFontSize: z.number().int().min(11).max(32),
    opacity: z.number().int().min(20).max(100),
    backdropBlur: z.boolean().default(false),
    showIcon: z.boolean().default(true),
    soundEnabled: z.boolean().default(true),
    durationSeconds: z.number().int().min(0).max(120).default(0),
});

const scheduledRestartAuthor = typeDefinedConfig({
    name: 'Scheduled Restart Author Name',
    default: 'Serwer',
    validator: z.string().trim().min(1).max(64),
    fixer: SYM_FIXER_DEFAULT,
});

const announcementStyle = typeDefinedConfig({
    name: 'Announcement Notification Style',
    default: DEFAULT_ANNOUNCEMENT_STYLE,
    validator: notificationStyleSchema,
    fixer: SYM_FIXER_DEFAULT,
});

const directMessageStyle = typeDefinedConfig({
    name: 'Direct Message Notification Style',
    default: DEFAULT_DIRECT_MESSAGE_STYLE,
    validator: notificationStyleSchema,
    fixer: SYM_FIXER_DEFAULT,
});

export default {
    menuEnabled,
    menuAlignRight,
    menuPageKey,
    playerModePtfx,
    hideAdminInPunishments,
    hideAdminInMessages,
    hideDefaultAnnouncement,
    hideDefaultDirectMessage,
    hideDefaultWarning,
    hideDefaultScheduledRestartWarning,
    scheduledRestartAuthor,
    announcementStyle,
    directMessageStyle,
} as const;
