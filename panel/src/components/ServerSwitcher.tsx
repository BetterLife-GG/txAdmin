import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useActiveServerSlug, useActiveServerSummary, useServersList, useSwitchServer } from "@/hooks/servers";
import { useAdminPerms } from "@/hooks/auth";
import { FxMonitorHealth } from "@shared/enums";
import { CheckIcon, ChevronsUpDownIcon, PlusIcon, ServerCogIcon, ServerIcon } from "lucide-react";
import { useLocation } from "wouter";

function getStatusDotClass(status?: FxMonitorHealth, isChildAlive?: boolean) {
    if (status === FxMonitorHealth.ONLINE) return "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]";
    if (status === FxMonitorHealth.PARTIAL || isChildAlive) return "bg-amber-500";
    return "bg-zinc-500";
}

export default function ServerSwitcher({ className }: { className?: string }) {
    if (!window.txConsts.isWebInterface) return null;

    const servers = useServersList();
    const [activeSlug] = useActiveServerSlug();
    const activeServer = useActiveServerSummary();
    const switchServer = useSwitchServer();
    const { hasPerm } = useAdminPerms();
    const setLocation = useLocation()[1];
    const canManageServers = hasPerm('manage.servers');

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className={cn(
                    `h-10 px-2.5 sm:px-3 flex items-center gap-2 rounded-md border text-sm font-medium
                    bg-zinc-100 hover:bg-zinc-200 border-zinc-200
                    dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:border-zinc-800
                    transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`,
                    className
                )}
                title="Switch Server"
            >
                <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", getStatusDotClass(activeServer?.status, activeServer?.isChildAlive))} />
                <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate max-w-[110px] sm:max-w-[160px] font-semibold">
                        {activeServer?.name ?? activeSlug}
                    </span>
                    <span className="hidden md:inline-block text-xs font-mono text-muted-foreground">
                        /{activeServer?.slug ?? activeSlug}
                    </span>
                    {activeServer && (
                        <span className="hidden sm:inline-block text-xs font-mono px-1.5 py-0.5 rounded bg-background/70 border text-muted-foreground">
                            {activeServer.playerCount}{activeServer.playerSlots ? `/${activeServer.playerSlots}` : ''}
                        </span>
                    )}
                </div>
                <ChevronsUpDownIcon className="h-4 w-4 text-muted-foreground shrink-0" />
            </DropdownMenuTrigger>

            <DropdownMenuContent align="start" className="w-72">
                <DropdownMenuLabel className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Servers ({servers.length})</span>
                    <span className="font-mono">Multi-Server</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                {servers.length === 0 ? (
                    <DropdownMenuItem disabled>No servers available</DropdownMenuItem>
                ) : (
                    servers.map((srv) => {
                        const isSelected = srv.slug === (activeServer?.slug ?? activeSlug);
                        return (
                            <DropdownMenuItem
                                key={srv.slug}
                                className="cursor-pointer flex items-center justify-between gap-2 py-2"
                                onClick={() => {
                                    if (!isSelected) {
                                        switchServer(srv.slug);
                                    }
                                }}
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", getStatusDotClass(srv.status, srv.isChildAlive))} />
                                    <div className="flex flex-col min-w-0">
                                        <span className="font-medium truncate">{srv.name}</span>
                                        <span className="text-xs font-mono text-muted-foreground truncate">
                                            /s/{srv.slug} &middot; {srv.dbMode === 'shared' ? 'Shared DB' : 'Isolated DB'}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-xs font-mono text-muted-foreground">
                                        {srv.playerCount}{srv.playerSlots ? `/${srv.playerSlots}` : ''}
                                    </span>
                                    {isSelected && <CheckIcon className="h-4 w-4 text-primary" />}
                                </div>
                            </DropdownMenuItem>
                        );
                    })
                )}

                {canManageServers && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            className="cursor-pointer flex items-center justify-between gap-2"
                            onClick={() => setLocation('/servers')}
                        >
                            <span className="flex items-center">
                                <ServerCogIcon className="mr-2 h-4 w-4" />
                                Manage Servers &amp; Global
                            </span>
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-sky-400">
                                Global
                            </span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className="cursor-pointer text-primary focus:text-primary"
                            onClick={() => setLocation('/servers?add=1')}
                        >
                            <PlusIcon className="mr-2 h-4 w-4" />
                            Add New Server
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
