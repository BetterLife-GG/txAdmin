import { LocaleType } from "@shared/localeMap";
import {
  DEFAULT_ANNOUNCEMENT_STYLE,
  DEFAULT_DIRECT_MESSAGE_STYLE,
  InGameNotificationStyle,
  normalizeNotificationStyle,
} from "@shared/notificationStyle";
import { atom, selector, useRecoilValue, useSetRecoilState } from "recoil";
import config from "../utils/config.json";

interface OneSyncCtx {
  type: null | string;
  status: boolean;
}


export interface ServerCtx {
  oneSync: OneSyncCtx;
  projectName: null | string;
  maxClients: number;
  locale: string;
  localeData: LocaleType | boolean;
  switchPageKey: string;
  announceNotiPos: string;
  txAdminVersion: string;
  alignRight: boolean;
  announcementStyle?: Partial<InGameNotificationStyle> | false;
  directMessageStyle?: Partial<InGameNotificationStyle> | false;
}

const serverCtx = atom<ServerCtx>({
  key: "serverCtx",
  default: config.serverCtx,
});

export const useServerCtxValue = () => useRecoilValue(serverCtx);

export const useSetServerCtx = () => useSetRecoilState(serverCtx);

interface AnnounceNotiLocation {
  vertical: "top" | "bottom";
  horizontal: "left" | "right" | "center";
}

const verifyNotiLocation = (pos: { vertical: string, horizontal: string }) => {
  if (pos.vertical !== "top" && pos.vertical !== "bottom") {
    throw new Error(
      `Notification vertical position must be "top" or "bottom", but got ${pos.vertical}`
    );
  }

  if (
    pos.horizontal !== "left" &&
    pos.horizontal !== "right" &&
    pos.horizontal !== "center"
  ) {
    throw new Error(
      `Notification horizontal position must be "left", "right" or "center", but got ${pos.horizontal}`
    );
  }

  return pos as AnnounceNotiLocation;
};

const notiLocationSelector = selector<AnnounceNotiLocation>({
  key: "notiLocation",
  get: ({ get }) => {
    const notiTgtRaw = get(serverCtx).announceNotiPos;
    const [vertical, horizontal] = notiTgtRaw.split("-");

    try {
      return verifyNotiLocation({ vertical, horizontal });
    } catch (e) {
      console.error(e);
      return { vertical: "top", horizontal: "center" } satisfies AnnounceNotiLocation;
    }
  },
});

export const useAnnounceNotiPosValue = () =>
  useRecoilValue(notiLocationSelector);

const announcementStyleSelector = selector<InGameNotificationStyle>({
  key: "announcementStyle",
  get: ({ get }) => {
    const raw = get(serverCtx).announcementStyle;
    return normalizeNotificationStyle(
      raw && typeof raw === "object" ? raw : undefined,
      DEFAULT_ANNOUNCEMENT_STYLE,
    );
  },
});

const directMessageStyleSelector = selector<InGameNotificationStyle>({
  key: "directMessageStyle",
  get: ({ get }) => {
    const raw = get(serverCtx).directMessageStyle;
    return normalizeNotificationStyle(
      raw && typeof raw === "object" ? raw : undefined,
      DEFAULT_DIRECT_MESSAGE_STYLE,
    );
  },
});

export const useAnnouncementStyleValue = () =>
  useRecoilValue(announcementStyleSelector);

export const useDirectMessageStyleValue = () =>
  useRecoilValue(directMessageStyleSelector);
