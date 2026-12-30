using System.Text.RegularExpressions;
using Ruruka.Desktop.Library;

namespace Ruruka.Desktop.Search;

/// <summary>
/// Reads the team, quality, language and episodes in a release name. Teams all have their own habits, so each rule
/// comes from real names; add the odd ones to the tests.
/// </summary>
internal static partial class ReleaseDetailsReader
{
    private const string EnglishCategory = "1_2";
    private static readonly int[] KnownHeights = [2160, 1440, 1080, 810, 720, 576, 540, 480, 360];

    /// <param name="titles">The anime's titles: their own numbers ("Mob Psycho 100", "86") are not episodes.</param>
    public static ReleaseDetails Read(string releaseName, string category, IReadOnlyList<string> titles)
    {
        var name = ReleaseNameParser.Normalize(releaseName).Replace('_', ' ').Trim();
        // Scene names use dots for spaces ("Show.S02E05.VOSTFR.1080p.WEB-GROUP").
        if (!name.Contains(' ')) name = SceneDot().Replace(name, " ");

        var seasons = ReadSeasons(name);
        var (kind, first, last) = ReadEpisodes(name, seasons, titles);
        return new ReleaseDetails(
            kind,
            ReadLanguage(name, category),
            FrenchMention().IsMatch(name) || FrenchMarker().IsMatch(name),
            ReadTeam(name),
            ReadResolution(name),
            ReadSource(name),
            ReadCodec(name),
            seasons,
            first,
            last,
            PartMarker().IsMatch(name),
            Dubbed().IsMatch(name) && !SeveralVoices().IsMatch(name),
            CorrectedVersion().IsMatch(name) ? 2 : 1);
    }

    // <-- Un intervalle passe avant tout : « S01E01-E12 » porte aussi un numéro d'épisode -->
    private static (string Kind, int? First, int? Last) ReadEpisodes(string name, IReadOnlyList<int> seasons, IReadOnlyList<string> titles)
    {
        if (SubtitleFile().IsMatch(name)) return ("extra", null, null);
        if (FindRange(name) is var (first, last)) return ("batch", first, last);

        var isSpecialSeason = seasons is [0] || SpecialEpisode().IsMatch(name);
        if (BatchMarker().IsMatch(name)) return (isSpecialSeason ? "extra" : "batch", null, null);

        var episode = FindEpisode(name);
        if (isSpecialSeason || (seasons.Count < 2 && ExtraMarker().IsMatch(AddedExtra().Replace(name, " ")))) return ("extra", episode, episode);
        if (episode is null && seasons.Count == 0) episode = GuessEpisode(name, titles);
        return episode is null ? ("batch", null, null) : ("episode", episode, episode);
    }

    private static int? FindEpisode(string name)
    {
        if (ReleaseNameParser.FindMarkedEpisode(name) is { } marked && !IsTechnicalNumber(marked, name) && !IsYear(marked)) return marked;
        var afterSeason = NumberAfterSeason().Match(name);
        return afterSeason.Success ? ParseNumber(afterSeason.Groups[1]) : null;
    }

    private static (int First, int Last)? FindRange(string name)
    {
        foreach (Match match in EpisodeRange().Matches(name))
        {
            var first = ParseNumber(match.Groups["first"]);
            var last = ParseNumber(match.Groups["last"]);
            if (first < last && !IsYear(first)) return (first, last);
        }
        return null;
    }

    // <-- « One Piece 1150 » : le premier nombre isolé qui n'appartient pas au titre -->
    private static int? GuessEpisode(string name, IReadOnlyList<string> titles)
    {
        var titleNumbers = titles.SelectMany(title => LoneNumber().Matches(PunctuationMark().Replace(title, " "))).Select(match => ParseNumber(match.Groups[1])).ToHashSet();
        var openText = PunctuationMark().Replace(BitDepth().Replace(BracketGroup().Replace(name, " "), " "), " ");
        return LoneNumber().Matches(openText)
            .Select(match => ParseNumber(match.Groups[1]))
            .Where(number => !titleNumbers.Contains(number) && !IsYear(number) && !IsTechnicalNumber(number, name))
            .Select(number => (int?)number)
            .FirstOrDefault();
    }

