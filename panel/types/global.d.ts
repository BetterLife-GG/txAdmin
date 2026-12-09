import type { InjectedTxConsts } from '@shared/otherTypes';

export type GlobalHotkeyAction = 'focus_playerlist_search' | 'toggle_theme';

export type PlayerModalRefType = (
  | { mutex: string; netid: number }
  | { license: string }
  | { discordId: string; cid?: number; displayName?: string }
) & { initialTab?: 'live' | 'characters' | 'inventory' | 'blactions' | 'info' | 'ban' };

declare global {
  interface Window {
    nuiSystemLanguages?: string | string[];
    invokeNative?: (nativeName: string, ...args: any[]) => void;

    txIsMobile: boolean;
    txBrowserLocale: string | string[];
    txBrowserHour12: boolean;

    txConsts: InjectedTxConsts;
  }
}

export {};
