<p align="center">
    <p align="center">
        <img src="docs/banner.png">
    </p>
    <p align="center">
        In 2019 <b>txAdmin</b> was created, with the objective of making FiveM server management accessible to everyone – no matter their skill level! <br/>
        Today, <b>txAdmin</b> is <i>the</i> <b>full featured</b> web panel & in-game menu to Manage & Monitor your FiveM/RedM Server, in use by over <strong>29.000</strong> servers worldwide at any given time!
    </p>
    <p align="center">
        Join our Discord Server: &nbsp; <a href="https://discord.gg/AFAAXzq"><img src="https://discordapp.com/api/guilds/577993482761928734/widget.png?style=shield"></img></a>
    </p>
    <p align="center">
        <a href="https://zap-hosting.com/txadmin4" target="_blank" rel="noopener">
            <img src="docs/zaphosting.png" alt="zap-hosting"></img>
        </a>
    </p>
</p>

## 🚀 Fork Features: Single-Port Multi-Server, Per-Server Permissions, Lua Scheduler & Discord OAuth2

This fork enhances **txAdmin** with native single-port multi-server orchestration, per-server admin permissions, global Discord OAuth2 authentication, programmatic Lua restart exports, and enterprise security hardening.

### 🌟 What's New in This Fork (`v8.2.0`):

1. **Nuxt 3 BetterLife Web Panel & Extended Server Tooling:**
   - **Rebuilt Nuxt 3 + Tailwind Web Panel**: Faster static-generated UI with Global Overview, Live Monitor, Surveillance, World Scripts, Database Explorer, and integrated `blAdmin` / `blRuncode` controls.
   - **Customizable In-Game Notifications (`Settings → Game Notifications`)**: Live visual style editor with presets for in-game **Announcements** and **Direct Messages** (colors, gradients, borders, blur, opacity, typography, position, icons, sound, duration, title templates with `{author}`) synced live to connected players without server restart.
   - **Configurable Restart Author & Deduplicated Scheduler**: Defaults scheduled restart broadcasts to **`Serwer`** instead of `txAdmin` (editable per server), and prevents duplicate `scheduledRestart` announcements from timer overlap or dual Lua/HTTP dispatch.

2. **Single-Port Multi-Server Architecture (`:40120` & `/s/:slug`):**
   - **Unified Panel & Server Switcher**: Manage multiple FXServer instances from a single txAdmin web interface (`:40120`). Switch servers instantly from the top-bar switcher with live health status, player counts, and slot limits (`playerCount/maxClients`).
   - **URL Slug Routing & Lifecycle Management (`/servers`)**: Every instance runs under `/s/<slug>/...` with isolated configs, logs, schedulers, Discord bots, and `roomName#serverSlug` WebSocket rooms. Create new profiles, import existing `txData` profiles, rename Display Names and URL slugs, set `customFxsPath`, toggle `autoStart`, or remove instances from the UI.
   - **Shared vs Isolated Database Modes**: Choose per server between **Shared Database** (global bans, warns & allowlist across instances) or **Isolated Database** (`playersDB.json` per profile), while retaining env-based `TXHOST_PLAYERS_DB_PATH`, `TXHOST_ADMINS_FILE_PATH`, `TXHOST_PROFILE`, and `TXHOST_LUACOM_TOKEN` compatibility.
   - **Clear Scope Separation**: Dedicated **Global** vs **Local** vs **Shared/Local DB** badges across the navbar, sidebar, Settings cards, Admins, and Global Settings (`txData/globalConfig.json`).

3. **Per-Server Admin Access & Global Discord OAuth2:**
   - **Granular Multi-Server Permissions**: Restrict staff members to specific servers (`allowedServers`) or `*`, and configure optional **per-server permission overrides** on top of global Base Permissions—with server display names shown alongside `/s/<slug>` labels.
   - **Global Discord OAuth2 Login**: Configure a single Discord Application (`Client ID` / `Client Secret`) globally in `System → Servers & Global` (redirect URI: `/login/discord/callback`), with state CSRF validation, automatic Discord avatar sync, and **7-day** persistent sessions for Discord and password logins.

4. **Lua Restart Scheduler Exports & Events (`resource/sv_schedule.lua`):**
   - Schedule, inspect, or cancel txAdmin server restarts directly from FXServer Lua resources (supports both coroutine return values and optional callbacks):
     - `exports.monitor:scheduleRestart(time, reason, cb)` / `txAdmin:scheduleRestart`
     - `exports.monitor:cancelRestart(reason, cb)` / `txAdmin:cancelRestart`
     - `exports.monitor:getScheduledRestart(cb)` / `txAdmin:getScheduledRestart`
     - `exports.monitor:restartServer(reason, cb)` / `txAdmin:restartServer`
   - Includes `txaScheduleRestart` server console commands.