    private static List<int> ReadSeasons(string name)
    {
        var seasons = new SortedSet<int>();
        foreach (Match match in SeasonSpan().Matches(name))
        {
            var last = ParseNumber(match.Groups["last"]);
            for (var season = ParseNumber(match.Groups["first"]); season <= last; season++) seasons.Add(season);
        }
        foreach (Match match in SeasonList().Matches(name)) seasons.UnionWith(match.Groups["season"].Captures.Select(number => ReleaseNameParser.ParseDigits(number.Value)));
        foreach (Match match in SeasonNumber().Matches(name)) seasons.Add(ParseNumber(match.Groups.Cast<Group>().Skip(1).First(group => group.Success)));
        foreach (Match match in RomanSeason().Matches(name)) seasons.Add(match.Groups[1].Value switch { "II" => 2, "III" => 3, _ => 4 });
        return [.. seasons];
    }

    // <-- « MULTi » seul est l'habitude des équipes françaises, « Multi-Subs » celle des autres -->
    private static string ReadLanguage(string name, string category)
    {
        if (FrenchMarker().IsMatch(name)) return "french";
        var namesOtherLanguage = OtherLanguage().IsMatch(name);
        if (FrenchMention().IsMatch(name) && !namesOtherLanguage && !SeveralSubtitles().IsMatch(name)) return "french";
        if (SeveralSubtitles().IsMatch(name)) return "multi";
        if (category == EnglishCategory) return LoneMulti().IsMatch(name) ? "multi" : "english";
        return LoneMulti().IsMatch(name) && !namesOtherLanguage ? "french" : "other";
    }

    private static string? ReadTeam(string name)
    {
        var leading = LeadingTeam().Match(name);
        if (leading.Success)
        {
            var team = leading.Groups.Cast<Group>().Skip(1).First(group => group.Success).Value.Trim();
            if (!FormatWord().IsMatch(team)) return team;
        }
        var trailing = TrailingTeam().Matches(name).LastOrDefault(match => !FormatWord().IsMatch(match.Groups[1].Value));
        return trailing?.Groups[1].Value;
    }

    private static int? ReadResolution(string name)
    {
        if (FourK().IsMatch(name)) return 2160;
        var match = Resolution().Match(name);
        if (!match.Success) return FullHd().IsMatch(name) ? 1080 : null;
        var height = ParseNumber(match.Groups.Cast<Group>().Skip(1).First(group => group.Success));
        return KnownHeights.Contains(height) ? height : null;
    }

    private static string? ReadSource(string name)
    {
        if (Remux().IsMatch(name)) return "remux";
        if (BluRay().IsMatch(name)) return "bd";
        if (Web().IsMatch(name)) return "web";
        if (Dvd().IsMatch(name)) return "dvd";
        return Television().IsMatch(name) ? "tv" : null;
    }

    private static string? ReadCodec(string name)
    {
        if (Av1().IsMatch(name)) return "av1";
        if (Hevc().IsMatch(name)) return "hevc";
        return Avc().IsMatch(name) ? "avc" : null;
    }

    private static bool IsYear(int number) => number is >= 1950 and <= 2100;

    // <-- « One Piece 1080 [1080p] » : l'image a déjà sa mention, ce nombre-là est bien l'épisode -->
    private static bool IsTechnicalNumber(int number, string name) =>
        number is 264 or 265 ? CodecNumber().IsMatch(name) : KnownHeights.Contains(number) && !Resolution().IsMatch(name);

    private static int ParseNumber(Group digits) => ReleaseNameParser.ParseDigits(digits.Value);

    // Every dot but the one of "5.1" and "2.0".
    [GeneratedRegex(@"(?<!(?<!\d)\d)\.|\.(?!\d(?!\d))")]
    private static partial Regex SceneDot();

    // A hyphen between spaces also separates a title from its episode ("Chihayafuru 2 - 05"), so it only counts inside brackets.
    [GeneratedRegex(@"(?<![\w.-]|(?:Seasons?|Saisons?|Parts?|Vol|Volumes?|Movies?|Films?)[.\s])(?:S\d{1,2}\s?(?=E))?(?:E|EP|Eps?\.?\s|Episodes?\s)?(?<first>\d{1,4})(?:v\d)?(?:-|\s?[~～–]\s?|\s(?:&|to|à)\s|(?<=[\[(][^\])]*)\s-\s(?=[^\[(]*[\])]))(?:S\d{1,2}\s?)?(?:E|EP)?(?<last>\d{1,4})(?:v\d)?(?![\w-]|\.\d(?!\d))", RegexOptions.IgnoreCase)]
    private static partial Regex EpisodeRange();

