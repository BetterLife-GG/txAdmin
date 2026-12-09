<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Bell, Bot, Loader2, Save, Server, Settings, ShieldAlert, ShieldCheck } from 'lucide-vue-next';
import { useBackendApi } from '../../composables/useApi';
import localeMap from '@shared/localeMap';
import type { GetConfigsResp, SaveConfigsReq, SaveConfigsResp } from '@shared/otherTypes';
import {
  DEFAULT_ANNOUNCEMENT_STYLE,
  DEFAULT_DIRECT_MESSAGE_STYLE,
  normalizeNotificationStyle,
} from '@shared/notificationStyle';

const state = usePanelState();
const { callApi } = useBackendApi();

type SettingsTabId = 'general' | 'fxserver' | 'bans' | 'whitelist' | 'discord' | 'game-notifications';

const activeTab = ref<SettingsTabId>('general');
const isLoading = ref(true);
const isSaving = ref(false);
const apiData = ref<GetConfigsResp | null>(null);

// Form states
const general = ref({ serverName: '', language: 'en' });
const fxserver = ref({
  dataPath: '',
  cfgPath: '',
  startupArgs: '',
  onesync: 'on',
  autoStart: false,
  quiet: false,
  schedule: '',
  resourceStartingTolerance: 90,
});
const bans = ref({ enabled: true, rejectionMessage: '', requiredHwidMatches: 1 });
const whitelist = ref({ mode: 'disabled', rejectionMessage: '', discordRoles: '' });
const discord = ref({ enabled: false, token: '', guild: '', warningsChannel: '' });
const notifications = ref({
  hideAdminInPunishments: false,
  hideAdminInMessages: false,
  hideDefaultAnnouncement: false,
  hideDefaultDirectMessage: false,
  hideDefaultScheduledRestartWarning: false,
  scheduledRestartAuthor: 'Serwer',
  announcementStyle: { ...DEFAULT_ANNOUNCEMENT_STYLE },
  directMessageStyle: { ...DEFAULT_DIRECT_MESSAGE_STYLE },
});

const isReadOnly = computed(() => !state.hasPerm('settings.write'));

function hydrateForms(data: GetConfigsResp) {
  const s = data.stored;
  general.value = {
    serverName: s.general?.serverName ?? '',
    language: s.general?.language ?? 'en',
  };
  fxserver.value = {
    dataPath: s.server?.dataPath ?? '',
    cfgPath: s.server?.cfgPath ?? '',
    startupArgs: Array.isArray(s.server?.startupArgs) ? s.server.startupArgs.join(' ') : '',
    onesync: s.server?.onesync ?? 'on',
    autoStart: Boolean(s.server?.autoStart),
    quiet: Boolean(s.server?.quiet),
    schedule: Array.isArray(s.restarter?.schedule) ? s.restarter.schedule.join(', ') : '',
    resourceStartingTolerance: s.restarter?.resourceStartingTolerance ?? 90,
  };
  bans.value = {
    enabled: Boolean(s.banlist?.enabled ?? true),
    rejectionMessage: s.banlist?.rejectionMessage ?? '',
    requiredHwidMatches: s.banlist?.requiredHwidMatches ?? 1,
  };
  whitelist.value = {
    mode: s.whitelist?.mode ?? 'disabled',
    rejectionMessage: s.whitelist?.rejectionMessage ?? '',
    discordRoles: Array.isArray(s.whitelist?.discordRoles) ? s.whitelist.discordRoles.join(', ') : '',
  };
  discord.value = {
    enabled: Boolean(s.discordBot?.enabled),
    token: s.discordBot?.token ?? '',
    guild: s.discordBot?.guild ?? '',
    warningsChannel: s.discordBot?.warningsChannel ?? '',
  };
  notifications.value = {
    hideAdminInPunishments: Boolean(s.gameFeatures?.hideAdminInPunishments),
    hideAdminInMessages: Boolean(s.gameFeatures?.hideAdminInMessages),
    hideDefaultAnnouncement: Boolean(s.gameFeatures?.hideDefaultAnnouncement),
    hideDefaultDirectMessage: Boolean(s.gameFeatures?.hideDefaultDirectMessage),
    hideDefaultScheduledRestartWarning: Boolean(s.gameFeatures?.hideDefaultScheduledRestartWarning),
    scheduledRestartAuthor: s.gameFeatures?.scheduledRestartAuthor ?? 'Serwer',
    announcementStyle: normalizeNotificationStyle(s.gameFeatures?.announcementStyle, DEFAULT_ANNOUNCEMENT_STYLE),
    directMessageStyle: normalizeNotificationStyle(s.gameFeatures?.directMessageStyle, DEFAULT_DIRECT_MESSAGE_STYLE),
  };
}