5. **Security Hardening, Reverse Proxy & Linux Fixes:**
   - **Security Hardening**: Privilege escalation guards across `allowedServers` and `serverPermissions`, strict `importProfileName` traversal & `customFxsPath` checks, `manage.servers`-only access to global OAuth secrets, and Zod request validation on multi-server endpoints.
   - **Reverse Proxy Real-IP Resolution**: Supports `CF-Connecting-IP`, `X-Real-IP`, and `X-Forwarded-For` from trusted local reverse proxies (full IPv4/IPv6 support via `net.isIP`) to prevent rate-limiter lockouts without opening header spoofing.
   - **Reliability & Linux Fixes**: Removed hardcoded prerelease expiration cutoff (`checkPreRelease.ts`), fixed Linux path case-sensitivity, static asset `ENOENT` fault-tolerance, and `AsyncLocalStorage` preservation across async HTTP health/metrics checks.

📖 **Documentation:**
- **[Multi-Server Architecture & Setup Guide](docs/multi-server.md)**
- **[Discord OAuth2 Configuration Guide](docs/discord-oauth.md)**
- **[Environment Variables Reference](docs/env-config.md)**

## Main Features
- Recipe-based Server Deployer: create a server in under 60 seconds! ([docs/recipe.md](docs/recipe.md))
- Start/Stop/Restart your server instance or resources
- Full-featured in-game admin menu:
    - Player Mode: NoClip, God, SuperJump
    - Teleport:  waypoint, coords and back
    - Vehicle: Spawn, Fix, Delete, Boost
    - Heal: yourself, everyone
    - Send Announcements
    - Reset World Area
    - Show player IDs
    - Player search/sort by distance, ID, name
    - Player interactions: Go To, Bring, Spectate, Freeze
    - Player troll: make drunk, set fire, wild attack
    - Player ban/warn/dm
- Access control:
    - Login via Cfx.re or password
    - Admin permission system ([docs/permissions.md](docs/permissions.md))
    - Action logging
- Discord Integration:
    - Server configurable, persistent, auto-updated status embed
    - Command to whitelist players
    - Command to display player infos
- Monitoring:
    - Auto Restart FXServer on crash or hang
    - Server’s CPU/RAM consumption
    - Live Console (with log file, command history and search)
    - Server threads performance chart with player count
    - Server Activity Log (connections/disconnections, kills, chat, explosions and [custom commands](docs/custom-server-log.md))
- Player Manager:
    - [Warning system](https://www.youtube.com/watch?v=DeE0-5vtZ4E) & Ban system
    - Whitelist system (Discord member, Discord Role, Approved License, Admin-only)
    - Take notes about players
    - Keep track of player's play and session time
    - Self-contained player database (no MySQL required!)
    - Clean/Optimize the database by removing old players, or bans/warns/whitelists
- Real-time playerlist
- Scheduled restarts with warning announcements and custom events ([docs/events.md](docs/events.md))
- Translated into over 30 languages ([docs/translation.md](docs/translation.md))
- FiveM's Server CFG editor & validator
- Responsive web interface with Dark Mode 😎
- And much more...

Also, check our [Feature Graveyard](docs/feature-graveyard.md) for the features that are no longer among us (😔 RIP).

## Running txAdmin
- Since early 2020, **txAdmin is a component of FXServer, so there is no need to downloading or installing anything**.
- To start txAdmin, simply run FXServer **without** any `+exec server.cfg` launch argument, and FXServer will automatically start txAdmin.
- On first boot, a `txData` directory will be created to store txAdmin files, and you will need to open the URL provided in the console to configure your account and server.

  
## Configuration & Integrations
- Most configuration can be done inside the txAdmin settings page, but some configs (such as TCP interface & port) are only available through  Environment Variables, please see [docs/env-config.md](docs/env-config.md).
- You can listen to server events broadcasted by txAdmin to allow for custom behavior in your resources, please see [docs/events.md](docs/events.md).


## Contributing & Development
- All PRs should be based on the develop branch, including translation PRs.
- Before putting effort for any significant PR, make sure to join our discord and talk to us, since the change you want to do might not have been done for a reason or there might be some required context.
- If you want to build it or run from source, please check [docs/development.md](docs/development.md).


## License, Credits and Thanks
- This project is licensed under the [MIT License](https://github.com/tabarra/txAdmin/blob/master/LICENSE);
- ["Kick" button icons](https://www.flaticon.com/free-icon/users-avatar_8188385) made by __SeyfDesigner__ from [www.flaticon.com](https://www.flaticon.com);
- Warning Sounds ([1](https://freesound.org/people/Ultranova105/sounds/136756/)/[2](https://freesound.org/people/Ultranova105/sounds/136754/)) made by __Ultranova105__ are licensed under [CC 3.0 BY](http://creativecommons.org/licenses/by/3.0/);
- [Announcement Sound](https://freesound.org/people/IENBA/sounds/545495/) made by __IENBA__ is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/);
- [Message Sound](https://freesound.org/people/Divinux/sounds/198414/) made by __Divinux__ is licensed under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/);
- Especial thanks to everyone that contributed to this project, especially the very fine Discord folks that provide support for others;
