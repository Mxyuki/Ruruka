using System.Text.RegularExpressions;
using Ruruka.Desktop.Capture;
using Ruruka.Desktop.Search;
using Ruruka.Desktop.Settings;
using Ruruka.Desktop.Windowing;

namespace Ruruka.Desktop.Bridge.Modules;

/// <param name="onChanged">Lets the window react to settings it owns, such as the interface scale and the theme.</param>
internal sealed partial class SettingsModule(SettingsStore settings, Action onChanged) : IBridgeModule
{
    private const int MaxSectionCount = 20;
    private const int MaxSiteLength = 200;
    private const int MaxSearchTemplateLength = 1000;

    // mpv rarely reports the very last frame, so 100 % would never be reached.
    private const int MaxWatchPercent = 95;
    private const int MaxCompareCacheMinutes = 120;
    private const int MaxClipPresets = 30;
    private const int MaxScreenNameLength = 64;
    private const int MaxLoadedTabCount = 20;
    private static readonly string[] DateParts = ["day", "month", "year"];

    // AniList caps custom list names at 50 characters.
    private const int MaxCustomListNameLength = 50;

    public void Register(BridgeRouter router)
    {
        router.Register("settings.get", () => Task.FromResult(settings.Current.ToPublic()));
        router.Register<SettingsPatch, PublicSettings>("settings.update", patch =>
        {
            Validate(patch);
            var current = settings.Current;
            if ((patch.ThemeLightFromMinute ?? current.ThemeLightFromMinute) == (patch.ThemeDarkFromMinute ?? current.ThemeDarkFromMinute))
            {
                throw new BridgeException("Le carnet de jour et celui de nuit doivent commencer à des heures différentes.");
            }
            if (patch.IsLaunchedAtStartup is { } isLaunchedAtStartup) ApplyStartup(isLaunchedAtStartup);
            var updated = settings.Apply(patch).ToPublic();
            onChanged();
            return Task.FromResult(updated);
        });
    }

    // <-- La clé Run est écrite avant le réglage, pour ne jamais enregistrer un choix que Windows a refusé -->
    private static void ApplyStartup(bool isLaunchedAtStartup)
    {
        try
        {
            StartupRegistration.Apply(isLaunchedAtStartup);
        }
        catch (Exception error) when (error is UnauthorizedAccessException or System.Security.SecurityException or IOException)
        {
            throw new BridgeException("Windows refuse de modifier les programmes au démarrage.");
        }
    }