async function loadConfigs() {
  isLoading.value = true;
  try {
    const resp = await callApi<GetConfigsResp>({ method: 'GET', path: '/settings/configs' });
    if (resp && 'stored' in resp) {
      apiData.value = resp;
      hydrateForms(resp);
    }
  } finally {
    isLoading.value = false;
  }
}

async function saveCard(card: SettingsTabId) {
  let changes: SaveConfigsReq['changes'] = {};
  if (card === 'general') {
    changes = { general: { ...general.value } };
  } else if (card === 'fxserver') {
    changes = {
      server: {
        dataPath: fxserver.value.dataPath || undefined,
        cfgPath: fxserver.value.cfgPath || undefined,
        startupArgs: fxserver.value.startupArgs
          .split(/\s+/)
          .map((x) => x.trim())
          .filter(Boolean),
        onesync: fxserver.value.onesync as any,
        autoStart: fxserver.value.autoStart,
        quiet: fxserver.value.quiet,
      },
      restarter: {
        schedule: fxserver.value.schedule
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        resourceStartingTolerance: Number(fxserver.value.resourceStartingTolerance) || 90,
      },
    };
  } else if (card === 'bans') {
    changes = {
      banlist: {
        enabled: bans.value.enabled,
        rejectionMessage: bans.value.rejectionMessage,
        requiredHwidMatches: Number(bans.value.requiredHwidMatches) || 0,
      },
    };
  } else if (card === 'whitelist') {
    changes = {
      whitelist: {
        mode: whitelist.value.mode as any,
        rejectionMessage: whitelist.value.rejectionMessage,
        discordRoles: whitelist.value.discordRoles
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      },
    };
  } else if (card === 'discord') {
    changes = {
      discordBot: {
        enabled: discord.value.enabled,
        token: discord.value.token || undefined,
        guild: discord.value.guild || undefined,
        warningsChannel: discord.value.warningsChannel || undefined,
      },
    };
  } else if (card === 'game-notifications') {
    changes = {
      gameFeatures: {
        hideAdminInPunishments: notifications.value.hideAdminInPunishments,
        hideAdminInMessages: notifications.value.hideAdminInMessages,
        hideDefaultAnnouncement: notifications.value.hideDefaultAnnouncement,
        hideDefaultDirectMessage: notifications.value.hideDefaultDirectMessage,
        hideDefaultScheduledRestartWarning: notifications.value.hideDefaultScheduledRestartWarning,
        scheduledRestartAuthor: notifications.value.scheduledRestartAuthor,
        announcementStyle: notifications.value.announcementStyle,
        directMessageStyle: notifications.value.directMessageStyle,
      },
    };
  }

  isSaving.value = true;
  try {
    const resp = await callApi<SaveConfigsResp, SaveConfigsReq>({
      method: 'POST',
      path: '/settings/configs/:card',
      pathParams: { card },
      data: { resetKeys: [], changes },
      toastLoadingMessage: 'Saving settings...',
    });
    if (resp?.stored) {
      await loadConfigs();
    }
  } finally {
    isSaving.value = false;
  }
}

