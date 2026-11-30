using System.Text.Json;
using System.Text.RegularExpressions;

namespace Ruruka.Desktop.Player;

/// <summary>A subtitle track as mpv lists it; <see cref="Id"/> only means something in its own file.</summary>
public sealed record SubtitleTrack(int Id, string? Language, string? Title, bool IsExternal, bool IsSelected);

/// <summary>
/// A chosen subtitle track, described well enough to find it again in another episode.
/// <see cref="Rank"/> is its place among the <see cref="SameLanguageCount"/> tracks of its language.
/// </summary>
public sealed record SubtitleChoice(bool IsOff, string? Language = null, string? Title = null, bool IsExternal = false, int Rank = 0, int SameLanguageCount = 0);

/// <summary>Describes the subtitle in use and finds the matching one in the next episode.</summary>
internal static partial class SubtitleMemory
{
    // Releases write the same language with different ISO 639 codes.
    private static readonly Dictionary<string, string> LanguageAliases = new()
    {
        ["fre"] = "fr", ["fra"] = "fr", ["eng"] = "en", ["jpn"] = "ja", ["ger"] = "de", ["deu"] = "de",
        ["spa"] = "es", ["ita"] = "it", ["por"] = "pt", ["rus"] = "ru", ["ara"] = "ar", ["chi"] = "zh", ["zho"] = "zh",
    };

    /// <summary>The subtitle tracks of mpv's "track-list"; empty when no file is loaded.</summary>
    public static IReadOnlyList<SubtitleTrack> ReadTracks(JsonElement trackList)
    {
        if (trackList.ValueKind != JsonValueKind.Array) return [];
        return trackList.EnumerateArray()
            .Where(track => Text(track, "type") == "sub" && track.TryGetProperty("id", out _))
            .Select(track => new SubtitleTrack(
                track.GetProperty("id").GetInt32(),
                Text(track, "lang"),
                Text(track, "title"),
                IsTrue(track, "external"),
                IsTrue(track, "selected")))
            .ToList();
    }

    /// <summary>The choice the selected track stands for; no selected track means subtitles are off.</summary>
    public static SubtitleChoice Describe(IReadOnlyList<SubtitleTrack> tracks)
    {
        if (tracks.FirstOrDefault(track => track.IsSelected) is not { } selected) return new SubtitleChoice(IsOff: true);
        var sameLanguage = tracks.Where(track => NormalizeLanguage(track.Language) == NormalizeLanguage(selected.Language)).ToList();
        return new SubtitleChoice(false, selected.Language, selected.Title, selected.IsExternal, sameLanguage.IndexOf(selected), sameLanguage.Count);
    }

    /// <summary>The track matching <paramref name="choice"/>, or null when this file has none that surely does.</summary>
    public static SubtitleTrack? Find(SubtitleChoice choice, IReadOnlyList<SubtitleTrack> tracks)
    {
        var language = NormalizeLanguage(choice.Language);
        var sameLanguage = tracks.Where(track => NormalizeLanguage(track.Language) == language).ToList();
        var title = NormalizeTitle(choice.Title, choice.IsExternal);

        // <-- Même langue et même nom : c'est la même piste ; à égalité, on préfère la même origine (intégrée ou fichier à part) -->
        var sameName = sameLanguage
            .Where(track => NormalizeTitle(track.Title, track.IsExternal) == title)
            .OrderByDescending(track => track.IsExternal == choice.IsExternal)
            .ToList();
        if (title.Length > 0 && sameName.Count > 0) return sameName[0];

        // <-- Sans langue annoncée, un autre nom veut dire une autre piste : seule une liste identique sans noms permet de se fier au rang -->
        if (language.Length == 0)
        {
            var isSameLayout = title.Length == 0 && sameName.Count == choice.SameLanguageCount;
            return isSameLayout ? sameName.ElementAtOrDefault(choice.Rank) : null;
        }

        // <-- Le groupe a renommé ses pistes : la seule de cette langue, ou celle au même rang quand il y en a autant qu'avant -->
        if (sameLanguage.Count == 1) return sameLanguage[0];
        return sameLanguage.Count == choice.SameLanguageCount ? sameLanguage.ElementAtOrDefault(choice.Rank) : null;
    }

    private static string NormalizeLanguage(string? language)
    {
        var code = language?.Trim().ToLowerInvariant() ?? "";
        var primary = code.Split('-')[0];
        return LanguageAliases.TryGetValue(primary, out var alias) ? alias + code[primary.Length..] : code;
    }

    // A separate subtitle file is often titled after its video, so the episode number changes from one file to the next.
    private static string NormalizeTitle(string? title, bool isExternal)
    {
        var name = title?.Trim().ToLowerInvariant() ?? "";
        return isExternal ? Digits().Replace(name, "#") : name;
    }

    private static string? Text(JsonElement track, string name) =>
        track.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    private static bool IsTrue(JsonElement track, string name) =>
        track.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True;

    [GeneratedRegex(@"\d+")]
    private static partial Regex Digits();
}