    private static void Validate(SettingsPatch patch)
    {
        if (patch.EpisodeCompletionPercent is < 50 or > MaxWatchPercent)
        {
            throw new BridgeException($"Un épisode compte comme vu entre 50 % et {MaxWatchPercent} %.");
        }
        if (patch.MinimumWatchedPercent is < 10 or > MaxWatchPercent)
        {
            throw new BridgeException($"Le temps vu minimum doit être entre 10 % et {MaxWatchPercent} %.");
        }
        if (patch.CompareCacheMinutes is < 0 or > MaxCompareCacheMinutes)
        {
            throw new BridgeException($"La mémoire des comparaisons va de 0 à {MaxCompareCacheMinutes} minutes.");
        }
        if (patch.LoadedTabCount is < 1 or > MaxLoadedTabCount)
        {
            throw new BridgeException($"Ruruka garde de 1 à {MaxLoadedTabCount} onglets en mémoire.");
        }
        if (patch.GroupWatchListName is { Length: > MaxCustomListNameLength })
        {
            throw new BridgeException("Ce nom de liste est trop long.");
        }
        if (patch.ProfileVideoVolumePercent is < 0 or > 100)
        {
            throw new BridgeException("Le volume des vidéos va de 0 à 100 %.");
        }
        if (patch.SongVolumePercent is < 0 or > 100)
        {
            throw new BridgeException("Le volume des chansons va de 0 à 100 %.");
        }
        if (patch.DateFieldOrder is { } dateOrder && (dateOrder.Count != DateParts.Length || DateParts.Any(part => !dateOrder.Contains(part))))
        {
            throw new BridgeException("Ordre des dates invalide : jour, mois et année doivent y être une fois chacun.");
        }
        if (patch.PlayerVolumePercent is < 0 or > Player.PlaybackOptions.MaxVolumePercent)
        {
            throw new BridgeException($"Le volume du lecteur va de 0 à {Player.PlaybackOptions.MaxVolumePercent} %.");
        }
        if (patch.CalendarCovers is not (null or "all" or "single" or "none"))
        {
            throw new BridgeException("Choix d'images du calendrier inconnu.");
        }
        if (patch.MediaSectionOrder is { } order && (order.Count > MaxSectionCount || order.Any(id => !SectionId().IsMatch(id))))
        {
            throw new BridgeException("Ordre des sections invalide.");
        }
        if (patch.ReadyStatuses is { } statuses && statuses.Except(ListRuleCheck.ListStatuses).Any())
        {
            throw new BridgeException("Statut de liste inconnu.");
        }
        if (patch.MangaLanguage is { } language && !LanguageCode().IsMatch(language))
        {
            throw new BridgeException("Langue de lecture invalide.");
        }
        if (patch.PlayerKind is { } playerKind && !Player.PlayerChoice.IsValid(playerKind))
        {
            throw new BridgeException("Lecteur inconnu.");
        }
        if (patch.Theme is { } theme && !AppTheme.IsKnown(theme))
        {
            throw new BridgeException("Thème inconnu.");
        }
        if (patch.ThemeLightFromMinute is < 0 or >= AppTheme.MinutesPerDay || patch.ThemeDarkFromMinute is < 0 or >= AppTheme.MinutesPerDay)
        {
            throw new BridgeException("Heure du thème invalide.");
        }
        if (patch.ClipEngine is not (null or "mpv" or "ffmpeg"))
        {
            throw new BridgeException("Moteur de clips inconnu.");
        }
        if (patch.ClipEngine == "ffmpeg" && !FfmpegService.IsInstalled)
        {
            throw new BridgeException("ffmpeg n'est pas encore téléchargé : télécharge-le d'abord.");
        }
        if (patch.PlayerScreenMode is { } screenMode && !Player.PlayerWindowOptions.IsKnownMode(screenMode))
        {
            throw new BridgeException("Choix d'écran du lecteur inconnu.");
        }
        if (patch.PlayerScreenName is { Length: > MaxScreenNameLength })
        {
            throw new BridgeException("Nom d'écran invalide.");
        }
        if (patch.StatusListDisplay is { } display && !ListRuleCheck.IsKnownDisplay(display))
        {
            throw new BridgeException("Choix d'affichage des listes AniList inconnu.");
        }
        if (patch.ListRules is { } rules && ListRuleCheck.Problem(rules) is { } ruleProblem)
        {
            throw new BridgeException(ruleProblem);
        }
        ValidateClipPresets(patch.ClipPresets);
        if (!IsSiteText(patch.SearchSiteUrl) || !IsSiteText(patch.MangaSiteUrl) || !IsSiteText(patch.SongFileHostUrl))
        {
            throw new BridgeException("Adresse de site invalide.");
        }
        ValidateSearchTemplate(patch.AnimeSearchTemplate);
        ValidateSearchTemplate(patch.EpisodeSearchTemplate);
    }

    private static void ValidateSearchTemplate(string? template)
    {
        if (template is null) return;
        if (template.Length > MaxSearchTemplateLength) throw new BridgeException($"Tes recherches tiennent en {MaxSearchTemplateLength} caractères au plus.");
        var searchCount = template.Split('\n').Count(line => !string.IsNullOrWhiteSpace(line));
        if (searchCount > SearchSiteClient.MaxSearches) throw new BridgeException($"Garde {SearchSiteClient.MaxSearches} recherches au plus, une par ligne.");
    }

    private static void ValidateClipPresets(IReadOnlyList<ClipPreset>? presets)
    {
        if (presets is null) return;
        if (presets.Count > MaxClipPresets) throw new BridgeException($"Tu peux garder {MaxClipPresets} réglages de clip au plus.");
        if (presets.Select(preset => preset.Id).Distinct().Count() != presets.Count) throw new BridgeException("Deux réglages de clip ont le même identifiant.");
        foreach (var preset in presets)
        {
            if (ClipPresetCatalog.Problem(preset) is { } problem) throw new BridgeException(problem);
        }
    }

    // A wrong but well-formed address is accepted: the features behind it simply won't find anything.
    private static bool IsSiteText(string? site) => site is null || (site.Length <= MaxSiteLength && !site.Any(char.IsWhiteSpace));

    [GeneratedRegex("^[a-z]{1,24}$")]
    private static partial Regex SectionId();

    [GeneratedRegex("^[a-z]{2,3}(-[a-z]{2,4})?$")]
    private static partial Regex LanguageCode();
}
