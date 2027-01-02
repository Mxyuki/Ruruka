namespace Ruruka.Desktop.Settings;

/// <summary>What a list entry needs to belong to an AniList custom list; an empty condition accepts everything.</summary>
public sealed record ListRule
{
    /// <summary>"ANIME" or "MANGA": AniList keeps separate custom lists for each.</summary>
    public string Type { get; init; } = "";

    public string ListName { get; init; } = "";

    /// <summary>AniList list statuses, such as "CURRENT".</summary>
    public IReadOnlyList<string> Statuses { get; init; } = [];

    /// <summary>Where the release stands, such as "RELEASING".</summary>
    public IReadOnlyList<string> MediaStatuses { get; init; } = [];

    public IReadOnlyList<string> Formats { get; init; } = [];

    public IReadOnlyList<string> Genres { get; init; } = [];
}

internal static class ListRuleCheck
{
    private const int MaxRules = 100;
    private const int MaxGenres = 30;

    // AniList caps names at 50 characters, and a decorated letter counts for two here.
    private const int MaxNameLength = 100;
    private const int MaxGenreLength = 40;

    internal static readonly string[] ListStatuses = ["CURRENT", "REPEATING", "PLANNING", "COMPLETED", "PAUSED", "DROPPED"];
    private static readonly string[] Types = ["ANIME", "MANGA"];
    private static readonly string[] MediaStatuses = ["RELEASING", "FINISHED", "NOT_YET_RELEASED", "HIATUS", "CANCELLED"];
    private static readonly string[] Formats = ["TV", "TV_SHORT", "MOVIE", "SPECIAL", "OVA", "ONA", "MUSIC", "MANGA", "NOVEL", "ONE_SHOT"];

    /// <summary>"keep" leaves AniList's status lists alone, "hide" lets the custom lists replace them, "show" keeps both.</summary>
    internal static bool IsKnownDisplay(string display) => display is "keep" or "hide" or "show";

    /// <summary>What is wrong with the rules, in words the user can act on; null when they are fine.</summary>
    internal static string? Problem(IReadOnlyList<ListRule> rules)
    {
        if (rules.Count > MaxRules) return $"Tu peux garder {MaxRules} règles de listes au plus.";
        if (rules.Select(rule => (rule.Type, rule.ListName)).Distinct().Count() != rules.Count) return "Une liste perso ne peut avoir qu'une seule règle.";
        return rules.Select(Problem).FirstOrDefault(problem => problem is not null);
    }

    private static string? Problem(ListRule rule)
    {
        if (!Types.Contains(rule.Type)) return "Une règle concerne les anime ou les manga.";
        if (string.IsNullOrWhiteSpace(rule.ListName) || rule.ListName.Length > MaxNameLength) return "Nom de liste perso invalide.";
        if (rule.Statuses.Count + rule.MediaStatuses.Count + rule.Formats.Count + rule.Genres.Count == 0)
        {
            return $"Choisis au moins un critère pour « {rule.ListName} » : sans critère, toute ta liste y entrerait.";
        }
        if (rule.Statuses.Except(ListStatuses).Any()) return "Statut de liste inconnu.";
        if (rule.MediaStatuses.Except(MediaStatuses).Any()) return "Statut de diffusion inconnu.";
        if (rule.Formats.Except(Formats).Any()) return "Format inconnu.";
        if (rule.Genres.Count > MaxGenres || rule.Genres.Any(genre => string.IsNullOrWhiteSpace(genre) || genre.Length > MaxGenreLength)) return "Genre invalide.";
        return null;
    }
}
