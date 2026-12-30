using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;

namespace Ruruka.Desktop.Search;

/// <summary>Reads a results page of the search site: a table with one release per row, as most anime torrent sites draw it.</summary>
internal static partial class ReleasePageReader
{
    // Text cells of a row, after the ones holding links: size, date, seeders, leechers, downloads.
    private const int SizeCell = 0;
    private const int SeedersCell = 2;
    private const int LeechersCell = 3;
    private static readonly string[] SizeUnits = ["bytes", "kib", "mib", "gib", "tib"];

    /// <summary>Null when the page isn't a results page Ruruka knows how to read.</summary>
    public static ReleasePage? Read(string html, Uri site, IReadOnlyList<string> titles)
    {
        var count = ResultCount().Match(html);
        if (!count.Success) return null;
        var releases = Row().Matches(html).Select(row => ReadRow(row.Value, site, titles)).OfType<Release>().ToList();
        var lastShown = int.Parse(count.Groups[1].Value, CultureInfo.InvariantCulture);
        var total = int.Parse(count.Groups[2].Value, CultureInfo.InvariantCulture);
        return new ReleasePage(releases, total, releases.Count > 0 && lastShown < total);
    }

    private static Release? ReadRow(string row, Uri site, IReadOnlyList<string> titles)
    {
        var link = PageLink().Match(row);
        var magnet = MagnetLink().Match(row);
        var publishedAt = Timestamp().Match(row);
        var cells = TextCell().Matches(row).Select(cell => cell.Groups[1].Value.Trim()).ToList();
        if (!link.Success || !magnet.Success || !publishedAt.Success || cells.Count <= LeechersCell) return null;

        var name = WebUtility.HtmlDecode(link.Groups[2].Value).Trim();
        return new Release(
            new Uri(site, link.Groups[1].Value).AbsoluteUri,
            name,
            WebUtility.HtmlDecode(magnet.Groups[1].Value),
            ParseSize(cells[SizeCell]),
            long.Parse(publishedAt.Groups[1].Value, CultureInfo.InvariantCulture),
            ParseCount(cells[SeedersCell]),
            ParseCount(cells[LeechersCell]),
            ReleaseDetailsReader.Read(name, Category().Match(row).Groups[1].Value, titles));
    }

    private static int ParseCount(string text) => int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out var count) ? count : 0;

    internal static long ParseSize(string text)
    {
        var parts = text.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length != 2 || !double.TryParse(parts[0], NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var amount)) return 0;
        var power = Array.IndexOf(SizeUnits, parts[1].ToLowerInvariant());
        return power < 0 ? 0 : (long)(amount * Math.Pow(1024, power));
    }

    [GeneratedRegex(@"<tr class=""[^""]*"">.*?</tr>", RegexOptions.Singleline)]
    private static partial Regex Row();

    // The comments link of a row goes to the same page with an anchor; it doesn't match.
    [GeneratedRegex(@"<a href=""(/view/\d+)"" title=""([^""]*)""")]
    private static partial Regex PageLink();

    [GeneratedRegex(@"href=""(magnet:[^""]+)""")]
    private static partial Regex MagnetLink();

    [GeneratedRegex(@"\?c=(\d+_\d+)""")]
    private static partial Regex Category();

    [GeneratedRegex(@"data-timestamp=""(\d+)""")]
    private static partial Regex Timestamp();

    [GeneratedRegex(@"<td class=""text-center""[^>]*>([^<]+)</td>")]
    private static partial Regex TextCell();

    [GeneratedRegex(@"results \d+-(\d+) out of (\d+) results")]
    private static partial Regex ResultCount();
}
