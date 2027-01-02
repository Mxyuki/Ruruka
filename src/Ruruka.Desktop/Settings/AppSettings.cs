using Ruruka.Desktop.Capture;

namespace Ruruka.Desktop.Settings;

/// <summary>Everything persisted in settings.json.</summary>
public sealed record AppSettings
{
    public string? AniListClientId { get; init; }

    /// <summary>DPAPI-encrypted, base64-encoded AniList access token.</summary>
    public string? ProtectedToken { get; init; }

    public string? PlayerPath { get; init; }

    /// <summary>"ruruka" or "mpv"; null until the user chooses, see <see cref="Player.PlayerChoice"/>.</summary>
    public string? PlayerKind { get; init; }

    public string? LibraryRoot { get; init; }

    /// <summary>Volume (in %) of the Ruruka player for an anime whose volume was never changed.</summary>
    public int PlayerVolumePercent { get; init; } = 100;

    public bool IsSetupComplete { get; init; }

    public bool HasSkipWarning { get; init; } = true;

    /// <summary>UI zoom chosen by the user; 0 picks one from the window size.</summary>
    public double InterfaceScale { get; init; }

    /// <summary>The close button hides the window to the notification area so playback tracking keeps running.</summary>
    public bool IsCloseToTray { get; init; } = true;

    /// <summary>Windows starts Ruruka at sign-in, hidden in the notification area.</summary>
    public bool IsLaunchedAtStartup { get; init; }

    /// <summary>mpv stays open on the last frame of an episode, so the next one plays in the same window.</summary>
    public bool IsPlayerKeptOpen { get; init; } = true;

    /// <summary>The Ruruka player shows its capture button (and answers to the C key).</summary>
    public bool IsCaptureEnabled { get; init; } = true;

    /// <summary>The capture workshop offers to cut a clip from the episode file.</summary>
    public bool IsClipEnabled { get; init; } = true;

    /// <summary>"mpv" cuts clips with the player's own encoder; "ffmpeg" runs the chosen <see cref="ClipPreset"/> (needs the downloaded ffmpeg).</summary>
    public string ClipEngine { get; init; } = "mpv";

    /// <summary>The preset ffmpeg clips are cut with; a deleted one falls back to « Qualité max ».</summary>
    public string ClipPresetId { get; init; } = ClipPresetCatalog.MaxId;

    /// <summary>The user's own ffmpeg presets; the built-in ones are not stored.</summary>
    public IReadOnlyList<ClipPreset> ClipPresets { get; init; } = [];

    /// <summary>The player's bar shows « précédent » and « suivant » arrows when those episodes are in the library.</summary>
    public bool AreEpisodeArrowsShown { get; init; } = true;

    /// <summary>In the last seconds of an episode, the player offers the next one in a card (not during a chain of episodes).</summary>
    public bool IsNextEpisodePromptShown { get; init; } = true;

    /// <summary>Where a new player window opens: "app" (the monitor of Ruruka), "fixed" (<see cref="PlayerScreenName"/>) or "last" (where it was closed).</summary>
    public string PlayerScreenMode { get; init; } = "app";

    /// <summary>The Windows device name of the monitor used by the "fixed" mode.</summary>
    public string PlayerScreenName { get; init; } = "";

    /// <summary>Where the player window was last seen; kept for the "last" mode and never sent to the UI.</summary>
    public Player.PlayerWindowPlacement? PlayerWindow { get; init; }

    /// <summary>Discord shows the Ruruka player's episode and the hosted session, and passes on session invitations.</summary>
    public bool IsDiscordPresenceShown { get; init; } = true;

    /// <summary>While the Ruruka window is used, Discord shows the page looked at or the song playing (off by default).</summary>
    public bool IsBrowsingShownOnDiscord { get; init; }

    /// <summary>The user's own mpv, launched by Ruruka, reports its episode to Discord like the Ruruka player.</summary>
    public bool IsOwnMpvShownOnDiscord { get; init; } = true;

    /// <summary>Videos in profiles start by themselves once on screen.</summary>
    public bool IsProfileVideoAutoplayed { get; init; } = true;

