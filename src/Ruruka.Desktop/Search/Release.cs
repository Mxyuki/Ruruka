namespace Ruruka.Desktop.Search;

/// <summary>What the name of a release says about its content.</summary>
/// <param name="Kind">"episode", "batch" (several episodes, or the whole thing) or "extra" (film, OVA, creditless opening…).</param>
/// <param name="Language">"french", "multi" (several subtitles), "english" or "other".</param>
/// <param name="IsFrenchListed">The name mentions French, even among other languages.</param>
/// <param name="Source">"remux", "bd", "web", "dvd" or "tv"; null when the name doesn't say.</param>
/// <param name="Codec">"av1", "hevc" or "avc"; null when the name doesn't say.</param>
/// <param name="Seasons">Every season named; empty when none is.</param>
/// <param name="FirstEpisode">Null for a batch that doesn't say which episodes it holds.</param>
/// <param name="IsPart">Names a volume or a part of the season.</param>
/// <param name="IsDubOnly">Dubbed, without a mention of the original voices.</param>
/// <param name="Version">2 for a corrected release ("05v2", "REPACK"), else 1.</param>
public sealed record ReleaseDetails(
    string Kind,
    string Language,
    bool IsFrenchListed,
    string? Team,
    int? Resolution,
    string? Source,
    string? Codec,
    IReadOnlyList<int> Seasons,
    int? FirstEpisode,
    int? LastEpisode,
    bool IsPart,
    bool IsDubOnly,
    int Version);

/// <summary>One line of the search site's results.</summary>
/// <param name="PublishedAt">Unix time in seconds.</param>
public sealed record Release(string PageUrl, string Name, string Magnet, long SizeBytes, long PublishedAt, int Seeders, int Leechers, ReleaseDetails Details);

/// <param name="ResultCount">How many results the search has over all its pages, as the site counts them.</param>
public sealed record ReleasePage(IReadOnlyList<Release> Releases, int ResultCount, bool HasMore);
