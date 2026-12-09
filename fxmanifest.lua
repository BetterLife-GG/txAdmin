author 'BetterLife'
description 'BetterLife server management platform.'
version 'REPLACE-VERSION'
ui_label 'BetterLife'

fx_version 'cerulean'
game 'common'
-- NOTE: required for builds that ship both node16 (default) and node22, the version is checked in entrypoint.js
node_version '22'

shared_scripts {
    'resource/shared.lua'
}

server_scripts {
    'entrypoint.js', --must run before sv_main.lua
    'resource/sv_main.lua', --must run first
    'resource/sv_admins.lua',
    'resource/sv_logger.lua',
    'resource/sv_resources.lua',
    'resource/sv_playerlist.lua',
    'resource/sv_ctx.lua',
    'resource/sv_initialData.lua',
    'resource/sv_schedule.lua',
}

server_exports {
    'scheduleRestart',
    'cancelRestart',
    'getScheduledRestart',
    'restartServer'
}

client_scripts {
    'resource/cl_main.lua',
    'resource/cl_logger.lua',
}

ui_page 'nui/index.html'

files {
    'nui/**/*',

    -- WebPipe optimization:
    'panel/**/*',
    'web/public/**/*',
}