    /// <summary>The first video of a profile starts with sound.</summary>
    public bool IsProfileVideoSoundOn { get; init; }

    /// <summary>Volume (in %) of a profile video when it gets the sound.</summary>
    public int ProfileVideoVolumePercent { get; init; } = 30;

    /// <summary>Volume (in %) an anime song starts at in the media page's players.</summary>
    public int SongVolumePercent { get; init; } = 75;

    /// <summary>The order of the day, month and year boxes of date fields ("day", "month", "year").</summary>
    public IReadOnlyList<string> DateFieldOrder { get; init; } = ["day", "month", "year"];

    /// <summary>How far into an episode (in %) playback must reach before it counts as watched.</summary>
    public int EpisodeCompletionPercent { get; init; } = 85;

    /// <summary>The share of an episode (in %) that must really be played, so skipped parts stay allowed up to the rest.</summary>
    public int MinimumWatchedPercent { get; init; } = 50;

    /// <summary>How long (in minutes) both lists of a comparison stay in memory; 0 reloads them on every visit.</summary>
    public int CompareCacheMinutes { get; init; } = 10;

    /// <summary>Covers in the calendar's day cells: "all", "single" (only when one anime airs that day) or "none".</summary>
    public string CalendarCovers { get; init; } = "all";

    /// <summary>The profile "about" with live tags, kept on this PC only; empty when the about is plain text.</summary>
    public string AboutTemplate { get; init; } = "";

    /// <summary>Media page sections in the user's order; empty keeps the default order.</summary>
    public IReadOnlyList<string> MediaSectionOrder { get; init; } = [];

    /// <summary>AniList list statuses whose anime appear in the home page's « Prêts à regarder » when their next episode is downloaded.</summary>
    public IReadOnlyList<string> ReadyStatuses { get; init; } = ["CURRENT", "REPEATING", "PLANNING", "PAUSED"];

    /// <summary>Translation language for chapter lists (ISO code such as "fr" or "pt-br").</summary>
    public string MangaLanguage { get; init; } = "fr";

    /// <summary>"light", "dark" or "system" (follows the Windows app mode); see <c>AppTheme</c>.</summary>
    public string Theme { get; init; } = "light";

    /// <summary>With the "schedule" theme, the light notebook starts at this minute of the day (9:00).</summary>
    public int ThemeLightFromMinute { get; init; } = 9 * 60;

    /// <summary>With the "schedule" theme, the night notebook starts at this minute of the day (18:00).</summary>
    public int ThemeDarkFromMinute { get; init; } = 18 * 60;

    /// <summary>Base URL of the torrent search site behind the search buttons ("monsite.org"); empty hides them.</summary>
    public string SearchSiteUrl { get; init; } = "";

    /// <summary>What the search button of an anime looks for, one search per line in the order to try them; empty keeps the UI's default.</summary>
    public string AnimeSearchTemplate { get; init; } = "";

    /// <summary>Same as <see cref="AnimeSearchTemplate"/> for a single episode.</summary>
    public string EpisodeSearchTemplate { get; init; } = "";

    /// <summary>Manga site whose API lists and serves chapters; empty hides chapter reading.</summary>
    public string MangaSiteUrl { get; init; } = "";

    /// <summary>Server that hosts the anime song files listed by AnisongDB; empty hides the players.</summary>
    public string SongFileHostUrl { get; init; } = "";

    /// <summary>How many recently shown tabs stay loaded, besides the leftmost one and the shown one.</summary>
    public int LoadedTabCount { get; init; } = 5;

    /// <summary>The AniList custom list whose anime count as group watches; empty when none is chosen.</summary>
    public string GroupWatchListName { get; init; } = "";

    /// <summary>A finished episode in a session remembers who watched it, for the group watch page to offer.</summary>
    public bool AreSessionPartnersRemembered { get; init; } = true;

    /// <summary>Saving an anime or manga files it in the custom lists of <see cref="ListRules"/> (off by default).</summary>
    public bool AreListRulesApplied { get; init; }

