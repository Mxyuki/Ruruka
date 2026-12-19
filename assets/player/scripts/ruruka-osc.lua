-- <-- Interface du lecteur Ruruka : une barre flottante dessinée dans la vidéo, qui disparaît seule -->
-- Tout est du dessin ASS en pixels d'écran. Rien ne tourne tant que l'interface est cachée.

local hideDelaySeconds = 2
local refreshSeconds = 0.5
local seekStepSeconds = 10
local promptSeconds = 10
local volumeWidth = 170
local volumeSliderMinWidth = 106
local volumeButtonWidth = 40
local volumeWheelStep = 2
local barHeight = 104
local barMargin = 22
local subtitleGapAboveBar = 18
-- Fond de la barre translucide (alpha ASS : 00 opaque, FF invisible) : la vidéo et les sous-titres restent devinables dessous
local barFillAlpha = '50'

local colors = {
    ink = '301E2B',
    surface = '302028',
    surfaceHover = '4A3440',
    text = 'EFF7FB',
    soft = 'E3BDD4',
    star = '42C5F4',
    sky = 'E6CB8F',
    track = '5C4652',
    cached = '8A7480',
}

local icons = {
    play = 'm 6 4 l 20 12 l 6 20',
    pause = 'm 6 4 l 10 4 l 10 20 l 6 20 m 14 4 l 18 4 l 18 20 l 14 20',
    volume = 'm 3 9 l 7 9 l 12 4 l 12 20 l 7 15 l 3 15 m 15 8 l 17 8 l 17 16 l 15 16 m 19 5 l 21 5 l 21 19 l 19 19',
    muted = 'm 3 9 l 7 9 l 12 4 l 12 20 l 7 15 l 3 15 m 14 9 l 15.5 7.5 l 22 15 l 20.5 16.5 m 14 15 l 20.5 7.5 l 22 9 l 15.5 16.5',
    fullscreen = 'm 3 3 l 10 3 l 10 6 l 6 6 l 6 10 l 3 10 m 14 3 l 21 3 l 21 10 l 18 10 l 18 6 l 14 6 m 3 14 l 6 14 l 6 18 l 10 18 l 10 21 l 3 21 m 18 14 l 21 14 l 21 21 l 14 21 l 14 18 l 18 18',
    camera = 'm 3 7 l 7 7 l 9 4 l 15 4 l 17 7 l 21 7 l 21 19 l 3 19 m 8 13 l 12 17 l 16 13 l 12 9',
    minimize = 'm 5 17 l 19 17 l 19 20 l 5 20',
    maximize = 'm 4 4 l 20 4 l 20 20 l 4 20 m 7 7 l 7 17 l 17 17 l 17 7',
    previous = 'm 5 4 l 8 4 l 8 20 l 5 20 m 20 4 l 20 20 l 9 12',
    next = 'm 4 4 l 15 12 l 4 20 m 16 4 l 19 4 l 19 20 l 16 20',
    close = 'm 5 7 l 7 5 l 12 10 l 17 5 l 19 7 l 14 12 l 19 17 l 17 19 l 12 14 l 7 19 l 5 17 l 10 12',
}

local overlay = mp.create_osd_overlay('ass-events')
local state = {
    isVisible = false,
    isInputActive = false,
    isRemainingShown = true,
    menu = nil,
    menuScroll = 0,
    mouseX = -1,
    mouseY = -1,
    drag = nil,
    zones = {},
    volumeArea = nil,
    tracks = {},
    chapters = {},
    previousEpisode = nil,
    nextEpisode = nil,
    promptEpisode = nil,
    isPromptDismissed = false,
    isPromptActive = false,
    subtitleLift = 0,
}
local hideTimer
local refreshTimer

local function clamp(value, low, high)
    return math.max(low, math.min(high, value))
end

local function escapeAss(text)
    return (tostring(text):gsub('\\', '\\\\'):gsub('{', '\\{'):gsub('}', '\\}'):gsub('\n', ' '))
end

local function formatTime(seconds)
    seconds = math.max(0, math.floor(seconds or 0))
    local hours = math.floor(seconds / 3600)
    local minutes = math.floor(seconds / 60) % 60
    if hours > 0 then return string.format('%d:%02d:%02d', hours, minutes, seconds % 60) end
    return string.format('%02d:%02d', minutes, seconds % 60)
end

local function truncate(text, maxCharacters)
    text = tostring(text)
    local length = 0
    local stopAt
    for position in text:gmatch('()[%z\1-\127\194-\244][\128-\191]*') do
        length = length + 1
        if length == maxCharacters then stopAt = position end
    end
    if length <= maxCharacters or not stopAt then return text end
    return text:sub(1, stopAt - 1) .. '…'
end