const tabs: { id: SettingsTabId; label: string; icon: any }[] = [
  { id: 'general', label: 'General', icon: Settings },
  { id: 'fxserver', label: 'FXServer', icon: Server },
  { id: 'bans', label: 'Bans', icon: ShieldAlert },
  { id: 'whitelist', label: 'Allowlist', icon: ShieldCheck },
  { id: 'discord', label: 'Discord Bot', icon: Bot },
  { id: 'game-notifications', label: 'Notifications & UI', icon: Bell },
];

onMounted(loadConfigs);
</script>

<template>
 <div class="space-y-5">
 <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
 <h1 class="text-2xl font-bold tracking-tight text-white">Ustawienia — {{ state.serverName.value }}</h1>
 <p class="text-sm text-slate-400 mt-0.5">Parametry FXServer, polityki bezpieczeństwa i komunikaty w grze.</p>
      </div>
 <span v-if="isReadOnly" class="px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300">
        Tylko do odczytu
      </span>
    </div>

 <div class="flex flex-wrap gap-2 pb-3">
      <button
        v-for="t in tabs"
        :key="t.id"
        type="button"
 class="filter-pill inline-flex items-center gap-2"
 :class="{ active: activeTab === t.id }"
        @click="activeTab = t.id"
      >
 <component :is="t.icon" class="w-3.5 h-3.5 shrink-0" />
        <span>{{ t.label }}</span>
      </button>
    </div>

    <!-- Tab Content -->
 <div class="bg-[#161c2e] rounded-xl p-6">
 <div v-if="isLoading" class="py-16 flex justify-center">
 <Loader2 class="w-8 h-8 animate-spin text-[#2C9BFF]" />
      </div>

      <template v-else>
        <!-- GENERAL -->
 <div v-if="activeTab === 'general'" class="space-y-4">
 <h2 class="text-base font-semibold text-white pb-2">Ogólne</h2>
 <div class="space-y-1.5">
 <label class="text-xs font-medium text-slate-300">Nazwa serwera</label>
 <input v-model="general.serverName" :disabled="isReadOnly" type="text" class="bl-input" />
          </div>
 <div class="space-y-1.5">
 <label class="text-xs font-medium text-slate-300">Język panelu</label>
            <BlSelect
              v-model="general.language"
              :disabled="isReadOnly"
              :options="Object.entries(localeMap).map(([code, langObj]: [string, any]) => ({
                value: code,
                label: `${langObj.$meta?.label || code} (${code})`,
              }))"
            />
          </div>
 <div class="flex justify-end pt-2">
 <button v-if="!isReadOnly" type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveCard('general')">
 <Save class="w-3.5 h-3.5" /> Zapisz
            </button>
          </div>
        </div>

        <!-- FXSERVER -->
 <div v-else-if="activeTab === 'fxserver'" class="space-y-4">
 <h2 class="text-base font-semibold text-white pb-2">Konfiguracja FXServer</h2>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Server Data Path</label>
 <input v-model="fxserver.dataPath" :disabled="isReadOnly" type="text" class="bl-input font-mono" />
            </div>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">CFG File Path</label>
 <input v-model="fxserver.cfgPath" :disabled="isReadOnly" type="text" class="bl-input font-mono" />
            </div>
 <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">OneSync Mode</label>
                <BlSelect
                  v-model="fxserver.onesync"
                  :disabled="isReadOnly"
                  :options="[
                    { value: 'on', label: 'OneSync Infinity (on)' },
                    { value: 'legacy', label: 'OneSync Legacy' },
                    { value: 'off', label: 'Disabled (off)' },
                  ]"
                />
              </div>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Restart Schedule (comma-separated HH:MM)</label>
 <input v-model="fxserver.schedule" :disabled="isReadOnly" type="text" class="bl-input font-mono" placeholder="04:00, 16:00" />
              </div>
            </div>
 <div class="flex flex-wrap gap-5 pt-1">
 <label class="flex items-center gap-2 text-xs text-white cursor-pointer">
                <input v-model="fxserver.autoStart" :disabled="isReadOnly" type="checkbox" /> Autostart Server
              </label>
 <label class="flex items-center gap-2 text-xs text-white cursor-pointer">
                <input v-model="fxserver.quiet" :disabled="isReadOnly" type="checkbox" /> Quiet Mode
              </label>
            </div>
 <div class="flex justify-end pt-2">
 <button v-if="!isReadOnly" type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveCard('fxserver')">
 <Save class="w-3.5 h-3.5" /> Save FXServer
              </button>
            </div>
          </div>

          <!-- BANS -->
 <div v-else-if="activeTab === 'bans'" class="space-y-4">
 <h2 class="text-sm font-extrabold uppercase tracking-wider text-white pb-2">Ban Enforcement</h2>
 <label class="flex items-center gap-2 text-xs text-white cursor-pointer">
              <input v-model="bans.enabled" :disabled="isReadOnly" type="checkbox" /> Enable Ban Checking on Player Join
            </label>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Required HWID Matches</label>
 <input v-model.number="bans.requiredHwidMatches" :disabled="isReadOnly" type="number" min="0" max="10" class="bl-input font-mono w-32" />
            </div>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Rejection Message</label>
 <textarea v-model="bans.rejectionMessage" :disabled="isReadOnly" rows="3" class="bl-input" />
            </div>
 <div class="flex justify-end pt-2">
 <button v-if="!isReadOnly" type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveCard('bans')">
 <Save class="w-3.5 h-3.5" /> Save Bans
              </button>
            </div>
          </div>

          <!-- WHITELIST -->
 <div v-else-if="activeTab === 'whitelist'" class="space-y-4">
 <h2 class="text-sm font-extrabold uppercase tracking-wider text-white pb-2">Allowlist</h2>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Whitelist Mode</label>
              <BlSelect
                v-model="whitelist.mode"
                :disabled="isReadOnly"
                :options="[
                  { value: 'disabled', label: 'Disabled' },
                  { value: 'adminOnly', label: 'Admin Only' },
                  { value: 'discordMember', label: 'Discord Server Member' },
                  { value: 'discordRoles', label: 'Discord Server Roles' },
                  { value: 'approvedLicense', label: 'Approved License' },
                ]"
              />
            </div>
 <div v-if="whitelist.mode === 'discordRoles'" class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Discord Role IDs (comma separated)</label>
 <input v-model="whitelist.discordRoles" :disabled="isReadOnly" type="text" class="bl-input font-mono" />
            </div>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Rejection Message</label>
 <textarea v-model="whitelist.rejectionMessage" :disabled="isReadOnly" rows="3" class="bl-input" />
            </div>
 <div class="flex justify-end pt-2">
 <button v-if="!isReadOnly" type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveCard('whitelist')">
 <Save class="w-3.5 h-3.5" /> Save Allowlist
              </button>
            </div>
          </div>

          <!-- DISCORD -->
 <div v-else-if="activeTab === 'discord'" class="space-y-4">
 <h2 class="text-sm font-extrabold uppercase tracking-wider text-white pb-2">Discord Bot</h2>
 <label class="flex items-center gap-2 text-xs text-white cursor-pointer">
              <input v-model="discord.enabled" :disabled="isReadOnly" type="checkbox" /> Enable Integrated Discord Bot
            </label>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Bot Token</label>
 <input v-model="discord.token" :disabled="isReadOnly" type="password" class="bl-input font-mono" />
            </div>
 <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Server (Guild) ID</label>
 <input v-model="discord.guild" :disabled="isReadOnly" type="text" class="bl-input font-mono" />
              </div>
 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Warnings / Logs Channel ID</label>
 <input v-model="discord.warningsChannel" :disabled="isReadOnly" type="text" class="bl-input font-mono" />
              </div>
            </div>
 <div class="flex justify-end pt-2">
 <button v-if="!isReadOnly" type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveCard('discord')">
 <Save class="w-3.5 h-3.5" /> Save Discord
              </button>
            </div>
          </div>

          <!-- GAME NOTIFICATIONS & STYLE -->
 <div v-else-if="activeTab === 'game-notifications'" class="space-y-4">
 <h2 class="text-sm font-extrabold uppercase tracking-wider text-white pb-2">
              In-Game Announcements & Direct Messages
            </h2>
 <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-white">
 <label class="flex items-center gap-2 cursor-pointer">
                <input v-model="notifications.hideAdminInPunishments" :disabled="isReadOnly" type="checkbox" />
                Hide Admin Name In Punishments
              </label>
 <label class="flex items-center gap-2 cursor-pointer">
                <input v-model="notifications.hideAdminInMessages" :disabled="isReadOnly" type="checkbox" />
                Hide Admin Name In Messages
              </label>
 <label class="flex items-center gap-2 cursor-pointer">
                <input v-model="notifications.hideDefaultAnnouncement" :disabled="isReadOnly" type="checkbox" />
                Suppress Default Announcement HUD
              </label>
 <label class="flex items-center gap-2 cursor-pointer">
                <input v-model="notifications.hideDefaultDirectMessage" :disabled="isReadOnly" type="checkbox" />
                Suppress Default DM HUD
              </label>
            </div>

 <div class="space-y-1.5">
 <label class="text-[11px] font-bold uppercase text-[#8A96A8]">Scheduled Restart Author</label>
 <input v-model="notifications.scheduledRestartAuthor" :disabled="isReadOnly" type="text" class="bl-input w-64" />
            </div>

 <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
 <div class="p-3 bg-white/[0.03] space-y-2">
 <div class="text-xs font-extrabold uppercase text-[#00AAFF]">Announcement Style</div>
 <div class="grid grid-cols-2 gap-2 text-xs">
 <label class="flex flex-col gap-1">
 <span class="text-[10px] text-[#8A96A8]">Background</span>
 <input v-model="notifications.announcementStyle.backgroundColor" :disabled="isReadOnly" type="color" class="h-8 w-full bg-transparent" />
                  </label>
 <label class="flex flex-col gap-1">
 <span class="text-[10px] text-[#8A96A8]">Border / Accent</span>
 <input v-model="notifications.announcementStyle.borderColor" :disabled="isReadOnly" type="color" class="h-8 w-full bg-transparent" />
                  </label>
                </div>
              </div>
 <div class="p-3 bg-white/[0.03] space-y-2">
 <div class="text-xs font-extrabold uppercase text-[#F53CA5]">Direct Message Style</div>
 <div class="grid grid-cols-2 gap-2 text-xs">
 <label class="flex flex-col gap-1">
 <span class="text-[10px] text-[#8A96A8]">Background</span>
 <input v-model="notifications.directMessageStyle.backgroundColor" :disabled="isReadOnly" type="color" class="h-8 w-full bg-transparent" />
                  </label>
 <label class="flex flex-col gap-1">
 <span class="text-[10px] text-[#8A96A8]">Border / Accent</span>
 <input v-model="notifications.directMessageStyle.borderColor" :disabled="isReadOnly" type="color" class="h-8 w-full bg-transparent" />
                  </label>
                </div>
              </div>
            </div>

 <div class="flex justify-end pt-2">
 <button v-if="!isReadOnly" type="button" class="bl-btn-primary" :disabled="isSaving" @click="saveCard('game-notifications')">
 <Save class="w-3.5 h-3.5" /> Zapisz powiadomienia
              </button>
            </div>
          </div>
        </template>
      </div>
  </div>
</template>
