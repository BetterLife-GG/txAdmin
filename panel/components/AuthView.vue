<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { KeyRound, Loader2, LogIn, ShieldAlert } from 'lucide-vue-next';
import { fetchWithTimeout } from '../composables/useApi';
import { LogoutReasonHash } from '../utils/navigation';
import type {
  ApiAddMasterPinResp,
  ApiOauthCallbackResp,
  ApiOauthRedirectResp,
  ApiVerifyPasswordResp,
} from '@shared/authApiTypes';

const { authData, currentPathname, navigateTo } = usePanelState();

const username = ref('');
const password = ref('');
const pin = ref('');
const masterPassword = ref('');
const masterConfirm = ref('');
const errorMessage = ref('');
const isBusy = ref(false);
const showPasswordForm = ref(false);

const hasMasterAccount = computed(() =>
  typeof window !== 'undefined' ? (window.txConsts?.hasMasterAccount ?? true) : true
);
const isDiscordEnabled = computed(() =>
  Boolean(typeof window !== 'undefined' ? window.txConsts?.isDiscordAuthEnabled : false)
);

const authMode = computed(() => {
  const p = currentPathname.value;
  if (p.startsWith('/login/discord/callback')) return 'discord_callback';
  if (p.startsWith('/login/callback')) return 'cfxre_callback';
  if (p.startsWith('/addMaster/callback')) return 'add_master_callback';
  if (p.startsWith('/addMaster/save')) return 'add_master_save';
  if (p.startsWith('/addMaster') || !hasMasterAccount.value) return 'add_master_pin';
  return 'login';
});

onMounted(async () => {
  const hash = window.location.hash;
  if (hash === LogoutReasonHash.LOGOUT) errorMessage.value = 'Wylogowano pomyślnie.';
  else if (hash === LogoutReasonHash.EXPIRED) errorMessage.value = 'Sesja wygasła. Zaloguj się ponownie.';
  else if (hash === LogoutReasonHash.UPDATED) errorMessage.value = 'Panel został zaktualizowany. Zaloguj się ponownie.';
  else if (hash === LogoutReasonHash.MASTER_ALREADY_SET) errorMessage.value = 'Konto master jest już skonfigurowane.';
  else if (hash === LogoutReasonHash.SHUTDOWN) errorMessage.value = 'Panel został zatrzymany. Uruchom go ponownie.';
  if (hash && authMode.value === 'login') window.location.hash = '';

  if (authMode.value === 'add_master_pin' && /^#\d{4}$/.test(window.location.hash)) {
    pin.value = window.location.hash.slice(1);
  }

  if (
    authMode.value === 'cfxre_callback' ||
    authMode.value === 'discord_callback' ||
    authMode.value === 'add_master_callback'
  ) {
    isBusy.value = true;
    try {
      const endpoint =
        authMode.value === 'discord_callback'
          ? '/auth/discord/callback'
          : authMode.value === 'cfxre_callback'
            ? '/auth/cfxre/callback'
            : '/auth/addMaster/callback';
      const data = await fetchWithTimeout<ApiOauthCallbackResp | any>(endpoint, {
        method: 'POST',
        body: { redirectUri: window.location.href },
      });
      if ('errorCode' in data || 'errorTitle' in data || 'error' in data) {
        errorMessage.value =
          data.errorMessage || data.error || data.errorCode || 'Logowanie OAuth nie powiodło się.';
      } else if (authMode.value === 'add_master_callback') {
        navigateTo('/addMaster/save', true);
      } else {
        authData.value = data;
      }
    } catch (e: any) {
      errorMessage.value = e?.message || 'Błąd autoryzacji OAuth.';
    } finally {
      isBusy.value = false;
    }
  }
});

