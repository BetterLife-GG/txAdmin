import React from "react";
import { useSnackbar } from "notistack";
import { useNuiEvent } from "./useNuiEvent";
import { Box, Typography } from "@mui/material";
import { useTranslate } from "react-polyglot";
import { getNotiDuration } from "../utils/getNotiDuration";
import {
  useAnnouncementStyleValue,
  useAnnounceNotiPosValue,
  useDirectMessageStyleValue,
} from "../state/server.state";
import {
  formatNotificationTitle,
  hexToRgba,
  InGameNotificationStyle,
} from "@shared/notificationStyle";

interface StyledNotificationProps {
  kind: "announcement" | "dm";
  title: string;
  message: string;
  notiStyle: InGameNotificationStyle;
}

const StyledNotification = React.forwardRef<HTMLDivElement, StyledNotificationProps>(
  ({ kind, title, message, notiStyle }, ref) => {
    const alpha = notiStyle.opacity / 100;
    const bgStart = hexToRgba(notiStyle.backgroundColor, alpha);
    const background = notiStyle.backgroundEndColor
      ? `linear-gradient(135deg, ${bgStart} 0%, ${hexToRgba(notiStyle.backgroundEndColor, alpha)} 100%)`
      : bgStart;

    const borderProp =
      notiStyle.borderWidth > 0
        ? notiStyle.borderMode === "left"
          ? { borderLeft: `${notiStyle.borderWidth}px solid ${notiStyle.borderColor}` }
          : { border: `${notiStyle.borderWidth}px solid ${notiStyle.borderColor}` }
        : {};

    return (
      <Box
        ref={ref}
        sx={{
          background,
          color: notiStyle.textColor,
          borderRadius: `${notiStyle.borderRadius}px`,
          maxWidth: `${notiStyle.maxWidth}px`,
          minWidth: 260,
          px: 2,
          py: 1.25,
          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)",
          backdropFilter: notiStyle.backdropBlur ? "blur(10px)" : undefined,
          WebkitBackdropFilter: notiStyle.backdropBlur ? "blur(10px)" : undefined,
          display: "flex",
          flexDirection: "column",
          gap: 0.4,
          ...borderProp,
        }}
      >
        <Typography
          sx={{
            fontWeight: 700,
            fontSize: `${notiStyle.titleFontSize}px`,
            lineHeight: 1.3,
            color: notiStyle.titleColor,
          }}
        >
          {title}
        </Typography>
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
          {notiStyle.showIcon &&
            (kind === "announcement" ? (
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                style={{
                  width: Math.max(18, notiStyle.fontSize + 4),
                  height: Math.max(18, notiStyle.fontSize + 4),
                  color: notiStyle.titleColor,
                  marginTop: "2px",
                  flexShrink: 0,
                }}
              >
                <path d="M12 5.99 19.53 19H4.47L12 5.99M12 2 1 21h22L12 2zm1 14h-2v2h2v-2zm0-6h-2v4h2v-4z" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                style={{
                  width: Math.max(18, notiStyle.fontSize + 4),
                  height: Math.max(18, notiStyle.fontSize + 4),
                  color: notiStyle.titleColor,
                  marginTop: "2px",
                  flexShrink: 0,
                }}
              >
                <path d="M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z" />
              </svg>
            ))}
          <Typography
            sx={{
              fontSize: `${notiStyle.fontSize}px`,
              lineHeight: 1.4,
              color: notiStyle.textColor,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {message}
          </Typography>
        </Box>
      </Box>
    );
  }
);

export interface AddAnnounceData {
  message: string;
  author: string;
  isDirectMessage?: boolean;
}

const resolveAnchorOrigin = (
  posOverride: InGameNotificationStyle["position"],
  defaultPos: { vertical: "top" | "bottom"; horizontal: "left" | "right" | "center" },
) => {
  if (!posOverride || posOverride === "default") return defaultPos;
  const [vertical, horizontal] = posOverride.split("-") as [
    "top" | "bottom",
    "left" | "right" | "center",
  ];
  if (
    (vertical === "top" || vertical === "bottom") &&
    (horizontal === "left" || horizontal === "right" || horizontal === "center")
  ) {
    return { vertical, horizontal };
  }
  return defaultPos;
};

const announcementSound = new Audio("sounds/announcement.mp3");
const messageSound = new Audio("sounds/message.mp3");

export const useHudListenersService = () => {
  const { enqueueSnackbar } = useSnackbar();
  const t = useTranslate();
  const notiPos = useAnnounceNotiPosValue();
  const announcementStyle = useAnnouncementStyleValue();
  const directMessageStyle = useDirectMessageStyleValue();

  useNuiEvent<AddAnnounceData>("addAnnounceMessage", ({ message, author }) => {
    if (announcementStyle.soundEnabled) {
      announcementSound.play().catch(() => {});
    }
    const title = formatNotificationTitle(
      announcementStyle.titleTemplate,
      author,
      t("nui_menu.misc.announcement_title", { author }),
    );
    const autoHideDuration =
      announcementStyle.durationSeconds > 0
        ? announcementStyle.durationSeconds * 1000
        : getNotiDuration(message) * 1000;
    enqueueSnackbar(message, {
      autoHideDuration,
      anchorOrigin: resolveAnchorOrigin(announcementStyle.position, notiPos),
      content: () => (
        <StyledNotification
          kind="announcement"
          title={title}
          message={message}
          notiStyle={announcementStyle}
        />
      ),
    });
  });

  useNuiEvent<AddAnnounceData>("addDirectMessage", ({ message, author }) => {
    if (directMessageStyle.soundEnabled) {
      messageSound.play().catch(() => {});
    }
    const title = formatNotificationTitle(
      directMessageStyle.titleTemplate,
      author,
      t("nui_menu.misc.directmessage_title", { author }),
    );
    const autoHideDuration =
      directMessageStyle.durationSeconds > 0
        ? directMessageStyle.durationSeconds * 1000
        : getNotiDuration(message) * 1000 * 2;
    enqueueSnackbar(message, {
      autoHideDuration,
      anchorOrigin: resolveAnchorOrigin(directMessageStyle.position, notiPos),
      content: () => (
        <StyledNotification
          kind="dm"
          title={title}
          message={message}
          notiStyle={directMessageStyle}
        />
      ),
    });
  });
};
