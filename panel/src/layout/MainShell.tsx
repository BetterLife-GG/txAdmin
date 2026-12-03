import { useEventListener } from 'usehooks-ts';
import MainRouter from "./MainRouter";
import { useCsrfToken, useExpireAuthData, useSetAuthData } from '../hooks/auth';
import { Header } from './Header';
import { ServerSidebar } from './ServerSidebar/ServerSidebar';
import { PlayerlistSidebar } from './PlayerlistSidebar/PlayerlistSidebar';
import MainSheets from './MainSheets';
import WarningBar from './WarningBar';
import ConfirmDialog from '@/components/ConfirmDialog';
import PromptDialog from '@/components/PromptDialog';
import TxToaster from '@/components/TxToaster';
import AccountDialog from './AccountDialog';
import { useOpenAccountModal } from '@/hooks/dialogs';
import PlayerModal from './PlayerModal/PlayerModal';
import { playerModalUrlParam, useOpenPlayerModal } from '@/hooks/playerModal';
import { navigate as setLocation } from 'wouter/use-browser-location';
import MainSocket from './MainSocket';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useToggleTheme } from '@/hooks/theme';
import { hotkeyEventListener } from '@/lib/hotkeyEventListener';
import ActionModal from './ActionModal/ActionModal';
import { useEffect } from 'react';
import { actionModalUrlParam, useOpenActionModal } from '@/hooks/actionModal';
import { Router } from 'wouter';
import { SWRConfig } from 'swr';
import {
    extractServerSlugFromPath,
    getActiveServerSlug,
    persistActiveServerSlug,
    useActiveServerSlug,
    useServersList,
    useSetServersList,
} from '@/hooks/servers';
import type { ReactAuthDataType } from '@shared/authApiTypes';
import type { ServerSummaryType } from '@shared/multiServerTypes';