async function submitPasswordLogin() {
  errorMessage.value = '';
  isBusy.value = true;
  try {
    const version = encodeURIComponent(window.txConsts?.txaVersion ?? '0.0.0');
    const data = await fetchWithTimeout<ApiVerifyPasswordResp>(`/auth/password?uiVersion=${version}`, {
      method: 'POST',
      body: { username: username.value, password: password.value },
    });
    if ('error' in data) {
      if (data.error === 'refreshToUpdate') {
        window.location.href = `/login${LogoutReasonHash.UPDATED}`;
        window.location.reload();
        return;
      }
      if (data.error === 'no_admins_setup') {
        navigateTo('/addMaster/pin', true);
        return;
      }
      errorMessage.value = data.error;
    } else {
      authData.value = data;
    }
  } catch (e: any) {
    errorMessage.value = e?.message || 'Żądanie logowania nie powiodło się.';
  } finally {
    isBusy.value = false;
  }
}

async function startOAuth(provider: 'cfxre' | 'discord') {
  errorMessage.value = '';
  isBusy.value = true;
  try {
    const endpoint = provider === 'discord' ? '/auth/discord/redirect' : '/auth/cfxre/redirect';
    const data = await fetchWithTimeout<ApiOauthRedirectResp>(
      `${endpoint}?origin=${encodeURIComponent(window.location.origin)}`
    );
    if ('error' in data) {
      errorMessage.value = data.error;
    } else if (data.authUrl) {
      window.location.href = data.authUrl;
    }
  } catch (e: any) {
    errorMessage.value = e?.message || 'Przekierowanie OAuth nie powiodło się.';
  } finally {
    isBusy.value = false;
  }
}

async function submitMasterPin() {
  errorMessage.value = '';
  isBusy.value = true;
  try {
    const data = await fetchWithTimeout<ApiAddMasterPinResp>('/auth/addMaster/pin', {
      method: 'POST',
      body: { pin: pin.value || '0000', origin: window.location.origin },
    });
    if ('error' in data) {
      errorMessage.value = data.error;
    } else {
      window.location.href = data.authUrl;
    }
  } catch (e: any) {
    errorMessage.value = e?.message || 'Weryfikacja PIN nie powiodła się.';
  } finally {
    isBusy.value = false;
  }
}