    /// <summary>The AniList account <see cref="AreListRulesApplied"/> was turned on for; the rules file nothing on another one.</summary>
    public int? ListRulesViewerId { get; init; }

    /// <summary>AniList's status lists for a filed entry: "keep" (left alone), "hide" (custom lists replace them) or "show".</summary>
    public string StatusListDisplay { get; init; } = "keep";

    /// <summary>What each ruled custom list holds; lists without a rule are never touched.</summary>
    public IReadOnlyList<ListRule> ListRules { get; init; } = [];

    public PublicSettings ToPublic() => new(
        AniListClientId,
        ProtectedToken is not null,
        PlayerPath,
        Player.PlayerChoice.Resolve(PlayerKind, PlayerPath),
        LibraryRoot,
        IsSetupComplete,
        HasSkipWarning,
        InterfaceScale,
        IsCloseToTray,
        IsLaunchedAtStartup,
        IsPlayerKeptOpen,
        IsCaptureEnabled,
        IsClipEnabled,
        IsDiscordPresenceShown,
        IsBrowsingShownOnDiscord,
        IsOwnMpvShownOnDiscord,
        IsProfileVideoAutoplayed,
        IsProfileVideoSoundOn,
        ProfileVideoVolumePercent,
        SongVolumePercent,
        DateFieldOrder,
        EpisodeCompletionPercent,
        MinimumWatchedPercent,
        CompareCacheMinutes,
        CalendarCovers,
        AboutTemplate,
        MediaSectionOrder,
        ReadyStatuses,
        MangaLanguage,
        Theme,
        ThemeLightFromMinute,
        ThemeDarkFromMinute,
        SearchSiteUrl,
        MangaSiteUrl,
        SongFileHostUrl,
        ClipEngine,
        ClipPresetId,
        ClipPresetCatalog.All(ClipPresets),
        AreEpisodeArrowsShown,
        IsNextEpisodePromptShown,
        PlayerScreenMode,
        PlayerScreenName,
        PlayerVolumePercent,
        LoadedTabCount,
        GroupWatchListName,
        AreSessionPartnersRemembered,
        AnimeSearchTemplate,
        EpisodeSearchTemplate,
        AreListRulesApplied,
        ListRulesViewerId,
        StatusListDisplay,
        ListRules);
}

/// <summary>The settings the UI may see: the token is reduced to whether one exists.</summary>
public sealed record PublicSettings(
    string? AniListClientId,
    bool IsLoggedIn,
    string? PlayerPath,
    string PlayerKind,
    string? LibraryRoot,
    bool IsSetupComplete,
    bool HasSkipWarning,
    double InterfaceScale,
    bool IsCloseToTray,
    bool IsLaunchedAtStartup,
    bool IsPlayerKeptOpen,
    bool IsCaptureEnabled,
    bool IsClipEnabled,
    bool IsDiscordPresenceShown,
    bool IsBrowsingShownOnDiscord,
    bool IsOwnMpvShownOnDiscord,
    bool IsProfileVideoAutoplayed,
    bool IsProfileVideoSoundOn,
    int ProfileVideoVolumePercent,
    int SongVolumePercent,
    IReadOnlyList<string> DateFieldOrder,
    int EpisodeCompletionPercent,
    int MinimumWatchedPercent,
    int CompareCacheMinutes,
    string CalendarCovers,
    string AboutTemplate,
    IReadOnlyList<string> MediaSectionOrder,
    IReadOnlyList<string> ReadyStatuses,
    string MangaLanguage,
    string Theme,
    int ThemeLightFromMinute,
    int ThemeDarkFromMinute,
    string SearchSiteUrl,
    string MangaSiteUrl,
    string SongFileHostUrl,
    string ClipEngine,
    string ClipPresetId,
    IReadOnlyList<ClipPreset> ClipPresets,
    bool AreEpisodeArrowsShown,
    bool IsNextEpisodePromptShown,
    string PlayerScreenMode,
    string PlayerScreenName,
    int PlayerVolumePercent,
    int LoadedTabCount,
    string GroupWatchListName,
    bool AreSessionPartnersRemembered,
    string AnimeSearchTemplate,
    string EpisodeSearchTemplate,
    bool AreListRulesApplied,
    int? ListRulesViewerId,
    string StatusListDisplay,
    IReadOnlyList<ListRule> ListRules);