export default function MainShell() {
    const expireSession = useExpireAuthData();
    const setAuthData = useSetAuthData();
    const csrfToken = useCsrfToken();
    const openAccountModal = useOpenAccountModal();
    const openPlayerModal = useOpenPlayerModal();
    const openActionModal = useOpenActionModal();
    const toggleTheme = useToggleTheme();

    const [activeServerSlug, setActiveServerSlug] = useActiveServerSlug();
    const serversList = useServersList();
    const setServersList = useSetServersList();

    // Fetch accessible servers list on mount (needed right after login without full reload)
    useEffect(() => {
        if (!window.txConsts.isWebInterface || !csrfToken) return;
        fetch('/servers', {
            headers: {
                'Accept': 'application/json',
                'X-TxAdmin-CsrfToken': csrfToken,
            },
        })
            .then((r) => r.json())
            .then((data: { servers?: ServerSummaryType[]; logout?: boolean }) => {
                if (data?.servers && Array.isArray(data.servers)) {
                    setServersList(data.servers);
                }
            })
            .catch(() => {});
    }, [csrfToken]);

    // Ensure URL has /s/<slug>/ prefix and activeServerSlug stays synced with URL + valid servers
    useEffect(() => {
        if (!window.txConsts.isWebInterface) return;

        const syncUrlWithServer = async () => {
            const validSlugs = new Set(serversList.map((s) => s.slug));
            const pathSlug = extractServerSlugFromPath(window.location.pathname);
            const isAuthPath = (p: string) => p.startsWith('/login') || p.startsWith('/addMaster');

            let targetSlug = activeServerSlug;
            if (pathSlug) {
                const subAfterSlug = window.location.pathname.slice(`/s/${pathSlug}`.length) || '/';
                if (isAuthPath(subAfterSlug)) {
                    window.history.replaceState(null, '', `/s/${pathSlug}/`);
                    window.dispatchEvent(new PopStateEvent('popstate'));
                    return;
                }
                if (validSlugs.size === 0 || validSlugs.has(pathSlug)) {
                    targetSlug = pathSlug;
                } else {
                    targetSlug = serversList[0]?.slug ?? 'default';
                    const nextUrl = `/s/${targetSlug}/`;
                    persistActiveServerSlug(targetSlug);
                    setActiveServerSlug(targetSlug);
                    window.history.replaceState(null, '', nextUrl);
                    window.dispatchEvent(new PopStateEvent('popstate'));
                    return;
                }
            } else {
                if (validSlugs.size > 0 && !validSlugs.has(targetSlug)) {
                    targetSlug = serversList[0].slug;
                }
                const rawPath = window.location.pathname;
                const isFromAuth = isAuthPath(rawPath);
                const subPath = (rawPath === '/' || isFromAuth) ? '/' : rawPath;
                const suffix = isFromAuth ? '' : `${window.location.search}${window.location.hash}`;
                const nextUrl = `/s/${targetSlug}${subPath}${suffix}`;
                persistActiveServerSlug(targetSlug);
                setActiveServerSlug(targetSlug);
                window.history.replaceState(null, '', nextUrl);
                window.dispatchEvent(new PopStateEvent('popstate'));
            }

            if (targetSlug !== activeServerSlug) {
                persistActiveServerSlug(targetSlug);
                setActiveServerSlug(targetSlug);
                if (csrfToken) {
                    try {
                        const resp = await fetch('/auth/self', {
                            headers: {
                                'Accept': 'application/json',
                                'X-TxAdmin-CsrfToken': csrfToken,
                                'X-TxAdmin-Server': targetSlug,
                            },
                        });
                        const data = await resp.json() as ReactAuthDataType & { logout?: boolean };
                        if (data && !data.logout && data.name) {
                            setAuthData(data);
                        }
                    } catch {}
                }
            }
        };

        syncUrlWithServer();
        const onPopState = () => {
            syncUrlWithServer();
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, [serversList, activeServerSlug, csrfToken]);

    //Listener for messages from child iframes (legacy routes) or other sources
    useEventListener('message', (e: TxMessageEvent) => {
        if (e.data.type === 'logoutNotice') {
            expireSession('child iframe', 'got logoutNotice');
        } else if (e.data.type === 'openAccountModal') {
            openAccountModal();
        } else if (e.data.type === 'openPlayerModal') {
            openPlayerModal(e.data.ref);
        } else if (e.data.type === 'navigateToPage') {
            const href = e.data.href.startsWith('/') ? e.data.href : '/' + e.data.href;
            const target = window.txConsts.isWebInterface ? `/s/${getActiveServerSlug()}${href}` : href;
            setLocation(target);
        } else if (e.data.type === 'globalHotkey' && e.data.action === 'toggleLightMode') {
            toggleTheme();
        }
    });

    //auto open the player or action modals
    useEffect(() => {
        const pageUrl = new URL(window.location.toString());
        const playerModalRef = pageUrl.searchParams.get(playerModalUrlParam);
        const actionModalRef = pageUrl.searchParams.get(actionModalUrlParam);
        if (!playerModalRef && !actionModalRef) return;

        if (playerModalRef) {
            if (playerModalRef.includes('#')) {
                const [mutex, rawNetid] = playerModalRef.split('#');
                const netid = parseInt(rawNetid);
                if (mutex.length && rawNetid.length && !isNaN(netid)) {
                    return openPlayerModal({ mutex, netid });
                }
            } else if (playerModalRef.length) {
                return openPlayerModal({ license: playerModalRef });
            }
        } else if (actionModalRef && actionModalRef.length) {
            return openActionModal(actionModalRef);
        }

        //Remove the query params
        pageUrl.searchParams.delete(playerModalUrlParam);
        pageUrl.searchParams.delete(actionModalUrlParam);
        window.history.replaceState({}, '', pageUrl);
    }, []);

    //Listens to hotkeys (doesn't work if the focus is on an iframe)
    useEventListener('keydown', hotkeyEventListener);

    const routerBase = window.txConsts.isWebInterface ? `/s/${activeServerSlug}` : '';

    return (
        <Router base={routerBase}>
            <SWRConfig key={`swr:${activeServerSlug}`} value={{ provider: () => new Map() }}>
                <TooltipProvider delayDuration={300} disableHoverableContent={true}>
                    <Header />
                    <div className="md:px-3 min-h-full pt-[var(--page-pt)] pb-[var(--page-pb)] w-full max-w-[1920px] mx-auto flex flex-row gap-4">
                        <ServerSidebar key={`sb:${activeServerSlug}`} />
                        <main className="flex flex-1 min-h-contentvh min-w-[360px]">
                            <MainRouter key={`mr:${activeServerSlug}`} />
                        </main>
                        {window.txConsts.isWebInterface && <PlayerlistSidebar key={`pl:${activeServerSlug}`} />}
                    </div>

                    <MainSheets />
                    <WarningBar />
                    <ConfirmDialog />
                    <PromptDialog />
                    <TxToaster />
                    <AccountDialog />
                    <PlayerModal key={`pm:${activeServerSlug}`} />
                    <ActionModal key={`am:${activeServerSlug}`} />
                    <MainSocket key={`sock:${activeServerSlug}`} />
                </TooltipProvider>
            </SWRConfig>
        </Router>
    );
}