async function submitMasterSave() {
  errorMessage.value = '';
  if (masterPassword.value !== masterConfirm.value) {
    errorMessage.value = 'Hasła nie są identyczne.';
    return;
  }
  isBusy.value = true;
  try {
    const data = await fetchWithTimeout<any>('/auth/addMaster/save', {
      method: 'POST',
      body: { password: masterPassword.value },
    });
    if ('error' in data) {
      errorMessage.value = data.error;
    } else {
      authData.value = data;
    }
  } catch (e: any) {
    errorMessage.value = e?.message || 'Nie udało się utworzyć konta master.';
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <div class="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#0c101b] px-4">
    <!-- Subtle dot grid -->
    <div
      class="pointer-events-none absolute inset-0 z-0 opacity-[0.03]"
      style="background-image: radial-gradient(#ffffff 1px, transparent 1px); background-size: 32px 32px;"
    />

    <!-- Vice Logo Ambient Spotlight (#2C9BFF + #F53CA5, zero blur filter) -->
    <div
      class="pointer-events-none absolute inset-0 z-0"
      style="background-image: radial-gradient(620px 620px at 50% 50%, rgba(44, 155, 255, 0.16), rgba(245, 60, 165, 0.08) 45%, transparent 74%);"
    />

    <div
      class="relative z-10 bg-[#131826] rounded-2xl p-8 sm:p-10 shadow-[0_24px_70px_rgba(0,0,0,0.65)] flex flex-col items-center justify-center w-full max-w-[390px]"
    >
      <div class="mb-5">
        <BetterLifeBrand compact />
      </div>

      <h2 class="text-lg font-semibold mb-6 text-white tracking-tight text-center">
        <template v-if="authMode === 'add_master_pin'">Konfiguracja Master</template>
        <template v-else-if="authMode === 'add_master_save'">Ustaw hasło Master</template>
        <template v-else-if="authMode.includes('callback')">Weryfikacja sesji...</template>
        <template v-else>Wymagane logowanie</template>
      </h2>

      <div
        v-if="errorMessage"
        class="w-full mb-5 flex items-start gap-2.5 p-3 rounded-xl bg-red-500/10 text-xs text-red-300 whitespace-pre-wrap"
      >
        <ShieldAlert class="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        <span>{{ errorMessage }}</span>
      </div>

      <!-- Callback Spinner -->
      <div v-if="authMode.includes('callback')" class="py-6 flex flex-col items-center justify-center gap-3 w-full">
        <Loader2 v-if="isBusy || !errorMessage" class="w-8 h-8 animate-spin text-[#2C9BFF]" />
        <p class="text-sm text-slate-400">
          {{ errorMessage ? 'Błąd autoryzacji' : 'Trwa logowanie...' }}
        </p>
        <button
          v-if="errorMessage"
          type="button"
          class="w-full mt-2 py-2.5 px-4 rounded-xl bg-[#1e263d] hover:bg-[#27334f] text-sm text-white transition-colors"
          @click="navigateTo('/login', true)"
        >
          Powrót do logowania
        </button>
      </div>

      <!-- Master PIN Form -->
      <form v-else-if="authMode === 'add_master_pin'" class="w-full space-y-4" @submit.prevent="submitMasterPin">
        <p class="text-xs text-slate-400 text-center -mt-3">
          Wpisz 4-cyfrowy kod PIN wyświetlony w konsoli serwera
        </p>
        <input
          v-model="pin"
          type="text"
          maxlength="4"
          class="w-full px-4 py-3 rounded-xl bg-[#0b0f1a] text-white text-center text-2xl font-mono tracking-[0.45em] outline-none focus:bg-[#1e263d] transition-colors"
          placeholder="0000"
          required
        />
        <button
          type="submit"
          class="w-full flex items-center justify-center gap-2.5 bg-[#DC1F5B] hover:bg-[#c2184e] text-white px-5 py-3 rounded-xl font-semibold text-sm transition-all shadow-[0_0_24px_rgba(220,31,91,0.32)] hover:shadow-[0_0_32px_rgba(220,31,91,0.48)] disabled:opacity-50"
          :disabled="isBusy"
        >
          <Loader2 v-if="isBusy" class="w-4 h-4 animate-spin" />
          <svg v-else class="w-5 h-4 shrink-0" fill="currentColor" viewBox="51.12 12.29 329.06 231.43">
            <path d="M242.956504 146.0804v-.723216l-4.339296-57.85728c-.12113868-1.56702827-.78288132-2.92305827-1.988844-4.06809s-2.59092132-1.717638-4.158492-1.717638h-33.629544c-1.56702827 0-2.95307173.57260627-4.158492 1.717638-1.20542027 1.14503173-1.86824773 2.50106173-1.988844 4.06809l-4.339296 57.85728v.723216c-.12059627 1.446432.361608 2.65239468 1.446432 3.61608 1.084824.96368532 2.350452 1.446432 3.796884 1.446432h44.116176c1.446432 0 2.71206-.48274668 3.796884-1.446432 1.084824-.96368532 1.56757068-2.169648 1.446432-3.61608zm137.230236 84.435468c0 8.79973068-2.77172532 13.198692-8.316984 13.198692H244.58374c1.56757068 0 2.892864-.57314868 3.977688-1.717638 1.084824-1.14448932 1.56757068-2.50051932 1.446432-4.06809l-3.61608-46.285824c-.12113868-1.56757068-.78288132-2.92360068-1.988844-4.06809s-2.59092132-1.717638-4.158492-1.717638h-49.178688c-1.56702827 0-2.95307173.57314868-4.158492 1.717638-1.20542027 1.14448932-1.86824773 2.50051932-1.988844 4.06809l-3.61608 46.285824c-.12059627 1.56757068.361608 2.92360068 1.446432 4.06809s2.41065973 1.717638 3.977688 1.717638H59.440444c-5.54471627 0-8.316984-4.39896132-8.316984-13.198692 0-6.508944 1.56702827-13.50063468 4.700904-20.973264l75.395268-188.759376c.96422773-2.29024427 2.531256-4.27908827 4.700904-5.966532 2.169648-1.68744373 4.45989227-2.531256 6.870552-2.531256h61.292556c-1.56702827 0-2.95307173.57260627-4.158492 1.717638-1.20542027 1.14503173-1.86824773 2.50106173-1.988844 4.06809l-2.71206 34.714368c-.12059627 1.68744373.361608 3.073668 1.446432 4.158492 1.084824 1.084824 2.41065973 1.627236 3.977688 1.627236h30.013464c1.56757068 0 2.892864-.542412 3.977688-1.627236 1.084824-1.084824 1.56757068-2.47104827 1.446432-4.158492l-2.71206-34.714368c-.12113868-1.56702827-.78288132-2.92305827-1.988844-4.06809s-2.59092132-1.717638-4.158492-1.717638h61.292556c2.41011732 0 4.700904.84381227 6.870552 2.531256 2.169648 1.68744373 3.73721868 3.67628773 4.700904 5.966532l75.395268 188.759376c3.13333332 7.47262932 4.700904 14.46432 4.700904 20.973264z" fill-rule="nonzero" />
          </svg>
          <span>Połącz z Cfx.re</span>
        </button>
      </form>

      <!-- Master Password Save Form -->
      <form v-else-if="authMode === 'add_master_save'" class="w-full space-y-4" @submit.prevent="submitMasterSave">
        <div class="space-y-1.5">
          <label class="block text-xs font-medium text-slate-400">Nowe hasło</label>
          <input
            v-model="masterPassword"
            type="password"
            class="w-full px-3.5 py-2.5 rounded-xl bg-[#0b0f1a] text-sm text-white placeholder-slate-500 outline-none focus:bg-[#1e263d] transition-colors"
            placeholder="Minimum 6 znaków"
            minlength="6"
            required
          />
        </div>
        <div class="space-y-1.5">
          <label class="block text-xs font-medium text-slate-400">Potwierdź hasło</label>
          <input
            v-model="masterConfirm"
            type="password"
            class="w-full px-3.5 py-2.5 rounded-xl bg-[#0b0f1a] text-sm text-white placeholder-slate-500 outline-none focus:bg-[#1e263d] transition-colors"
            placeholder="Powtórz hasło"
            minlength="6"
            required
          />
        </div>
        <button
          type="submit"
          class="w-full flex items-center justify-center gap-2 bg-[#2C9BFF] hover:bg-[#5CB3FF] text-[#07111e] px-5 py-3 rounded-xl font-bold text-sm transition-colors disabled:opacity-50"
          :disabled="isBusy"
        >
          <Loader2 v-if="isBusy" class="w-4 h-4 animate-spin" />
          <span>Utwórz konto Master</span>
        </button>
      </form>

      <!-- Standard Login Screen with Official Discord Blurple & Cfx.re Flame Orange -->
      <div v-else class="w-full space-y-3">
        <!-- Official Discord Blurple (#5865F2) -->
        <button
          v-if="isDiscordEnabled"
          type="button"
          class="w-full flex items-center justify-center gap-3 bg-[#5865F2] hover:bg-[#4752C4] text-white px-6 py-3.5 rounded-xl font-semibold text-sm transition-all shadow-[0_0_24px_rgba(88,101,242,0.35)] hover:shadow-[0_0_32px_rgba(88,101,242,0.5)] disabled:opacity-50"
          :disabled="isBusy"
          @click="startOAuth('discord')"
        >
          <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path
              d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z"
            />
          </svg>
          <span>Zaloguj się przez Discord</span>
        </button>

        <!-- Official Cfx.re CitizenFX Crimson (#DC1F5B) -->
        <button
          type="button"
          class="w-full flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl font-semibold text-sm text-white bg-[#DC1F5B] hover:bg-[#c2184e] transition-all shadow-[0_0_24px_rgba(220,31,91,0.32)] hover:shadow-[0_0_32px_rgba(220,31,91,0.48)] disabled:opacity-50"
          :disabled="isBusy"
          @click="startOAuth('cfxre')"
        >
          <svg class="w-5 h-4 shrink-0" fill="currentColor" viewBox="51.12 12.29 329.06 231.43">
            <path d="M242.956504 146.0804v-.723216l-4.339296-57.85728c-.12113868-1.56702827-.78288132-2.92305827-1.988844-4.06809s-2.59092132-1.717638-4.158492-1.717638h-33.629544c-1.56702827 0-2.95307173.57260627-4.158492 1.717638-1.20542027 1.14503173-1.86824773 2.50106173-1.988844 4.06809l-4.339296 57.85728v.723216c-.12059627 1.446432.361608 2.65239468 1.446432 3.61608 1.084824.96368532 2.350452 1.446432 3.796884 1.446432h44.116176c1.446432 0 2.71206-.48274668 3.796884-1.446432 1.084824-.96368532 1.56757068-2.169648 1.446432-3.61608zm137.230236 84.435468c0 8.79973068-2.77172532 13.198692-8.316984 13.198692H244.58374c1.56757068 0 2.892864-.57314868 3.977688-1.717638 1.084824-1.14448932 1.56757068-2.50051932 1.446432-4.06809l-3.61608-46.285824c-.12113868-1.56757068-.78288132-2.92360068-1.988844-4.06809s-2.59092132-1.717638-4.158492-1.717638h-49.178688c-1.56702827 0-2.95307173.57314868-4.158492 1.717638-1.20542027 1.14448932-1.86824773 2.50051932-1.988844 4.06809l-3.61608 46.285824c-.12059627 1.56757068.361608 2.92360068 1.446432 4.06809s2.41065973 1.717638 3.977688 1.717638H59.440444c-5.54471627 0-8.316984-4.39896132-8.316984-13.198692 0-6.508944 1.56702827-13.50063468 4.700904-20.973264l75.395268-188.759376c.96422773-2.29024427 2.531256-4.27908827 4.700904-5.966532 2.169648-1.68744373 4.45989227-2.531256 6.870552-2.531256h61.292556c-1.56702827 0-2.95307173.57260627-4.158492 1.717638-1.20542027 1.14503173-1.86824773 2.50106173-1.988844 4.06809l-2.71206 34.714368c-.12059627 1.68744373.361608 3.073668 1.446432 4.158492 1.084824 1.084824 2.41065973 1.627236 3.977688 1.627236h30.013464c1.56757068 0 2.892864-.542412 3.977688-1.627236 1.084824-1.084824 1.56757068-2.47104827 1.446432-4.158492l-2.71206-34.714368c-.12113868-1.56702827-.78288132-2.92305827-1.988844-4.06809s-2.59092132-1.717638-4.158492-1.717638h61.292556c2.41011732 0 4.700904.84381227 6.870552 2.531256 2.169648 1.68744373 3.73721868 3.67628773 4.700904 5.966532l75.395268 188.759376c3.13333332 7.47262932 4.700904 14.46432 4.700904 20.973264z" fill-rule="nonzero" />
          </svg>
          <span>Zaloguj się przez Cfx.re</span>
        </button>

        <div v-if="showPasswordForm" class="pt-3 space-y-3">
          <form class="space-y-3" @submit.prevent="submitPasswordLogin">
            <input
              v-model="username"
              type="text"
              class="w-full px-3.5 py-2.5 rounded-xl bg-[#0b0f1a] text-sm text-white placeholder-slate-500 outline-none focus:bg-[#1e263d] transition-colors"
              placeholder="Nazwa użytkownika"
              autocomplete="username"
              required
            />
            <input
              v-model="password"
              type="password"
              class="w-full px-3.5 py-2.5 rounded-xl bg-[#0b0f1a] text-sm text-white placeholder-slate-500 outline-none focus:bg-[#1e263d] transition-colors"
              placeholder="Hasło"
              autocomplete="current-password"
              required
            />
            <button
              type="submit"
              class="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2C9BFF] hover:bg-[#5CB3FF] text-[#07111e] font-bold text-sm transition-colors disabled:opacity-50"
              :disabled="isBusy"
            >
              <Loader2 v-if="isBusy" class="w-4 h-4 animate-spin" />
              <LogIn v-else class="w-4 h-4" />
              <span>Zaloguj się</span>
            </button>
          </form>
        </div>

        <button
          type="button"
          class="w-full pt-2 text-center text-xs text-slate-400 hover:text-white transition-colors"
          @click="showPasswordForm = !showPasswordForm"
        >
          {{ showPasswordForm ? 'Ukryj logowanie hasłem' : 'Zaloguj się hasłem' }}
        </button>
      </div>
    </div>
  </div>
</template>