    // "S2 06 VOSTFR": some teams write the episode right after the season.
    [GeneratedRegex(@"\bS\d{1,2}\s(\d{2,3})(?:v\d)?(?=\s|$)", RegexOptions.IgnoreCase)]
    private static partial Regex NumberAfterSeason();

    [GeneratedRegex(@"\bS00E\d", RegexOptions.IgnoreCase)]
    private static partial Regex SpecialEpisode();

    [GeneratedRegex(@"\bbatch\b|\bcomplete\b|\bint[ée]grale?\b|\bcollection\b|\bpack\b", RegexOptions.IgnoreCase)]
    private static partial Regex BatchMarker();

    [GeneratedRegex(@"\b(?:movies?|films?|OVAs?|OAVs?|OADs?|ONA|SP\d+|specials?|NC ?(?:OP|ED)\d*|creditless|recap|soundtracks?|OST|trailer|preview|PV\d*)\b", RegexOptions.IgnoreCase)]
    private static partial Regex ExtraMarker();

    // "S01 + OVA + Specials": the season itself, with its extras on top.
    [GeneratedRegex(@"[+&]\s?(?:OVAs?|OAVs?|OADs?|ONAs?|SPs?|specials?|sp[ée]ciaux|movies?|films?)\b", RegexOptions.IgnoreCase)]
    private static partial Regex AddedExtra();

    [GeneratedRegex(@"\.(?:ass|srt|zip|rar|7z)$", RegexOptions.IgnoreCase)]
    private static partial Regex SubtitleFile();

    [GeneratedRegex(@"\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|【[^】]*】")]
    private static partial Regex BracketGroup();

    // Dots stay: "2.0" must not become two numbers.
    [GeneratedRegex(@"[^\p{L}\p{N}.]+")]
    private static partial Regex PunctuationMark();

    [GeneratedRegex(@"\b(?:8|10)[ -]?bits?\b", RegexOptions.IgnoreCase)]
    private static partial Regex BitDepth();

    [GeneratedRegex(@"(?<!\S)(?<!\b(?:part|cour|vol|volume|season|saison|movie|film)\.?\s)(\d{1,4})(?:v\d)?(?!\S)", RegexOptions.IgnoreCase)]
    private static partial Regex LoneNumber();

    [GeneratedRegex(@"\d(?:v[2-9])\b|\b(?:repack|proper)\b", RegexOptions.IgnoreCase)]
    private static partial Regex CorrectedVersion();

    // "S2 - 12" is season 2, episode 12: with spaces around a hyphen, the second number needs its own "S".
    [GeneratedRegex(@"\b(?:S(?<first>\d{1,2})(?:\s?[-~>]\s?S|[-~])|(?:Seasons?|Saisons?)\s(?<first>\d{1,2})\s?[-~]\s?)(?<last>\d{1,2})\b", RegexOptions.IgnoreCase)]
    private static partial Regex SeasonSpan();

    [GeneratedRegex(@"\b(?:Seasons?|Saisons?)\s(?<season>\d{1,2})(?:\s?(?:[,/&+]|and|et)\s?(?<season>\d{1,2})\b)+", RegexOptions.IgnoreCase)]
    private static partial Regex SeasonList();

    [GeneratedRegex(@"\bS(\d{1,2})(?=E\d|\b)|\b(?:Season|Saison)\s?(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\sSeason\b", RegexOptions.IgnoreCase)]
    private static partial Regex SeasonNumber();

    [GeneratedRegex(@"(?<=\w\s)(II|III|IV)\b")]
    private static partial Regex RomanSeason();

    [GeneratedRegex(@"\bvost[ .-]?fr\b|\bsub[ .-]?french\b|\btruefrench\b|\bvf[fq12i]?\b|\bint[ée]grale?\b|\bsaison\b", RegexOptions.IgnoreCase)]
    private static partial Regex FrenchMarker();

    [GeneratedRegex(@"\b(?:french|fran[cç]ais|fre|fra)\b", RegexOptions.IgnoreCase)]
    private static partial Regex FrenchMention();