-- <-- Fabrique de dessin : chaque élément devient une ligne ASS -->
local function newCanvas()
    local lines = {}
    local canvas = {}

    -- cutout : un dessin dont la surface reste vide, pour ne pas assombrir un fond translucide posé par-dessus
    function canvas.path(path, color, alpha, cutout)
        local clip = cutout and string.format('\\iclip(%s)', cutout) or ''
        lines[#lines + 1] = string.format('{\\an7\\pos(0,0)\\bord0\\shad0%s\\1c&H%s&\\1a&H%s&\\p1}%s{\\p0}', clip, color, alpha or '00', path)
    end

    function canvas.text(x, y, text, size, color, align, font)
        lines[#lines + 1] = string.format('{\\an%d\\pos(%.1f,%.1f)\\bord0\\shad0\\fn%s\\fs%.1f\\1c&H%s&}%s',
            align or 4, x, y, font or 'Nunito ExtraBold', size, color, escapeAss(text))
    end

    function canvas.result()
        return table.concat(lines, '\n')
    end

    return canvas
end

local function roundedPath(x0, y0, x1, y1, radius)
    radius = math.min(radius, (x1 - x0) / 2, (y1 - y0) / 2)
    local k = radius * 0.45
    return string.format(
        'm %.1f %.1f l %.1f %.1f b %.1f %.1f %.1f %.1f %.1f %.1f l %.1f %.1f b %.1f %.1f %.1f %.1f %.1f %.1f ' ..
        'l %.1f %.1f b %.1f %.1f %.1f %.1f %.1f %.1f l %.1f %.1f b %.1f %.1f %.1f %.1f %.1f %.1f',
        x0 + radius, y0, x1 - radius, y0,
        x1 - k, y0, x1, y0 + k, x1, y0 + radius,
        x1, y1 - radius,
        x1, y1 - k, x1 - k, y1, x1 - radius, y1,
        x0 + radius, y1,
        x0 + k, y1, x0, y1 - k, x0, y1 - radius,
        x0, y0 + radius,
        x0, y0 + k, x0 + k, y0, x0 + radius, y0)
end

local function iconPath(name, x, y, size)
    local scale = size / 24
    local isHorizontal = true
    return (icons[name]:gsub('[%d%.]+', function(number)
        local origin = isHorizontal and x or y
        isHorizontal = not isHorizontal
        return string.format('%.1f', origin + tonumber(number) * scale)
    end))
end

-- <-- Le motif du carnet : contour d'encre et ombre pleine décalée, jamais de flou -->
-- Avec un fond translucide, l'encre est découpée sous le fond : seul le contour reste plein
local function drawSticker(canvas, x0, y0, x1, y1, radius, unit, fill, fillAlpha)
    local shadow = 3 * unit
    local border = 2 * unit
    local face = roundedPath(x0, y0, x1, y1, radius)
    local cutout = fillAlpha and face or nil
    canvas.path(roundedPath(x0 + shadow, y0 + shadow, x1 + shadow, y1 + shadow, radius), colors.ink, nil, cutout)
    canvas.path(roundedPath(x0 - border, y0 - border, x1 + border, y1 + border, radius + border), colors.ink, nil, cutout)
    canvas.path(face, fill or colors.surface, fillAlpha)
end

local function addZone(x0, y0, x1, y1, zone)
    zone.x0, zone.y0, zone.x1, zone.y1 = x0, y0, x1, y1
    state.zones[#state.zones + 1] = zone
    return state.mouseX >= x0 and state.mouseX <= x1 and state.mouseY >= y0 and state.mouseY <= y1
end

local function closeMenu()
    state.menu = nil
    state.menuScroll = 0
end

local function toggleMenu(name)
    if state.menu == name then
        closeMenu()
    else
        state.menu = name
        state.menuScroll = 0
    end
end

local function iconButton(canvas, x, y, size, name, onClick, color)
    local isHovered = addZone(x, y, x + size, y + size, { onClick = onClick })
    if isHovered then canvas.path(roundedPath(x, y, x + size, y + size, size / 2), colors.surfaceHover) end
    local padding = size * 0.2
    canvas.path(iconPath(name, x + padding, y + padding, size - 2 * padding), color or colors.text)
end

local function labelWidth(text, size)
    return #text * size * 0.56
end

local function labelButton(canvas, x, y, height, text, unit, onClick, isActive, onWheel)
    local size = 21 * unit
    local width = labelWidth(text, size) + 24 * unit
    local isHovered = addZone(x, y, x + width, y + height, { onClick = onClick, onWheel = onWheel })
    if isActive or isHovered then
        canvas.path(roundedPath(x, y, x + width, y + height, height / 2), isActive and colors.star or colors.surfaceHover)
    end
    canvas.text(x + width / 2, y + height / 2, text, size, isActive and colors.ink or colors.text, 5)
    return width, isHovered
end

local isCaptureEnabled = mp.get_opt('ruruka-capture') ~= 'no'

-- <-- Ce que l'application propose autour de cet épisode : elle seule sait quels fichiers existent (un numéro d'épisode, ou « no ») -->
local function readNavigation()
    state.previousEpisode = tonumber(mp.get_opt('ruruka-previous'))
    state.nextEpisode = tonumber(mp.get_opt('ruruka-next'))
    state.promptEpisode = tonumber(mp.get_opt('ruruka-prompt'))
    state.isPromptDismissed = false
    state.isPromptActive = false
end

local function requestEpisode(direction)
    mp.commandv('script-message', 'ruruka-episode', direction)
end

-- <-- La carte « épisode suivant » n'existe que dans les dernières secondes ; le temps restant sert aussi de décompte -->
local function promptRemaining(knownRemaining)
    if not state.promptEpisode or state.isPromptDismissed then return nil end
    local remaining = knownRemaining or mp.get_property_number('time-remaining')
    if remaining and remaining <= promptSeconds then return math.max(remaining, 0) end
    return nil
end

-- <-- Capture : l'image se fige, puis l'application Ruruka ouvre son atelier (image ou clip) -->
local function requestCapture()
    mp.set_property_bool('pause', true)
    mp.commandv('script-message', 'ruruka-capture')
end

local function seekToRatio(ratio, isFinal)
    local duration = mp.get_property_number('duration')
    if not duration then return end
    mp.commandv('seek', clamp(ratio, 0, 1) * 100, isFinal and 'absolute-percent+exact' or 'absolute-percent+keyframes')
end

local function setVolumeRatio(ratio)
    local maximum = mp.get_property_number('volume-max', 130)
    mp.set_property_number('volume', math.floor(clamp(ratio, 0, 1) * maximum + 0.5))
end

local function drawProgress(canvas, x0, x1, y, unit)
    local position = mp.get_property_number('time-pos', 0)
    local duration = mp.get_property_number('duration', 0)
    local cachedTo = mp.get_property_number('demuxer-cache-time', 0)
    local height = 10 * unit
    local width = x1 - x0
    local ratio = duration > 0 and clamp(position / duration, 0, 1) or 0

    local isHovered = addZone(x0, y - 12 * unit, x1, y + height + 12 * unit, { drag = 'seek', dragX0 = x0, dragX1 = x1 })
    canvas.path(roundedPath(x0, y, x1, y + height, height / 2), colors.track)
    if duration > 0 and cachedTo > position then
        canvas.path(roundedPath(x0, y, x0 + width * clamp(cachedTo / duration, 0, 1), y + height, height / 2), colors.cached)
    end
    if ratio > 0 then canvas.path(roundedPath(x0, y, x0 + width * ratio, y + height, height / 2), colors.star) end

    for _, chapter in ipairs(state.chapters) do
        if duration > 0 and (chapter.time or 0) > 0 then
            local tick = x0 + width * chapter.time / duration
            canvas.path(roundedPath(tick - unit, y, tick + unit, y + height, 0), colors.ink)
        end
    end

    local knob = x0 + width * ratio
    local knobRadius = (isHovered or state.drag == 'seek') and 11 * unit or 8 * unit
    local middle = y + height / 2
    canvas.path(roundedPath(knob - knobRadius - 2 * unit, middle - knobRadius - 2 * unit, knob + knobRadius + 2 * unit, middle + knobRadius + 2 * unit, knobRadius), colors.ink)
    canvas.path(roundedPath(knob - knobRadius, middle - knobRadius, knob + knobRadius, middle + knobRadius, knobRadius), colors.star)

    if (isHovered or state.drag == 'seek') and duration > 0 then
        local hoverRatio = clamp((state.mouseX - x0) / width, 0, 1)
        local tipX = clamp(state.mouseX, x0 + 36 * unit, x1 - 36 * unit)
        drawSticker(canvas, tipX - 36 * unit, y - 44 * unit, tipX + 36 * unit, y - 14 * unit, 8 * unit, unit)
        canvas.text(tipX, y - 29 * unit, formatTime(hoverRatio * duration), 20 * unit, colors.text, 5, 'Courier Prime')
    end
end

local function drawVolume(canvas, x, y, width, unit)
    local isMuted = mp.get_property_bool('mute', false)
    local volume = mp.get_property_number('volume', 100)
    local maximum = mp.get_property_number('volume-max', 130)
    local buttonSize = 40 * unit
    local hasSlider = width >= volumeSliderMinWidth * unit
    state.volumeArea = { x0 = x, y0 = y, x1 = x + (hasSlider and width or buttonSize), y1 = y + buttonSize }
    iconButton(canvas, x, y, buttonSize, isMuted and 'muted' or 'volume', function() mp.commandv('cycle', 'mute') end)
    if not hasSlider then return end

    local x0 = x + buttonSize + 6 * unit
    local x1 = x + width
    local middle = y + buttonSize / 2
    local height = 8 * unit
    addZone(x0, y, x1, y + buttonSize, { drag = 'volume', dragX0 = x0, dragX1 = x1 })
    canvas.path(roundedPath(x0, middle - height / 2, x1, middle + height / 2, height / 2), colors.track)
    local ratio = isMuted and 0 or clamp(volume / maximum, 0, 1)
    if ratio > 0 then canvas.path(roundedPath(x0, middle - height / 2, x0 + (x1 - x0) * ratio, middle + height / 2, height / 2), colors.sky) end
end

local function trackRows(trackType, property, emptyLabel)
    local rows = {}
    if emptyLabel then
        rows[1] = {
            label = emptyLabel,
            isSelected = mp.get_property(property) == 'no',
            onClick = function() mp.set_property(property, 'no') end,
        }
    end
    for _, track in ipairs(state.tracks) do
        if track.type == trackType then
            local parts = {}
            if track.lang then parts[#parts + 1] = track.lang:upper() end
            if track.title then parts[#parts + 1] = track.title end
            if #parts == 0 then parts[1] = 'Piste ' .. track.id end
            rows[#rows + 1] = {
                label = table.concat(parts, ' · '),
                isSelected = track.selected,
                onClick = function() mp.set_property_number(property, track.id) end,
            }
        end
    end
    return rows
end

local function chapterRows()
    local rows = {}
    local current = mp.get_property_number('chapter', -1)
    for index, chapter in ipairs(state.chapters) do
        rows[#rows + 1] = {
            label = formatTime(chapter.time) .. '  ' .. (chapter.title or ('Chapitre ' .. index)),
            isSelected = index - 1 == current,
            onClick = function() mp.set_property_number('chapter', index - 1) end,
        }
    end
    return rows
end

local function stepperRow(label, property, step, low, high, format)
    local value = mp.get_property_number(property, 0)
    return {
        label = label,
        value = string.format(format, value),
        onDecrease = function() mp.set_property_number(property, clamp(value - step, low, high)) end,
        onIncrease = function() mp.set_property_number(property, clamp(value + step, low, high)) end,
    }
end

-- <-- Barre visible : les sous-titres montent au-dessus d'elle (sub-pos baisse), puis reviennent à la hauteur choisie -->
-- La hauteur choisie est donc sub-pos plus ce décalage ; mpv refuse une valeur sous 0, d'où le décalage borné
local function chosenSubtitleHeight()
    return mp.get_property_number('sub-pos', 100) + state.subtitleLift
end

local function placeSubtitles(chosenHeight, lift)
    lift = math.min(lift, chosenHeight)
    state.subtitleLift = lift
    mp.set_property_number('sub-pos', chosenHeight - lift)
end

local function liftSubtitles(lift)
    local chosenHeight = chosenSubtitleHeight()
    if math.min(lift, chosenHeight) == state.subtitleLift then return end
    placeSubtitles(chosenHeight, lift)
end

local function subtitleHeightRow()
    local chosenHeight = chosenSubtitleHeight()
    return {
        label = 'Hauteur sous-titres',
        value = string.format('%.0f', chosenHeight),
        onDecrease = function() placeSubtitles(clamp(chosenHeight - 2, 0, 150), state.subtitleLift) end,
        onIncrease = function() placeSubtitles(clamp(chosenHeight + 2, 0, 150), state.subtitleLift) end,
    }
end

local function settingsRows()
    return {
        stepperRow('Vitesse', 'speed', 0.25, 0.25, 3, '%.2f×'),
        stepperRow('Décalage sous-titres', 'sub-delay', 0.1, -30, 30, '%+.1f s'),
        stepperRow('Décalage audio', 'audio-delay', 0.1, -30, 30, '%+.1f s'),
        stepperRow('Taille sous-titres', 'sub-scale', 0.1, 0.3, 3, '%.1f'),
        subtitleHeightRow(),
        {
            label = 'Toujours au-dessus',
            isSelected = mp.get_property_bool('ontop', false),
            onClick = function() mp.commandv('cycle', 'ontop') end,
        },
    }
end

local menus = {
    subtitles = { title = 'Sous-titres', rows = function() return trackRows('sub', 'sid', 'Désactivés') end },
    audio = { title = 'Audio', rows = function() return trackRows('audio', 'aid', nil) end },
    chapters = { title = 'Chapitres', rows = chapterRows },
    settings = { title = 'Réglages', rows = settingsRows },
}

local function selectedTrackIndex(rows)
    for index, row in ipairs(rows) do
        if row.isSelected then return index end
    end
    return 0
end

-- <-- Molette sur « Sous-titres » ou « Audio » : passe au choix voisin de la liste, sans ouvrir le menu -->
local function stepTrack(menuName, direction)
    local rows = menus[menuName].rows()
    if #rows == 0 then return end
    local current = selectedTrackIndex(rows)
    local target = clamp(current - direction, 1, #rows)
    if target ~= current then rows[target].onClick() end
end

local function selectedTrackLabel(menuName)
    local rows = menus[menuName].rows()
    local row = rows[selectedTrackIndex(rows)]
    return row and row.label or 'Aucune piste'
end

-- <-- Au survol de « Sous-titres » ou « Audio », une étiquette dit la piste en cours : la molette la change sous les yeux -->
local function drawTrackHint(canvas, menuName, centerX, y, unit, maxX)
    local text = truncate(selectedTrackLabel(menuName), 40)
    local size = 19 * unit
    local halfWidth = (labelWidth(text, size) + 28 * unit) / 2
    local x = clamp(centerX, halfWidth + 8 * unit, maxX - halfWidth)
    drawSticker(canvas, x - halfWidth, y - 34 * unit, x + halfWidth, y - 4 * unit, 10 * unit, unit)
    canvas.text(x, y - 19 * unit, text, size, colors.text, 5)
end

local function drawStepper(canvas, row, x0, x1, y, height, unit)
    local buttonSize = height - 6 * unit
    local buttonY = y + 3 * unit
    canvas.text(x0 + 8 * unit, y + height / 2, row.label, 20 * unit, colors.text, 4)
    labelButton(canvas, x1 - 140 * unit, buttonY, buttonSize, '-', unit, row.onDecrease)
    canvas.text(x1 - 74 * unit, y + height / 2, row.value, 19 * unit, colors.soft, 5, 'Courier Prime')
    labelButton(canvas, x1 - 38 * unit, buttonY, buttonSize, '+', unit, row.onIncrease)
end

local function drawMenuRow(canvas, row, x0, x1, y, height, unit)
    if row.onDecrease then
        drawStepper(canvas, row, x0, x1, y, height, unit)
        return
    end
    local isHovered = addZone(x0, y, x1, y + height, { onClick = row.onClick })
    if row.isSelected or isHovered then
        canvas.path(roundedPath(x0, y, x1, y + height, 10 * unit), row.isSelected and colors.star or colors.surfaceHover)
    end
    local maxCharacters = math.floor((x1 - x0) / (20 * unit * 0.52))
    canvas.text(x0 + 12 * unit, y + height / 2, truncate(row.label, maxCharacters), 20 * unit, row.isSelected and colors.ink or colors.text, 4)
end

local function drawMenu(canvas, x1, bottom, unit)
    local menu = menus[state.menu]
    if not menu then return end
    local rows = menu.rows()
    local rowHeight = 42 * unit
    local width = 420 * unit
    local maxRows = math.max(3, math.floor((bottom - 100 * unit) / rowHeight))
    local shownRows = math.min(#rows, maxRows)
    local hasScroll = #rows > shownRows
    local maxScroll = #rows - shownRows
    state.menuScroll = clamp(state.menuScroll, 0, maxScroll)

    local height = (shownRows + 1) * rowHeight + 16 * unit
    local x0 = x1 - width
    local y0 = bottom - height
    addZone(x0, y0, x1, bottom, { isMenu = true })
    drawSticker(canvas, x0, y0, x1, bottom, 16 * unit, unit)
    canvas.text(x0 + 16 * unit, y0 + rowHeight / 2 + 6 * unit, menu.title, 23 * unit, colors.soft, 4)
    if hasScroll then
        canvas.text(x1 - 16 * unit, y0 + rowHeight / 2 + 6 * unit, (state.menuScroll + 1) .. '/' .. (maxScroll + 1), 18 * unit, colors.soft, 6, 'Courier Prime')
    end
    if #rows == 0 then
        canvas.text(x0 + 16 * unit, y0 + rowHeight * 1.5, 'Rien à choisir dans ce fichier.', 20 * unit, colors.text, 4)
        return
    end
    for index = 1, shownRows do
        local rowY = y0 + rowHeight * index + 8 * unit
        drawMenuRow(canvas, rows[index + state.menuScroll], x0 + 8 * unit, x1 - 8 * unit, rowY, rowHeight, unit)
    end
end

local function drawBar(canvas, width, height, unit)
    local margin = barMargin * unit
    local barWidth = math.min(1120 * unit, width - 2 * margin)
    local shownBarHeight = barHeight * unit
    local x0 = (width - barWidth) / 2
    local x1 = x0 + barWidth
    local y0 = height - shownBarHeight - margin
    local isCompact = barWidth < 760 * unit

    addZone(x0, y0, x1, y0 + shownBarHeight, { isBar = true })
    drawSticker(canvas, x0, y0, x1, y0 + shownBarHeight, 22 * unit, unit, nil, barFillAlpha)

    -- Première ligne : le temps et la frise de l'épisode
    local padding = 20 * unit
    local position = mp.get_property_number('time-pos', 0)
    local duration = mp.get_property_number('duration', 0)
    local timeY = y0 + 26 * unit
    local timeSize = 21 * unit
    local timeWidth = 96 * unit
    canvas.text(x0 + padding, timeY, formatTime(position), timeSize, colors.text, 4, 'Courier Prime')
    local rightText = state.isRemainingShown and ('-' .. formatTime(duration - position)) or formatTime(duration)
    addZone(x1 - padding - timeWidth, timeY - 14 * unit, x1 - padding, timeY + 14 * unit, {
        onClick = function() state.isRemainingShown = not state.isRemainingShown end,
    })
    canvas.text(x1 - padding, timeY, rightText, timeSize, colors.text, 6, 'Courier Prime')
    drawProgress(canvas, x0 + padding + timeWidth, x1 - padding - timeWidth, timeY - 5 * unit, unit)

    -- Deuxième ligne : lecture à gauche, réglages à droite
    local rowY = y0 + 52 * unit
    local rowHeight = 42 * unit
    local cursor = x0 + padding - 6 * unit
    if state.previousEpisode then
        iconButton(canvas, cursor, rowY, rowHeight, 'previous', function() requestEpisode('previous') end)
        cursor = cursor + rowHeight + 4 * unit
    end
    cursor = cursor + labelButton(canvas, cursor, rowY, rowHeight, '-10', unit, function()
        mp.commandv('seek', -seekStepSeconds, 'relative', 'exact')
    end) + 4 * unit
    iconButton(canvas, cursor, rowY, rowHeight, mp.get_property_bool('pause', false) and 'play' or 'pause', function()
        mp.commandv('cycle', 'pause')
    end, colors.star)
    cursor = cursor + rowHeight + 4 * unit
    cursor = cursor + labelButton(canvas, cursor, rowY, rowHeight, '+10', unit, function()
        mp.commandv('seek', seekStepSeconds, 'relative', 'exact')
    end) + 4 * unit
    if state.nextEpisode then
        iconButton(canvas, cursor, rowY, rowHeight, 'next', function() requestEpisode('next') end)
        cursor = cursor + rowHeight + 4 * unit
    end
    cursor = cursor + 8 * unit

    -- Les boutons de droite se placent d'abord : le volume ne prend que la place qu'ils laissent
    iconButton(canvas, x1 - padding - rowHeight, rowY, rowHeight, 'fullscreen', function() mp.commandv('cycle', 'fullscreen') end)
    local right = x1 - padding - rowHeight - 8 * unit
    if isCaptureEnabled then
        local captureX = x1 - padding - 2 * rowHeight - 4 * unit
        iconButton(canvas, captureX, rowY, rowHeight, 'camera', requestCapture)
        right = captureX - 8 * unit
    end
    local entries = {
        { name = 'settings', label = 'Réglages' },
        { name = 'audio', label = 'Audio', isTrackList = true },
        { name = 'subtitles', label = isCompact and 'ST' or 'Sous-titres', isTrackList = true },
    }
    local function buttonWidth(label)
        return labelWidth(label, 21 * unit) + 24 * unit
    end
    local hint
    local function placeEntry(entry)
        local entryWidth = buttonWidth(entry.label)
        right = right - entryWidth
        local onWheel = entry.isTrackList and function(direction) stepTrack(entry.name, direction) end or nil
        local _, isHovered = labelButton(canvas, right, rowY, rowHeight, entry.label, unit, function() toggleMenu(entry.name) end, state.menu == entry.name, onWheel)
        if entry.isTrackList and isHovered and not state.menu then hint = { name = entry.name, centerX = right + entryWidth / 2 } end
        right = right - 6 * unit
    end
    for _, entry in ipairs(entries) do placeEntry(entry) end
    -- Dans une petite fenêtre, « Chapitres » s'efface avant la glissière du volume : la frise montre déjà les chapitres
    local chapters = { name = 'chapters', label = 'Chapitres' }
    local roomWithChapters = right - cursor - buttonWidth(chapters.label) - 6 * unit
    if #state.chapters > 0 and roomWithChapters >= volumeSliderMinWidth * unit then placeEntry(chapters) end

    local volumeRoom = math.min(volumeWidth * unit, right - cursor)
    state.volumeArea = nil
    if volumeRoom >= volumeButtonWidth * unit then drawVolume(canvas, cursor, rowY, volumeRoom, unit) end

    if hint then drawTrackHint(canvas, hint.name, hint.centerX, rowY, unit, x1) end
    drawMenu(canvas, x1, y0 - 16 * unit, unit)
end

local function drawNextPrompt(canvas, width, height, unit, remaining)
    local margin = barMargin * unit
    local cardWidth = 430 * unit
    local cardHeight = 92 * unit
    local x1 = width - margin
    local x0 = x1 - cardWidth
    local y1 = height - margin - barHeight * unit - 28 * unit
    local y0 = y1 - cardHeight

    addZone(x0, y0, x1, y1, { isPrompt = true })
    drawSticker(canvas, x0, y0, x1, y1, 18 * unit, unit)
    canvas.text(x0 + 22 * unit, y0 + 31 * unit, 'Épisode suivant', 24 * unit, colors.text, 4)
    local countdown = remaining > 0.5 and string.format('Épisode %d · dans %d s', state.promptEpisode, math.ceil(remaining)) or string.format('Épisode %d', state.promptEpisode)
    canvas.text(x0 + 22 * unit, y0 + 62 * unit, countdown, 19 * unit, colors.soft, 4, 'Courier Prime')

    local buttonHeight = 42 * unit
    local buttonY = y0 + (cardHeight - buttonHeight) / 2
    local closeSize = 40 * unit
    local watchWidth = labelWidth('Regarder', 21 * unit) + 24 * unit
    labelButton(canvas, x1 - closeSize - 14 * unit - watchWidth, buttonY, buttonHeight, 'Regarder', unit, function() requestEpisode('next') end, true)
    iconButton(canvas, x1 - closeSize - 6 * unit, y0 + (cardHeight - closeSize) / 2, closeSize, 'close', function() state.isPromptDismissed = true end)
end

local function drawWindowControls(canvas, width, unit)
    local size = 42 * unit
    local gap = 6 * unit
    local x = width - size - 14 * unit
    local y = 14 * unit
    iconButton(canvas, x, y, size, 'close', function() mp.commandv('quit') end)
    x = x - size - gap
    iconButton(canvas, x, y, size, 'maximize', function() mp.commandv('cycle', 'window-maximized') end)
    x = x - size - gap
    iconButton(canvas, x, y, size, 'minimize', function() mp.set_property_bool('window-minimized', true) end)
    return x - gap
end

local function drawHeader(canvas, width, unit)
    local isFullscreen = mp.get_property_bool('fullscreen', false)
    local rightLimit = isFullscreen and width or drawWindowControls(canvas, width, unit)
    local title = mp.get_property('media-title', '')
    local size = 24 * unit
    local maxCharacters = math.floor(math.max(100 * unit, rightLimit - 60 * unit) / (size * 0.56))
    title = truncate(title, maxCharacters)
    local titleWidth = labelWidth(title, size) + 32 * unit
    addZone(18 * unit, 16 * unit, 18 * unit + titleWidth, 58 * unit, { isHeader = true })
    drawSticker(canvas, 18 * unit, 16 * unit, 18 * unit + titleWidth, 58 * unit, 14 * unit, unit)
    canvas.text(34 * unit, 37 * unit, title, size, colors.text, 4)
end

local function drawBuffering(canvas, width, height, unit)
    if not mp.get_property_bool('paused-for-cache', false) then return end
    local label = 'Ça charge…'
    local halfWidth = 90 * unit
    drawSticker(canvas, width / 2 - halfWidth, height / 2 - 26 * unit, width / 2 + halfWidth, height / 2 + 26 * unit, 14 * unit, unit)
    canvas.text(width / 2, height / 2, label, 24 * unit, colors.text, 5)
end

local function hitZone()
    for index = #state.zones, 1, -1 do
        local zone = state.zones[index]
        if state.mouseX >= zone.x0 and state.mouseX <= zone.x1 and state.mouseY >= zone.y0 and state.mouseY <= zone.y1 then
            return zone
        end
    end
    return nil
end

local function isPointerOverInterface()
    return hitZone() ~= nil
end

local function isAlwaysVisible()
    return mp.get_property_bool('pause', false) or state.menu ~= nil or state.drag ~= nil or isPointerOverInterface()
end

local function setInputActive(isActive)
    if isActive == state.isInputActive then return end
    state.isInputActive = isActive
    if isActive then
        mp.enable_key_bindings('ruruka-input')
    else
        mp.disable_key_bindings('ruruka-input')
    end
end

local function render()
    state.zones = {}
    local remaining = promptRemaining()
    if not state.isVisible and not remaining then
        overlay.data = ''
        overlay:update()
        setInputActive(false)
        liftSubtitles(0)
        return
    end
    local width, height = mp.get_osd_size()
    if not width or width == 0 then return end
    overlay.res_x = width
    overlay.res_y = height
    local unit = clamp(height / 1080, 0.65, 1.8)
    -- sub-pos se compte en pour cent de la hauteur de l'image
    local barTop = (barHeight + barMargin + subtitleGapAboveBar) * unit
    liftSubtitles(state.isVisible and math.ceil(barTop / height * 100) or 0)
    local canvas = newCanvas()
    if state.isVisible then
        drawHeader(canvas, width, unit)
        drawBar(canvas, width, height, unit)
    end
    if remaining then drawNextPrompt(canvas, width, height, unit, remaining) end
    drawBuffering(canvas, width, height, unit)
    overlay.data = canvas.result()
    overlay:update()
    setInputActive(isPointerOverInterface() or state.menu ~= nil or state.drag ~= nil)
end

local function renderIfVisible()
    if state.isVisible then render() end
end

local function hide()
    if isAlwaysVisible() then return end
    state.isVisible = false
    if not promptRemaining() then refreshTimer:stop() end
    render()
end

local function show()
    if not state.isVisible then
        state.isVisible = true
        refreshTimer:resume()
    end
    hideTimer:kill()
    hideTimer:resume()
    render()
end

local function applyDrag()
    local zone = state.dragZone
    if not zone then return end
    local ratio = (state.mouseX - zone.dragX0) / (zone.dragX1 - zone.dragX0)
    if state.drag == 'seek' then
        seekToRatio(ratio, false)
    else
        setVolumeRatio(ratio)
    end
end

local function onPress()
    local zone = hitZone()
    if not zone then
        closeMenu()
        render()
        return
    end
    if zone.drag then
        state.drag = zone.drag
        state.dragZone = zone
        applyDrag()
    end
    render()
end

local function onRelease()
    if state.drag == 'seek' and state.dragZone then
        seekToRatio((state.mouseX - state.dragZone.dragX0) / (state.dragZone.dragX1 - state.dragZone.dragX0), true)
    end
    if state.drag then
        state.drag = nil
        state.dragZone = nil
        render()
        return
    end
    local zone = hitZone()
    if zone and zone.onClick then zone.onClick() end
    render()
end

local function isPointerOverVolume()
    local area = state.isVisible and state.volumeArea
    return area and state.mouseX >= area.x0 and state.mouseX <= area.x1 and state.mouseY >= area.y0 and state.mouseY <= area.y1
end

-- <-- Molette : sur le volume elle règle le son (et le rétablit s'il était coupé), même un menu ouvert ; sur une liste de pistes elle en change ; ailleurs elle fait défiler le menu -->
local function onWheel(direction)
    if isPointerOverVolume() then
        mp.set_property_bool('mute', false)
        mp.commandv('add', 'volume', direction * volumeWheelStep)
        show()
        return
    end
    local zone = hitZone()
    if zone and zone.onWheel then
        zone.onWheel(direction)
        render()
        return
    end
    if state.menu then
        state.menuScroll = state.menuScroll - direction
    else
        mp.commandv('add', 'volume', direction * volumeWheelStep)
    end
    render()
end

if isCaptureEnabled then
    mp.add_key_binding('c', 'ruruka-capture-key', requestCapture)
end

mp.set_key_bindings({
    { 'mbtn_left', onRelease, onPress },
    { 'mbtn_left_dbl', function() end },
    { 'wheel_up', function() onWheel(1) end },
    { 'wheel_down', function() onWheel(-1) end },
}, 'ruruka-input', 'force')

hideTimer = mp.add_timeout(hideDelaySeconds, hide)
hideTimer:kill()
refreshTimer = mp.add_periodic_timer(refreshSeconds, function()
    if isAlwaysVisible() then
        hideTimer:kill()
        hideTimer:resume()
    end
    render()
    if not state.isVisible and not promptRemaining() then refreshTimer:stop() end
end)
refreshTimer:stop()

mp.observe_property('mouse-pos', 'native', function(_, position)
    if not position then return end
    local hasMoved = position.x ~= state.mouseX or position.y ~= state.mouseY
    state.mouseX, state.mouseY = position.x, position.y
    if not position.hover then
        state.mouseX, state.mouseY = -1, -1
        if state.drag == nil then
            hideTimer:kill()
            hideTimer.timeout = 0.3
            hideTimer:resume()
            hideTimer.timeout = hideDelaySeconds
        end
        return
    end
    if state.drag then
        applyDrag()
        render()
        return
    end
    if hasMoved then show() end
end)

mp.observe_property('track-list', 'native', function(_, tracks)
    state.tracks = tracks or {}
    renderIfVisible()
end)

mp.observe_property('chapter-list', 'native', function(_, chapters)
    state.chapters = chapters or {}
    renderIfVisible()
end)

for _, property in ipairs({ 'pause', 'fullscreen', 'mute', 'volume', 'speed', 'sub-delay', 'audio-delay', 'sub-scale', 'sub-pos', 'sid', 'aid', 'paused-for-cache', 'ontop' }) do
    mp.observe_property(property, 'native', function(name)
        if name == 'paused-for-cache' and mp.get_property_bool('paused-for-cache', false) then
            show()
            return
        end
        renderIfVisible()
    end)
end

mp.observe_property('osd-dimensions', 'native', renderIfVisible)

mp.observe_property('pause', 'bool', function(_, isPaused)
    if isPaused then show() end
end)

-- <-- La carte se lève une seule fois, quand le temps restant passe sous le seuil : la minuterie de rafraîchissement prend ensuite le relais -->
-- La valeur reçue suffit : la redemander à mpv à chaque image interromprait sa boucle de lecture
mp.observe_property('time-remaining', 'number', function(_, value)
    local isDue = value ~= nil and promptRemaining(value) ~= nil
    if isDue and not state.isPromptActive then
        state.isPromptActive = true
        refreshTimer:resume()
        render()
    elseif not isDue then
        state.isPromptActive = false
    end
end)

readNavigation()
mp.register_event('file-loaded', readNavigation)
mp.register_event('file-loaded', show)
