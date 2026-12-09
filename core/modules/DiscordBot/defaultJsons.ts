export const defaultEmbedJson = JSON.stringify({
    "title": "{{serverName}}",
    "url": "{{serverBrowserUrl}}",
    "description": "Konfiguracja statusu serwera w `BetterLife > Settings > Discord Bot`.",
    "fields": [
        {
            "name": "> STATUS",
            "value": "```\n{{statusString}}\n```",
            "inline": true
        },
        {
            "name": "> PLAYERS",
            "value": "```\n{{serverClients}}/{{serverMaxClients}}\n```",
            "inline": true
        },
        {
            "name": "> F8 CONNECT COMMAND",
            "value": "```\nconnect 123.123.123.123\n```"
        },
        {
            "name": "> NEXT RESTART",
            "value": "```\n{{nextScheduledRestart}}\n```",
            "inline": true
        },
        {
            "name": "> UPTIME",
            "value": "```\n{{uptime}}\n```",
            "inline": true
        }
    ]
});

export const defaultEmbedConfigJson = JSON.stringify({
    "onlineString": "🟢 Online",
    "onlineColor": "#2A8CFF",
    "partialString": "🟡 Partial",
    "partialColor": "#F59E0B",
    "offlineString": "🔴 Offline",
    "offlineColor": "#EF4444",
    "buttons": [
        {
            "label": "Connect",
            "url": "{{serverJoinUrl}}"
        }
    ].filter(Boolean)
});
