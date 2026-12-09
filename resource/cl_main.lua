-- =============================================
--  NUI Messaging & ServerCtx Synchronization
-- =============================================
ServerCtx = false

--- Send data to the NUI frame
---@param action string
---@param data any
function sendMenuMessage(action, data)
    SendNUIMessage({
        action = action,
        data = data
    })
end

--- Updates ServerCtx based on GlobalState and forwards it to NUI
function updateServerCtx()
    local stateBagServerCtx = GlobalState.txAdminServerCtx
    if stateBagServerCtx == nil then
        debugPrint('^3ServerCtx fallback support activated.')
        TriggerServerEvent('txsv:req:serverCtx')
    else
        ServerCtx = stateBagServerCtx
        debugPrint('^2ServerCtx updated from global state.')
        sendMenuMessage('setServerCtx', ServerCtx)
    end
end

RegisterNetEvent('txcl:setServerCtx', function(ctx)
    if type(ctx) ~= 'table' then return end
    ServerCtx = ctx
    debugPrint('^2ServerCtx updated from server event.')
    sendMenuMessage('setServerCtx', ServerCtx)
end)

-- =============================================
--  Announcements & Direct Messages
-- =============================================
RegisterNetEvent('txcl:showAnnouncement', function(message, author)
    sendMenuMessage('addAnnounceMessage', {
        message = message,
        author = author
    })
end)

RegisterNetEvent('txcl:showDirectMessage', function(message, author)
    sendMenuMessage('addDirectMessage', {
        message = message,
        author = author
    })
end)

-- =============================================
--  CSRF Protected NUI Callback Helper
-- =============================================
function IsNuiRequestOriginValid(headers)
    if type(headers) ~= 'table' then
        return false
    end
    if headers['Origin'] == nil then
        return true
    end
    if type(headers['Origin']) ~= 'string' or headers['Origin'] == '' then
        return false
    end
    if headers['Origin'] == 'https://cfx-nui-monitor' or headers['Origin'] == 'https://monitor' then
        return true
    end
    return false
end

function RegisterSecureNuiCallback(callbackName, funcCallback)
    RegisterRawNuiCallback(callbackName, function(req, nuiCallback)
        if not IsNuiRequestOriginValid(req.headers) then
            debugPrint(('^1Invalid NUI callback origin for %s'):format(callbackName))
            return nuiCallback({
                status = 403,
                body = '{}',
            })
        end

        funcCallback(json.decode(req.body), function(data)
            nuiCallback({
                status = 200,
                body = type(data) == 'table' and json.encode(data) or '{}',
            })
        end)
    end)
end

RegisterSecureNuiCallback('reactLoaded', function(_, cb)
    debugPrint('NUI loaded, syncing ServerCtx.')
    CreateThread(function()
        updateServerCtx()
        while ServerCtx == false do Wait(0) end
        sendMenuMessage('setGameName', GAME_NAME)
        sendMenuMessage('setDebugMode', TX_DEBUG_MODE)
        sendMenuMessage('setServerCtx', ServerCtx)
    end)
    cb({})
end)

-- Remove internal command suggestions from chat
CreateThread(function()
    Wait(1000)
    local suggestionsToRemove = {
        '/txaPing',
        '/txaEvent',
        '/txaReportResources',
        '/txaSetDebugMode',
        '/txaInitialData',
    }
    for i = 1, #suggestionsToRemove do
        TriggerEvent('chat:removeSuggestion', suggestionsToRemove[i])
    end
end)