    [GeneratedRegex(@"\b(?:english|eng|german|deutsch|ger|ita|italian[oa]?|spa|esp|spanish|espa[ñn]ol|castellano|latino|por|pt-?br|portugu[eê]se?|rus|russian|arabic|ara|hindi|tamil|polish|turkish|hunsub|vietsub|chinese|mandarin|ch[st]|gb|big5|indo(?:nesian)?|korean)\b", RegexOptions.IgnoreCase)]
    private static partial Regex OtherLanguage();

    [GeneratedRegex(@"\bmulti(?:ple)?[ .-]?sub", RegexOptions.IgnoreCase)]
    private static partial Regex SeveralSubtitles();

    [GeneratedRegex(@"\bmulti\b(?![ .-]?(?:audio|dub))", RegexOptions.IgnoreCase)]
    private static partial Regex LoneMulti();

    // "(Season 1) (Vol 05)" is a slice of the season, even without episode numbers.
    [GeneratedRegex(@"\b(?:vol|volume|part|partie|pt|cour|disc)s?[ .]*\d|\barc\b", RegexOptions.IgnoreCase)]
    private static partial Regex PartMarker();

    [GeneratedRegex(@"\bdub(?:bed)?\b", RegexOptions.IgnoreCase)]
    private static partial Regex Dubbed();

    [GeneratedRegex(@"\b(?:dual|multi)", RegexOptions.IgnoreCase)]
    private static partial Regex SeveralVoices();

    [GeneratedRegex(@"^(?:\[([^\]]+)\]|【([^】]+)】)")]
    private static partial Regex LeadingTeam();

    // "x264-Tsundere-Raws (CR)", "AAC -Tsundere-Raws", "x265-KAF": glued to the hyphen, last thing before the notes in brackets.
    [GeneratedRegex(@"(?<=[\w.\s])-([A-Za-z][\w-]*)(?=\s*(?:[(\[|]|$|\.mkv|\.mp4))")]
    private static partial Regex TrailingTeam();

    [GeneratedRegex(@"^(?:dl|rip|vost[ .-]?fr|vf|hd(?:ma)?|ray|audio|subs?|bits?|bdmv|bd|dvd(?:iso)?|web|raws?|\d+p?|x26[45]|hevc|english dub)$", RegexOptions.IgnoreCase)]
    private static partial Regex FormatWord();

    [GeneratedRegex(@"\b4k\b|\buhd\b", RegexOptions.IgnoreCase)]
    private static partial Regex FourK();

    [GeneratedRegex(@"(?<!\d)(\d{3,4})[pi]\b|\b\d{3,4}\s?x\s?(\d{3,4})\b", RegexOptions.IgnoreCase)]
    private static partial Regex Resolution();

    [GeneratedRegex(@"\b[xh][ .]26[45]\b", RegexOptions.IgnoreCase)]
    private static partial Regex CodecNumber();

    [GeneratedRegex(@"\bfhd\b", RegexOptions.IgnoreCase)]
    private static partial Regex FullHd();

    [GeneratedRegex(@"remux|\bbdmv\b", RegexOptions.IgnoreCase)]
    private static partial Regex Remux();

    [GeneratedRegex(@"\b(?:us|uhd)?bd(?:rip)?(?=\d|\b)|blu-?ray|\bbrrip\b", RegexOptions.IgnoreCase)]
    private static partial Regex BluRay();

    [GeneratedRegex(@"\bweb|\b(?:cr|nf|amzn|adn|dsnp|hidive|netflix|crunchyroll|b-global|baha|funi)\b", RegexOptions.IgnoreCase)]
    private static partial Regex Web();

    [GeneratedRegex(@"\bdvd", RegexOptions.IgnoreCase)]
    private static partial Regex Dvd();

    [GeneratedRegex(@"\b(?:hd)?tv(?:rip)?\b", RegexOptions.IgnoreCase)]
    private static partial Regex Television();

    [GeneratedRegex(@"\bav1\b", RegexOptions.IgnoreCase)]
    private static partial Regex Av1();

    [GeneratedRegex(@"hevc|\b[xh][ .]?265", RegexOptions.IgnoreCase)]
    private static partial Regex Hevc();

    [GeneratedRegex(@"\bavc\b|\b[xh][ .]?264", RegexOptions.IgnoreCase)]
    private static partial Regex Avc();
}
