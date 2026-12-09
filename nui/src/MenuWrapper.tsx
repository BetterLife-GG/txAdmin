import React, { useEffect } from "react";
import "./App.css";
import { useNuiListenerService } from "./hooks/useNuiListenersService";
import { useHudListenersService } from "./hooks/useHudListenersService";
import { I18n } from "react-polyglot";
import { useServerCtxValue } from "./state/server.state";
import { fetchNui } from "./utils/fetchNui";
import { useLocale } from "./hooks/useLocale";

class NotificationErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

const NotificationsHost: React.FC = () => {
  useNuiListenerService();
  useHudListenersService();

  useEffect(() => {
    fetchNui("reactLoaded").catch(() => {});
  }, []);

  return null;
};

const MenuWrapper: React.FC = () => {
  const serverCtx = useServerCtxValue();
  const localeSelected = useLocale();

  return (
    <NotificationErrorBoundary>
      <I18n
        locale={serverCtx.locale}
        messages={localeSelected}
        allowMissing={false}
      >
        <NotificationsHost />
      </I18n>
    </NotificationErrorBoundary>
  );
};

export default MenuWrapper;
