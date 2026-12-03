import * as React from 'react';
import {
    NavigationMenu,
    NavigationMenuContent,
    NavigationMenuItem,
    NavigationMenuLink,
    NavigationMenuList,
    NavigationMenuTrigger
} from '@/components/ui/navigation-menu';
import { cn } from '@/lib/utils';
import { useRoute } from 'wouter';
import MainPageLink from '@/components/MainPageLink';
import { cva } from 'class-variance-authority';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAdminPerms } from '@/hooks/auth';
import { useActiveServerSummary } from '@/hooks/servers';

function ScopeTag({ scope }: { scope: 'global' | 'local' }) {
    if (scope === 'global') {
        return (
            <span className="inline-flex items-center rounded border border-sky-500/40 bg-sky-500/10 px-1.5 py-0 text-[10px] font-medium leading-4 text-sky-400 shrink-0">
                Global
            </span>
        );
    }
    return (
        <span className="inline-flex items-center rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] font-medium leading-4 text-amber-500 shrink-0">
            Local
        </span>
    );
}

const buttonVariants = cva(
    `group inline-flex h-10 w-max items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors focus:outline-none disabled:pointer-events-none disabled:opacity-50 ring-offset-background  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`,
    {
        variants: {
            variant: {
                default: "hover:bg-primary hover:text-primary-foreground",
                secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
            },
        },
    }
);

type HeaderMenuLinkProps = {
    href: string;
    children: React.ReactNode;
    className?: string;
    disabled?: boolean;
};
function HeaderMenuLink(props: HeaderMenuLinkProps) {
    const [isActive] = useRoute(props.href);
    return (
        <NavigationMenuLink asChild active={isActive}>
            {props.disabled ? (
                <Tooltip>
                    <TooltipTrigger className="cursor-help">
                        <a className={cn(
                            buttonVariants({ variant: 'default' }),
                            "pointer-events-none opacity-50",
                            props.className,
                        )}>
                            {props.children}
                        </a>
                    </TooltipTrigger>
                    <TooltipContent side='bottom' className="text-destructive-inline text-center">
                        You do not have permission <br />
                        to access this page.
                    </TooltipContent>
                </Tooltip>
            ) : (
                <MainPageLink
                    href={props.href}
                    isActive={isActive}
                    className={cn(
                        buttonVariants({ variant: isActive ? 'secondary' : 'default' }),
                        props.className,
                    )}
                >
                    {props.children}
                </MainPageLink>
            )}
        </NavigationMenuLink>
    );
}

function HeaderMenuItem(props: HeaderMenuLinkProps) {
    return (
        <NavigationMenuItem>
            <HeaderMenuLink href={props.href} disabled={props.disabled} className={props.className}>
                {props.children}
            </HeaderMenuLink>
        </NavigationMenuItem>
    );
}


//NOTE: breaking NavigationMenuItem into a separate menu because the dropdown is positioned wrong otherwise
export default function DesktopNavbar() {
    const { hasPerm } = useAdminPerms();
    const activeServer = useActiveServerSummary();
    const isIsolatedDb = activeServer?.dbMode === 'isolated';
    const dbScopeTitle = isIsolatedDb
        ? 'Local (Isolated DB): stored only in this server profile'
        : 'Shared DB: shared across servers configured with Shared DB mode';

    return (
        <div className='space-x-1 flex flex-row select-none'>
            <NavigationMenu>
                <NavigationMenuList>
                    {/* TODO: copypaste for new menu items */}
                    {/* <DynamicNewItem featName='xxxxxxxx' durationDays={7}>
                        <div className="ml-1 mb-2 rounded-md size-2 bg-accent" />
                    </DynamicNewItem> */}
                    <HeaderMenuItem href="/players">
                        <span title={dbScopeTitle}>Players</span>
                    </HeaderMenuItem>
                    <HeaderMenuItem href="/history">
                        <span title={dbScopeTitle}>History</span>
                    </HeaderMenuItem>
                    <HeaderMenuItem href="/insights/player-drops">
                        <span title="Local: per-server metrics">Player Drops</span>
                    </HeaderMenuItem>
                    <HeaderMenuItem href="/allowlist">
                        <span title={dbScopeTitle}>Allowlist</span>
                    </HeaderMenuItem>
                    <HeaderMenuItem href="/admins" disabled={!hasPerm('manage.admins')}>
                        <span className="flex items-center gap-1.5" title="Global: panel-wide admin accounts with per-server permission overrides">
                            Admins
                            <span className="hidden xl:inline-flex"><ScopeTag scope="global" /></span>
                        </span>
                    </HeaderMenuItem>
                    <HeaderMenuItem href="/settings" disabled={!hasPerm('settings.view')}>
                        <span className="flex items-center gap-1.5" title="Local: settings for this server instance only">
                            Settings
                            <span className="hidden xl:inline-flex"><ScopeTag scope="local" /></span>
                        </span>
                    </HeaderMenuItem>
                </NavigationMenuList>
            </NavigationMenu>

            <NavigationMenu>
                <NavigationMenuList className='aaaaaaaaaaa'>
                    <NavigationMenuItem>
                        <NavigationMenuTrigger
                            onClick={(e) => {
                                //To prevent very annoying behavior where you go click on the menu 
                                //item and it will close the menu because it just opened on hover
                                if (e.currentTarget.dataset['state'] === 'open') {
                                    e.preventDefault();
                                }
                            }}
                        >
                            System
                        </NavigationMenuTrigger>
                        <NavigationMenuContent className="flex flex-col gap-1.5 p-3 list-none">
                            <HeaderMenuLink
                                className="w-56 justify-between px-3"
                                href="/servers"
                                disabled={!hasPerm('manage.servers')}
                            >
                                <span>Servers &amp; Global</span>
                                <ScopeTag scope="global" />
                            </HeaderMenuLink>
                            <HeaderMenuLink
                                className="w-56 justify-between px-3"
                                href="/system/master-actions"
                            >
                                <span>Master Actions</span>
                                <ScopeTag scope="local" />
                            </HeaderMenuLink>
                            <HeaderMenuLink
                                className="w-56 justify-between px-3"
                                href="/system/diagnostics"
                            >
                                <span>Diagnostics</span>
                                <ScopeTag scope="local" />
                            </HeaderMenuLink>
                            <HeaderMenuLink
                                className="w-56 justify-between px-3"
                                href="/system/console-log"
                                disabled={!hasPerm('txadmin.log.view')}
                            >
                                <span>Console Log</span>
                                <ScopeTag scope="local" />
                            </HeaderMenuLink>
                            <HeaderMenuLink
                                className="w-56 justify-between px-3"
                                href="/system/action-log"
                                disabled={!hasPerm('txadmin.log.view')}
                            >
                                <span>Action Log</span>
                                <ScopeTag scope="local" />
                            </HeaderMenuLink>
                        </NavigationMenuContent>
                    </NavigationMenuItem>
                </NavigationMenuList>
            </NavigationMenu>
        </div>
    );
}
