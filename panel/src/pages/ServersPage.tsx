import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { useAuthedFetcher } from '@/hooks/fetch';
import { useSetPageTitle } from '@/hooks/pages';
import { useActiveServerSlug, useSetServersList, useSwitchServer } from '@/hooks/servers';
import { txToast } from '@/components/TxToaster';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import GenericSpinner from '@/components/GenericSpinner';
import { FxMonitorHealth, TxConfigState } from '@shared/enums';
import type { GlobalConfigSettingsType, ServerDbMode, ServerSummaryType } from '@shared/multiServerTypes';
import {
    ArrowRightIcon,
    DatabaseIcon,
    FolderInputIcon,
    GlobeIcon,
    PencilIcon,
    PlusIcon,
    SaveIcon,
    ServerIcon,
    Trash2Icon,
} from 'lucide-react';

type ServersApiResp = {
    servers: ServerSummaryType[];
    availableProfiles: { profileName: string; profilePath: string; serverName?: string }[];
};

type GlobalSettingsApiResp = {
    settings?: GlobalConfigSettingsType;
    error?: string;
};

const toSlug = (val: string) =>
    val.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);

export default function ServersPage() {
    const setPageTitle = useSetPageTitle();
    setPageTitle('Servers & Global Settings');

    const authedFetcher = useAuthedFetcher();
    const [activeServerSlug] = useActiveServerSlug();
    const setGlobalServersList = useSetServersList();
    const switchServer = useSwitchServer();

    const { data, isLoading, mutate } = useSWR<ServersApiResp>('/servers', authedFetcher);
    const { data: globalData, mutate: mutateGlobal } = useSWR<GlobalSettingsApiResp>('/globalSettings', authedFetcher);

    // Add Server Dialog state
    const [addOpen, setAddOpen] = useState(() => new URLSearchParams(window.location.search).get('add') === '1');
    const [addMode, setAddMode] = useState<'new' | 'import'>('new');
    const [addName, setAddName] = useState('');
    const [addSlug, setAddSlug] = useState('');
    const [addSlugTouched, setAddSlugTouched] = useState(false);
    const [addDbMode, setAddDbMode] = useState<ServerDbMode>('shared');
    const [addCustomFxsPath, setAddCustomFxsPath] = useState('');
    const [addImportProfile, setAddImportProfile] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    // Edit Server Dialog state
    const [editServer, setEditServer] = useState<ServerSummaryType | null>(null);
    const [editSlug, setEditSlug] = useState('');
    const [editName, setEditName] = useState('');
    const [editDbMode, setEditDbMode] = useState<ServerDbMode>('shared');
    const [editCustomFxsPath, setEditCustomFxsPath] = useState('');
    const [editAutoStart, setEditAutoStart] = useState(true);

    // Delete Server Dialog state
    const [deleteTarget, setDeleteTarget] = useState<ServerSummaryType | null>(null);
    const [deleteFiles, setDeleteFiles] = useState(false);

    // Global Settings form state
    const [oauthClientId, setOauthClientId] = useState('');
    const [oauthClientSecret, setOauthClientSecret] = useState('');
    const [limiterMinutes, setLimiterMinutes] = useState('15');
    const [limiterAttempts, setLimiterAttempts] = useState('15');
    const [disableNuiSourceCheck, setDisableNuiSourceCheck] = useState(false);

    useEffect(() => {
        if (data?.servers) {
            setGlobalServersList(data.servers);
        }
    }, [data?.servers]);

    useEffect(() => {
        const s = globalData?.settings;
        if (!s) return;
        setOauthClientId(s.discordOAuth.clientId ?? '');
        setOauthClientSecret(s.discordOAuth.clientSecret ?? '');
        setLimiterMinutes(String(s.webServer.limiterMinutes));
        setLimiterAttempts(String(s.webServer.limiterAttempts));
        setDisableNuiSourceCheck(Boolean(s.webServer.disableNuiSourceCheck));
    }, [globalData?.settings]);

    const openEditModal = (srv: ServerSummaryType) => {
        setEditServer(srv);
        setEditSlug(srv.slug);
        setEditName(srv.name);
        setEditDbMode(srv.dbMode);
        setEditCustomFxsPath(srv.customFxsPath ?? '');
        setEditAutoStart(srv.autoStart ?? true);
    };

    const handleCreateServer = async () => {
        if (!addName.trim() || !addSlug.trim()) {
            return txToast.error('Please enter both a server name and a URL slug.');
        }
        setIsSaving(true);
        try {
            const resp = await authedFetcher('/servers', {
                method: 'POST',
                body: {
                    slug: addSlug.trim().toLowerCase(),
                    name: addName.trim(),
                    dbMode: addDbMode,
                    customFxsPath: addCustomFxsPath.trim() || undefined,
                    importProfileName: addMode === 'import' ? addImportProfile : undefined,
                },
            });
            if (resp.error) {
                txToast.error(resp.error);
            } else {
                txToast.success(`Server '${resp.server.name}' created.`);
                setAddOpen(false);
                setAddName('');
                setAddSlug('');
                setAddSlugTouched(false);
                setAddCustomFxsPath('');
                setAddImportProfile('');
                await mutate();
                if (resp.server?.slug) {
                    const targetSub = resp.server.configState === TxConfigState.Setup ? '/server/setup' : '/';
                    await switchServer(resp.server.slug, { subRoute: targetSub });
                }
            }
        } catch (err) {
            txToast.error(`Failed to create server: ${(err as Error).message}`);
        } finally {
            setIsSaving(false);
        }
    };

    const handleUpdateServer = async () => {
        if (!editServer) return;
        const nextSlug = editSlug.trim().toLowerCase();
        if (!nextSlug) {
            return txToast.error('URL Slug cannot be empty.');
        }
        setIsSaving(true);
        try {
            const resp = await authedFetcher(`/servers/${encodeURIComponent(editServer.slug)}/update`, {
                method: 'POST',
                body: {
                    slug: nextSlug,
                    name: editName.trim(),
                    dbMode: editDbMode,
                    customFxsPath: editCustomFxsPath.trim() || null,
                    autoStart: editAutoStart,
                },
            });
            if (resp.error) {
                txToast.error(resp.error);
            } else {
                const oldSlug = editServer.slug;
                txToast.success(`Updated '${nextSlug}'.`);
                setEditServer(null);
                await mutate();
                if (nextSlug !== oldSlug && activeServerSlug === oldSlug) {
                    await switchServer(nextSlug, { subRoute: '/servers' });
                }
            }
        } catch (err) {
            txToast.error(`Failed to update server: ${(err as Error).message}`);
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteServer = async () => {
        if (!deleteTarget) return;
        setIsSaving(true);
        try {
            const resp = await authedFetcher(`/servers/${encodeURIComponent(deleteTarget.slug)}/delete`, {
                method: 'POST',
                body: { deleteFiles },
            });
            if (resp.error) {
                txToast.error(resp.error);
            } else {
                txToast.success(`Removed server '${deleteTarget.name}'.`);
                setDeleteTarget(null);
                setDeleteFiles(false);
                await mutate();
            }
        } catch (err) {
            txToast.error(`Failed to remove server: ${(err as Error).message}`);
        } finally {
            setIsSaving(false);
        }
    };

    const handleSaveGlobalSettings = async () => {
        setIsSaving(true);
        try {
            const resp = await authedFetcher('/globalSettings', {
                method: 'POST',
                body: {
                    discordOAuth: {
                        clientId: oauthClientId.trim() || null,
                        clientSecret: oauthClientSecret.trim() || null,
                    },
                    webServer: {
                        limiterMinutes: Math.max(1, parseInt(limiterMinutes, 10) || 15),
                        limiterAttempts: Math.max(1, parseInt(limiterAttempts, 10) || 15),
                        disableNuiSourceCheck,
                    },
                },
            });
            if (resp.error) {
                txToast.error(resp.error);
            } else {
                txToast.success('Global settings saved.');
                await mutateGlobal();
            }
        } catch (err) {
            txToast.error(`Failed to save global settings: ${(err as Error).message}`);
        } finally {
            setIsSaving(false);
        }
    };

    const servers = data?.servers ?? [];
    const availableProfiles = data?.availableProfiles ?? [];
    const callbackUrl = `${window.location.origin}/login/discord/callback`;

    return (
        <div className="w-full space-y-6">
            <PageHeader
                title="Multi-Server & Global Settings"
                icon={<ServerIcon />}
            />

            <Tabs defaultValue="servers" className="w-full space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <TabsList>
                        <TabsTrigger value="servers" className="gap-2">
                            <ServerIcon className="h-4 w-4" />
                            Servers ({servers.length})
                        </TabsTrigger>
                        <TabsTrigger value="global" className="gap-2">
                            <GlobeIcon className="h-4 w-4" />
                            Global Settings &amp; OAuth2
                        </TabsTrigger>
                    </TabsList>

                    <Button onClick={() => setAddOpen(true)} className="gap-2">
                        <PlusIcon className="h-4 w-4" />
                        Add Server
                    </Button>
                </div>

                <TabsContent value="servers" className="space-y-4">
                    {isLoading ? (
                        <GenericSpinner msg="Loading servers..." />
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {servers.map((srv) => {
                                const isOnline = srv.status === FxMonitorHealth.ONLINE;
                                const isPartial = srv.status === FxMonitorHealth.PARTIAL;
                                return (
                                    <Card key={srv.slug} className="flex flex-col justify-between">
                                        <CardHeader className="pb-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="space-y-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <CardTitle className="text-lg truncate">{srv.name}</CardTitle>
                                                        <Badge variant={isOnline ? 'default' : isPartial ? 'secondary' : 'outline'}>
                                                            {srv.status}
                                                        </Badge>
                                                    </div>
                                                    <CardDescription className="font-mono text-xs truncate">
                                                        URL: /s/{srv.slug} &middot; Profile: {srv.profileName}
                                                    </CardDescription>
                                                </div>
                                                <Badge variant="outline" className="font-mono shrink-0">
                                                    {srv.playerCount}{srv.playerSlots ? `/${srv.playerSlots}` : ''} players
                                                </Badge>
                                            </div>
                                        </CardHeader>
                                        <CardContent className="space-y-4">
                                            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground bg-muted/40 p-2.5 rounded-md">
                                                <div className="flex items-center gap-1.5">
                                                    <DatabaseIcon className="h-3.5 w-3.5 shrink-0" />
                                                    <span>DB: <strong>{srv.dbMode === 'shared' ? 'Shared' : 'Isolated'}</strong></span>
                                                </div>
                                                <div>
                                                    State: <strong>{srv.configState}</strong>
                                                </div>
                                                <div className="col-span-2 truncate font-mono" title={srv.profilePath}>
                                                    Path: {srv.profilePath}
                                                </div>
                                                {srv.customFxsPath && (
                                                    <div className="col-span-2 truncate font-mono text-amber-500" title={srv.customFxsPath}>
                                                        Artifact: {srv.customFxsPath}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <Button
                                                    variant="secondary"
                                                    size="sm"
                                                    className="gap-1.5"
                                                    onClick={() => switchServer(srv.slug, { subRoute: '/' })}
                                                >
                                                    Open Panel
                                                    <ArrowRightIcon className="h-3.5 w-3.5" />
                                                </Button>

                                                <div className="flex items-center gap-2">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="gap-1.5"
                                                        onClick={() => openEditModal(srv)}
                                                    >
                                                        <PencilIcon className="h-3.5 w-3.5" />
                                                        Edit
                                                    </Button>
                                                    <Button
                                                        variant="destructive"
                                                        size="sm"
                                                        disabled={servers.length <= 1}
                                                        onClick={() => {
                                                            setDeleteFiles(false);
                                                            setDeleteTarget(srv);
                                                        }}
                                                    >
                                                        <Trash2Icon className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </TabsContent>

                <TabsContent value="global" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <CardTitle>Global Discord OAuth2 Authentication</CardTitle>
                                <Badge variant="outline" className="border-sky-500/40 text-sky-400 bg-sky-500/10">
                                    Global &middot; All Servers
                                </Badge>
                            </div>
                            <CardDescription>
                                Shared across the entire txAdmin panel (:40120). Configure one Discord Application redirect URL for all servers.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-1.5">
                                <Label>Discord OAuth2 Redirect URI (copy to Discord Developer Portal)</Label>
                                <Input readOnly value={callbackUrl} className="font-mono text-xs bg-muted/40" />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="oauthClientId">Discord OAuth2 Client ID</Label>
                                    <Input
                                        id="oauthClientId"
                                        placeholder="e.g. 123456789012345678"
                                        value={oauthClientId}
                                        onChange={(e) => setOauthClientId(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="oauthClientSecret">Discord OAuth2 Client Secret</Label>
                                    <Input
                                        id="oauthClientSecret"
                                        type="password"
                                        placeholder="Client secret"
                                        value={oauthClientSecret}
                                        onChange={(e) => setOauthClientSecret(e.target.value)}
                                    />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <CardTitle>Global WebServer &amp; Security</CardTitle>
                                <Badge variant="outline" className="border-sky-500/40 text-sky-400 bg-sky-500/10">
                                    Global &middot; All Servers
                                </Badge>
                            </div>
                            <CardDescription>
                                Rate limiter and NUI authentication source rules for the shared web server.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="limiterMinutes">Login Rate Limiter Window (minutes)</Label>
                                    <Input
                                        id="limiterMinutes"
                                        type="number"
                                        value={limiterMinutes}
                                        onChange={(e) => setLimiterMinutes(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="limiterAttempts">Max Login Attempts</Label>
                                    <Input
                                        id="limiterAttempts"
                                        type="number"
                                        value={limiterAttempts}
                                        onChange={(e) => setLimiterAttempts(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <div className="space-y-0.5">
                                    <Label>Disable NUI Source IP Check</Label>
                                    <p className="text-xs text-muted-foreground">
                                        Enable if FXServers connect over a non-localhost interface or Docker bridge.
                                    </p>
                                </div>
                                <Switch
                                    checked={disableNuiSourceCheck}
                                    onCheckedChange={setDisableNuiSourceCheck}
                                />
                            </div>

                            <div className="flex justify-end">
                                <Button onClick={handleSaveGlobalSettings} disabled={isSaving} className="gap-2">
                                    <SaveIcon className="h-4 w-4" />
                                    Save Global Settings
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Add Server Dialog */}
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Add Server Instance</DialogTitle>
                        <DialogDescription>
                            Create a new FXServer profile or import an existing folder from txData.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        {availableProfiles.length > 0 && (
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={addMode === 'new' ? 'default' : 'outline'}
                                    onClick={() => setAddMode('new')}
                                    className="flex-1 gap-1.5"
                                >
                                    <PlusIcon className="h-4 w-4" />
                                    New Server
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={addMode === 'import' ? 'default' : 'outline'}
                                    onClick={() => {
                                        setAddMode('import');
                                        if (!addImportProfile && availableProfiles[0]) {
                                            const p = availableProfiles[0];
                                            setAddImportProfile(p.profileName);
                                            setAddName(p.serverName || p.profileName);
                                            setAddSlug(toSlug(p.profileName));
                                        }
                                    }}
                                    className="flex-1 gap-1.5"
                                >
                                    <FolderInputIcon className="h-4 w-4" />
                                    Import Profile ({availableProfiles.length})
                                </Button>
                            </div>
                        )}

                        {addMode === 'import' && availableProfiles.length > 0 && (
                            <div className="space-y-1.5">
                                <Label>Existing Profile Folder</Label>
                                <Select
                                    value={addImportProfile}
                                    onValueChange={(val) => {
                                        setAddImportProfile(val);
                                        const found = availableProfiles.find((p) => p.profileName === val);
                                        if (found) {
                                            setAddName(found.serverName || found.profileName);
                                            if (!addSlugTouched) setAddSlug(toSlug(found.profileName));
                                        }
                                    }}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select profile folder" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {availableProfiles.map((p) => (
                                            <SelectItem key={p.profileName} value={p.profileName}>
                                                {p.profileName} {p.serverName ? `(${p.serverName})` : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label htmlFor="addName">Display Name</Label>
                            <Input
                                id="addName"
                                placeholder="e.g. BetterLife Dev"
                                value={addName}
                                onChange={(e) => {
                                    setAddName(e.target.value);
                                    if (!addSlugTouched) {
                                        setAddSlug(toSlug(e.target.value));
                                    }
                                }}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="addSlug">URL Slug (used in /s/&lt;slug&gt;/)</Label>
                            <Input
                                id="addSlug"
                                placeholder="e.g. txdev"
                                className="font-mono"
                                value={addSlug}
                                onChange={(e) => {
                                    setAddSlugTouched(true);
                                    setAddSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''));
                                }}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label>Players &amp; Bans Database Mode</Label>
                            <Select value={addDbMode} onValueChange={(v) => setAddDbMode(v as ServerDbMode)}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="shared">Shared Database (global bans, warns &amp; allowlist)</SelectItem>
                                    <SelectItem value="isolated">Isolated Database (separate playersDB.json)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="addCustomFxsPath">Custom FXServer Artifact Path (optional)</Label>
                            <Input
                                id="addCustomFxsPath"
                                placeholder="Leave empty to use host FXServer artifact"
                                className="font-mono text-xs"
                                value={addCustomFxsPath}
                                onChange={(e) => setAddCustomFxsPath(e.target.value)}
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
                        <Button onClick={handleCreateServer} disabled={isSaving}>
                            {isSaving ? 'Creating...' : 'Create Server'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Edit Server Dialog */}
            <Dialog open={!!editServer} onOpenChange={(open) => !open && setEditServer(null)}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Edit Server: {editServer?.slug}</DialogTitle>
                        <DialogDescription>
                            Update display name, database sharing mode, or FXServer artifact path.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label>Display Name</Label>
                            <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
                        </div>

                        <div className="space-y-1.5">
                            <Label>URL Slug (/s/&lt;slug&gt;/)</Label>
                            <Input
                                className="font-mono"
                                placeholder="e.g. main"
                                value={editSlug}
                                onChange={(e) => setEditSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Stop FXServer before renaming the URL slug.
                            </p>
                        </div>

                        <div className="space-y-1.5">
                            <Label>Players &amp; Bans Database Mode (stop server before changing)</Label>
                            <Select value={editDbMode} onValueChange={(v) => setEditDbMode(v as ServerDbMode)}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="shared">Shared Database</SelectItem>
                                    <SelectItem value="isolated">Isolated Database</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label>Custom FXServer Artifact Path (optional — leave empty by default)</Label>
                            <Input
                                placeholder="Leave empty to use /srv/fivem/_artifacts (only for custom FXServer binaries)"
                                className="font-mono text-xs"
                                value={editCustomFxsPath}
                                onChange={(e) => setEditCustomFxsPath(e.target.value)}
                            />
                        </div>

                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <div className="space-y-0.5">
                                <Label>Auto-Start FXServer on Boot</Label>
                                <p className="text-xs text-muted-foreground">Automatically start this server when txAdmin starts.</p>
                            </div>
                            <Switch checked={editAutoStart} onCheckedChange={setEditAutoStart} />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditServer(null)}>Cancel</Button>
                        <Button onClick={handleUpdateServer} disabled={isSaving}>Save Changes</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Server Dialog */}
            <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Remove Server &ldquo;{deleteTarget?.name}&rdquo;?</DialogTitle>
                        <DialogDescription>
                            This will stop the FXServer (if running) and unregister /s/{deleteTarget?.slug} from txAdmin.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex items-center space-x-2 py-2">
                        <Checkbox
                            id="deleteFilesChk"
                            checked={deleteFiles}
                            onCheckedChange={(v) => setDeleteFiles(Boolean(v))}
                        />
                        <Label htmlFor="deleteFilesChk" className="text-sm text-destructive cursor-pointer">
                            Also permanently delete profile directory ({deleteTarget?.profileName})
                        </Label>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
                        <Button variant="destructive" onClick={handleDeleteServer} disabled={isSaving}>
                            Remove Server
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