/// <summary>A partial update from the UI; null fields are left unchanged.</summary>
public sealed record SettingsPatch
{
    public string? AniListClientId { get; init; }
    public string? PlayerPath { get; init; }
    public string? PlayerKind { get; init; }
    public string? LibraryRoot { get; init; }
    public bool? IsSetupComplete { get; init; }
    public bool? HasSkipWarning { get; init; }
    public double? InterfaceScale { get; init; }
    public bool? IsCloseToTray { get; init; }
    public bool? IsLaunchedAtStartup { get; init; }
    public bool? IsPlayerKeptOpen { get; init; }
    public bool? IsCaptureEnabled { get; init; }
    public bool? IsClipEnabled { get; init; }
    public bool? IsDiscordPresenceShown { get; init; }
    public bool? IsBrowsingShownOnDiscord { get; init; }
    public bool? IsOwnMpvShownOnDiscord { get; init; }
    public bool? IsProfileVideoAutoplayed { get; init; }
    public bool? IsProfileVideoSoundOn { get; init; }
    public int? ProfileVideoVolumePercent { get; init; }
    public int? SongVolumePercent { get; init; }

    /// <summary>"day", "month" and "year", each once, in the order the boxes appear.</summary>
    public IReadOnlyList<string>? DateFieldOrder { get; init; }
    public int? EpisodeCompletionPercent { get; init; }
    public int? MinimumWatchedPercent { get; init; }
    public int? CompareCacheMinutes { get; init; }
    public string? CalendarCovers { get; init; }

    /// <summary>An empty string clears the template.</summary>
    public string? AboutTemplate { get; init; }

    /// <summary>An empty list restores the default order.</summary>
    public IReadOnlyList<string>? MediaSectionOrder { get; init; }

    /// <summary>An empty list leaves « Prêts à regarder » empty.</summary>
    public IReadOnlyList<string>? ReadyStatuses { get; init; }

    public string? MangaLanguage { get; init; }
    public string? Theme { get; init; }
    public int? ThemeLightFromMinute { get; init; }
    public int? ThemeDarkFromMinute { get; init; }

    /// <summary>An empty string hides the search buttons.</summary>
    public string? SearchSiteUrl { get; init; }

    /// <summary>An empty string restores the default searches.</summary>
    public string? AnimeSearchTemplate { get; init; }

    /// <summary>An empty string restores the default searches.</summary>
    public string? EpisodeSearchTemplate { get; init; }

    /// <summary>An empty string hides chapter reading.</summary>
    public string? MangaSiteUrl { get; init; }

    /// <summary>An empty string hides the song players.</summary>
    public string? SongFileHostUrl { get; init; }

    public string? ClipEngine { get; init; }
    public string? ClipPresetId { get; init; }

    /// <summary>The user's presets, replacing the previous ones; built-in presets are ignored.</summary>
    public IReadOnlyList<ClipPreset>? ClipPresets { get; init; }

    public bool? AreEpisodeArrowsShown { get; init; }
    public bool? IsNextEpisodePromptShown { get; init; }
    public string? PlayerScreenMode { get; init; }
    public string? PlayerScreenName { get; init; }
    public int? PlayerVolumePercent { get; init; }
    public int? LoadedTabCount { get; init; }

    /// <summary>An empty string forgets the group watch list.</summary>
    public string? GroupWatchListName { get; init; }

    public bool? AreSessionPartnersRemembered { get; init; }

    public bool? AreListRulesApplied { get; init; }
    public int? ListRulesViewerId { get; init; }
    public string? StatusListDisplay { get; init; }

    /// <summary>Every rule, replacing the previous ones.</summary>
    public IReadOnlyList<ListRule>? ListRules { get; init; }
}
