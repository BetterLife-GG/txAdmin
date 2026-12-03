import { useState } from 'react';
import useSWR from 'swr';
import { useAuthedFetcher } from '@/hooks/fetch';
import { useSetPageTitle } from '@/hooks/pages';
import { useAdminPerms } from '@/hooks/auth';
import { txToast } from '@/components/TxToaster';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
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
import GenericSpinner from '@/components/GenericSpinner';
import { CrownIcon, GlobeIcon, KeyRoundIcon, PencilIcon, PlusIcon, ShieldIcon, Trash2Icon } from 'lucide-react';

type AdminEntry = {
    name: string;
    master: boolean;
    providers: {
        citizenfx?: { id: string; identifier: string };
        discord?: { id: string; identifier: string };
    };
    permissions: string[];
    allowedServers: string[];
    serverPermissions: Record<string, string[]>;
    isSelf: boolean;
};

type AdminListResp = {
    admins: AdminEntry[];
    registeredPermissions: Record<string, string>;
    servers: { slug: string; name: string }[];
    error?: string;
};

export default function AdminsPage() {
    const setPageTitle = useSetPageTitle();
    setPageTitle('Admins & Permissions');

    const authedFetcher = useAuthedFetcher();
    const { isMaster } = useAdminPerms();
    const { data, isLoading, mutate } = useSWR<AdminListResp>('/adminManager/list', authedFetcher);

    const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
    const [formName, setFormName] = useState('');
    const [formCfxId, setFormCfxId] = useState('');
    const [formDiscordId, setFormDiscordId] = useState('');
    const [formPerms, setFormPerms] = useState<string[]>([]);
    const [formAllServers, setFormAllServers] = useState(true);
    const [formAllowedServers, setFormAllowedServers] = useState<string[]>([]);
    const [formServerPerms, setFormServerPerms] = useState<Record<string, string[]>>({});
    const [createdPassword, setCreatedPassword] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const openAddModal = () => {
        setModalMode('add');
        setFormName('');
        setFormCfxId('');
        setFormDiscordId('');
        setFormPerms([]);
        setFormAllServers(true);
        setFormAllowedServers((data?.servers ?? []).map((s) => s.slug));
        setFormServerPerms({});
    };

    const openEditModal = (adm: AdminEntry) => {
        setModalMode('edit');
        setFormName(adm.name);
        setFormCfxId(adm.providers?.citizenfx?.id ?? '');
        setFormDiscordId(adm.providers?.discord?.id ?? '');
        setFormPerms([...adm.permissions]);
        const isAll = adm.allowedServers.includes('*');
        setFormAllServers(isAll);
        setFormAllowedServers(isAll ? (data?.servers ?? []).map((s) => s.slug) : [...adm.allowedServers]);
        setFormServerPerms({ ...adm.serverPermissions });
    };

    const togglePerm = (list: string[], setList: (next: string[]) => void, permId: string) => {
        if (permId === 'all_permissions') {
            setList(list.includes('all_permissions') ? [] : ['all_permissions']);
            return;
        }
        const withoutAll = list.filter((p) => p !== 'all_permissions');
        if (withoutAll.includes(permId)) {
            setList(withoutAll.filter((p) => p !== permId));
        } else {
            setList([...withoutAll, permId]);
        }
    };

    const toggleAllowedServer = (slug: string) => {
        setFormAllowedServers((prev) =>
            prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
        );
    };

    const toggleServerOverride = (slug: string, enabled: boolean) => {
        setFormServerPerms((prev) => {
            const copy = { ...prev };
            if (enabled) {
                copy[slug] = [...formPerms];
            } else {
                delete copy[slug];
            }
            return copy;
        });
    };

    const handleSave = async () => {
        if (!modalMode) return;
        const allowedServersPayload = formAllServers
            ? ['*']
            : formAllowedServers;

        if (!formAllServers && allowedServersPayload.length === 0) {
            return txToast.error('Select at least one server or enable "All Servers".');
        }

        setIsSaving(true);
        try {
            const endpoint = modalMode === 'add' ? '/adminManager/add' : '/adminManager/edit';
            const resp = await authedFetcher(endpoint, {
                method: 'POST',
                body: {
                    name: formName.trim(),
                    citizenfxID: formCfxId.trim(),
                    discordID: formDiscordId.trim(),
                    permissions: formPerms,
                    allowedServers: allowedServersPayload,
                    serverPermissions: formServerPerms,
                },
            });

            if (resp.type === 'danger' || resp.error) {
                txToast.error({ msg: resp.message || resp.error || 'Failed to save admin.', md: Boolean(resp.markdown) });
            } else if (resp.type === 'showPassword') {
                setModalMode(null);
                setCreatedPassword(resp.password);
                await mutate();
            } else {
                txToast.success(`Admin '${formName}' saved.`);
                setModalMode(null);
                await mutate();
            }
        } catch (err) {
            txToast.error(`Error: ${(err as Error).message}`);
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (adm: AdminEntry) => {
        try {
            const resp = await authedFetcher('/adminManager/delete', {
                method: 'POST',
                body: { name: adm.name },
            });
            if (resp.type === 'danger' || resp.error) {
                txToast.error(resp.message || resp.error || 'Failed to delete admin.');
            } else {
                txToast.success(`Deleted admin '${adm.name}'.`);
                await mutate();
            }
        } catch (err) {
            txToast.error(`Error: ${(err as Error).message}`);
        }
    };

    if (isLoading) return <GenericSpinner msg="Loading admins..." />;
    if (data?.error) {
        return (
            <Card className="w-full">
                <CardHeader>
                    <CardTitle>Admins &amp; Permissions</CardTitle>
                    <CardDescription className="text-destructive">{data.error}</CardDescription>
                </CardHeader>
            </Card>
        );
    }

    const admins = data?.admins ?? [];
    const permsEntries = Object.entries(data?.registeredPermissions ?? {});
    const servers = data?.servers ?? [];
    const serverNameBySlug = new Map(servers.map((s) => [s.slug, s.name]));

    const generalPerms = permsEntries.filter(([id]) => !id.startsWith('players.') && !id.startsWith('menu.'));
    const ingamePerms = permsEntries.filter(([id]) => id.startsWith('players.') || id.startsWith('menu.'));

    const renderPermissionGrid = (currentPerms: string[], onToggle: (id: string) => void) => {
        const hasAll = currentPerms.includes('all_permissions');
        return (
            <div className="space-y-4">
                <div>
                    <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-2">Panel &amp; System Permissions</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {generalPerms.map(([id, desc]) => {
                            const checked = id === 'all_permissions' ? hasAll : (hasAll || currentPerms.includes(id));
                            return (
                                <label
                                    key={id}
                                    className="flex items-start gap-2 rounded-md border p-2 cursor-pointer hover:bg-muted/40 text-sm"
                                >
                                    <Checkbox
                                        checked={checked}
                                        disabled={hasAll && id !== 'all_permissions'}
                                        onCheckedChange={() => onToggle(id)}
                                    />
                                    <div className="leading-tight">
                                        <div className="font-medium">{desc}</div>
                                        <div className="text-[11px] font-mono text-muted-foreground">{id}</div>
                                    </div>
                                </label>
                            );
                        })}
                    </div>
                </div>
                <div>
                    <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-2">Players &amp; In-Game Menu Permissions</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ingamePerms.map(([id, desc]) => {
                            const checked = hasAll || currentPerms.includes(id);
                            return (
                                <label
                                    key={id}
                                    className="flex items-start gap-2 rounded-md border p-2 cursor-pointer hover:bg-muted/40 text-sm"
                                >
                                    <Checkbox
                                        checked={checked}
                                        disabled={hasAll}
                                        onCheckedChange={() => onToggle(id)}
                                    />
                                    <div className="leading-tight">
                                        <div className="font-medium">{desc}</div>
                                        <div className="text-[11px] font-mono text-muted-foreground">{id}</div>
                                    </div>
                                </label>
                            );
                        })}
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="w-full space-y-6">
            <PageHeader
                title="Admins & Multi-Server Permissions"
                icon={<ShieldIcon />}
            >
                <div className="flex flex-wrap items-center gap-2">
                    <Badge
                        variant="outline"
                        className="gap-1.5 border-sky-500/40 text-sky-400 bg-sky-500/10"
                        title="Admin accounts are global across the entire txAdmin panel, with optional per-server access and permission overrides."
                    >
                        <GlobeIcon className="h-3 w-3" />
                        Global Accounts &middot; Per-Server Overrides
                    </Badge>
                    <Button onClick={openAddModal} className="gap-2">
                        <PlusIcon className="h-4 w-4" />
                        Add Admin
                    </Button>
                </div>
            </PageHeader>

            <div className="grid grid-cols-1 gap-3">
                {admins.map((adm) => {
                    const disableEdit = !isMaster && adm.master;
                    const disableDelete = adm.master || adm.isSelf;
                    const overrideKeys = Object.keys(adm.serverPermissions || {});

                    return (
                        <Card key={adm.name}>
                            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="space-y-1.5 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-semibold text-base">{adm.name}</span>
                                        {adm.master && (
                                            <Badge className="gap-1 bg-amber-500/20 text-amber-400 border-amber-500/30">
                                                <CrownIcon className="h-3 w-3" /> Master
                                            </Badge>
                                        )}
                                        {adm.isSelf && <Badge variant="secondary">You</Badge>}
                                        {adm.allowedServers.includes('*') ? (
                                            <Badge variant="outline">All Servers</Badge>
                                        ) : (
                                            adm.allowedServers.map((s) => (
                                                <Badge key={s} variant="outline" className="text-xs gap-1">
                                                    <span>{serverNameBySlug.get(s) ?? s}</span>
                                                    <span className="font-mono text-muted-foreground">/s/{s}</span>
                                                </Badge>
                                            ))
                                        )}
                                    </div>

                                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground font-mono">
                                        {adm.providers?.citizenfx?.identifier && (
                                            <span>CFX: {adm.providers.citizenfx.identifier} ({adm.providers.citizenfx.id})</span>
                                        )}
                                        {adm.providers?.discord?.identifier && (
                                            <span>Discord: {adm.providers.discord.id}</span>
                                        )}
                                    </div>

                                    <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                                        <ShieldIcon className="h-3.5 w-3.5" />
                                        {adm.master ? (
                                            <span>Full master access across all servers</span>
                                        ) : (
                                            <span>
                                                Base: {adm.permissions.includes('all_permissions') ? 'All Permissions' : `${adm.permissions.length} permission(s)`}
                                                {overrideKeys.length > 0 && ` • Custom overrides on: ${overrideKeys.map((k) => serverNameBySlug.get(k) ?? k).join(', ')}`}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="gap-1.5"
                                        disabled={disableEdit || adm.isSelf}
                                        onClick={() => openEditModal(adm)}
                                    >
                                        <PencilIcon className="h-3.5 w-3.5" />
                                        Edit
                                    </Button>
                                    <Button
                                        variant="destructive"
                                        size="sm"
                                        disabled={disableDelete}
                                        onClick={() => handleDelete(adm)}
                                    >
                                        <Trash2Icon className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* Add / Edit Admin Modal */}
            <Dialog open={modalMode !== null} onOpenChange={(open) => !open && setModalMode(null)}>
                <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{modalMode === 'add' ? 'Add Admin' : `Edit Admin: ${formName}`}</DialogTitle>
                        <DialogDescription>
                            Configure identifiers, server access, global base permissions, and optional per-server overrides.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-5 py-2">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1.5">
                                <Label>Username</Label>
                                <Input
                                    value={formName}
                                    disabled={modalMode === 'edit'}
                                    onChange={(e) => setFormName(e.target.value)}
                                    placeholder="admin_name"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>CitizenFX ID / Name (optional)</Label>
                                <Input
                                    value={formCfxId}
                                    onChange={(e) => setFormCfxId(e.target.value)}
                                    placeholder="fivem:12345 or username"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Discord User ID (optional)</Label>
                                <Input
                                    value={formDiscordId}
                                    onChange={(e) => setFormDiscordId(e.target.value)}
                                    placeholder="Discord Snowflake ID"
                                />
                            </div>
                        </div>

                        {/* Server Access */}
                        <div className="rounded-lg border p-3.5 space-y-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <Label className="text-sm font-semibold">Allowed Servers</Label>
                                    <p className="text-xs text-muted-foreground">
                                        Control which servers this admin can access in the panel and in-game menu.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Switch checked={formAllServers} onCheckedChange={setFormAllServers} />
                                    <Label className="text-xs">All Servers (*)</Label>
                                </div>
                            </div>

                            {!formAllServers && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                    {servers.map((srv) => (
                                        <label
                                            key={srv.slug}
                                            className="flex items-center gap-2 border rounded-md px-2.5 py-1.5 text-sm cursor-pointer hover:bg-muted/40"
                                        >
                                            <Checkbox
                                                checked={formAllowedServers.includes(srv.slug)}
                                                onCheckedChange={() => toggleAllowedServer(srv.slug)}
                                            />
                                            <span>{srv.name}</span>
                                            <span className="text-xs font-mono text-muted-foreground">/s/{srv.slug}</span>
                                        </label>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Permissions Tabs: Base + Per-Server Overrides */}
                        <Tabs defaultValue="base" className="w-full">
                            <TabsList className="flex flex-wrap h-auto gap-1 justify-start">
                                <TabsTrigger value="base">Base Permissions</TabsTrigger>
                                {servers.map((srv) => {
                                    const hasOverride = Array.isArray(formServerPerms[srv.slug]);
                                    return (
                                        <TabsTrigger key={srv.slug} value={srv.slug} className="gap-1.5">
                                            <span>{srv.name}</span>
                                            <span className="text-[11px] font-mono text-muted-foreground">/s/{srv.slug}</span>
                                            {hasOverride && <span className="h-2 w-2 rounded-full bg-primary" />}
                                        </TabsTrigger>
                                    );
                                })}
                            </TabsList>

                            <TabsContent value="base" className="pt-3">
                                {renderPermissionGrid(formPerms, (id) => togglePerm(formPerms, setFormPerms, id))}
                            </TabsContent>

                            {servers.map((srv) => {
                                const hasOverride = Array.isArray(formServerPerms[srv.slug]);
                                const srvPerms = formServerPerms[srv.slug] ?? formPerms;
                                return (
                                    <TabsContent key={srv.slug} value={srv.slug} className="pt-3 space-y-3">
                                        <div className="flex items-center justify-between rounded-md border p-3 bg-muted/30">
                                            <div>
                                                <Label className="font-semibold">
                                                    Override permissions for {srv.name} (/s/{srv.slug})
                                                </Label>
                                                <p className="text-xs text-muted-foreground">
                                                    When disabled, this server inherits Base Permissions automatically.
                                                </p>
                                            </div>
                                            <Switch
                                                checked={hasOverride}
                                                onCheckedChange={(v) => toggleServerOverride(srv.slug, v)}
                                            />
                                        </div>

                                        {hasOverride &&
                                            renderPermissionGrid(srvPerms, (id) =>
                                                togglePerm(srvPerms, (next) =>
                                                    setFormServerPerms((prev) => ({ ...prev, [srv.slug]: next })),
                                                id)
                                            )}
                                    </TabsContent>
                                );
                            })}
                        </Tabs>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setModalMode(null)}>Cancel</Button>
                        <Button onClick={handleSave} disabled={isSaving}>
                            {isSaving ? 'Saving...' : 'Save Admin'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Generated Temporary Password Dialog */}
            <Dialog open={createdPassword !== null} onOpenChange={(open) => !open && setCreatedPassword(null)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <KeyRoundIcon className="h-5 w-5 text-primary" />
                            Admin Created
                        </DialogTitle>
                        <DialogDescription>
                            Send this temporary password to the admin. They will be asked to change it on first login.
                        </DialogDescription>
                    </DialogHeader>
                    <Input
                        readOnly
                        value={createdPassword ?? ''}
                        className="font-mono text-center text-lg font-bold tracking-wider"
                        onClick={(e) => e.currentTarget.select()}
                    />
                    <DialogFooter>
                        <Button onClick={() => setCreatedPassword(null)}>Done</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
