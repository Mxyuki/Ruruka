using Ruruka.Desktop.Search;

namespace Ruruka.Desktop.Tests;

public sealed class ReleaseDetailsReaderTests
{
    private const string English = "1_2";
    private const string OtherLanguage = "1_3";

    [Theory]
    [InlineData("[SubsPlease] Sousou no Frieren - 05 (1080p) [A1B2C3D4].mkv", 5)]
    [InlineData("Psyren.S01E10.VOSTFR.1080p.WEBRiP.x265-KAF", 10)]
    [InlineData("[Kaerizaki-Fansub]_One_Piece_1150_[VOSTFR][FHD_1080p][HEVC_x265][10Bit].mkv", 1150)]
    [InlineData("Detective Conan EP1214 SUBFRENCH 1080p ADN WEB-DL AAC2.0 x264-Tsundere-Raws (VOSTFR, Case Closed)", 1214)]
    [InlineData("[FLsnow][名探偵プリキュア！/Star Detective Precure！][1080p][03][CHS/CHT]", 3)]
    [InlineData("[SubsPlease] 86 - Eighty Six - 17 (1080p) [1405E6E5].mkv", 17)]
    [InlineData("[HorribleSubs] Mob Psycho 100 S2 - 12 [1080p].mkv", 12)]
    [InlineData("Frieren-Beyond Journey's End  28", 28)]
    [InlineData("[IssouCorp] Jujutsu Kaisen - S2 06 VOSTFR [1080p].mkv", 6)]
    [InlineData("[SubsPlease] One Piece - 1080 (1080p) [43595CE2].mkv", 1080)]
    [InlineData("[Kaerizaki-Fansub]_One_Piece_810_[VOSTFR][FHD_1920x1080].mp4", 810)]
    [InlineData("One Piece S01E1080 VOSTFR 1080p WEB x264 AAC -Tsundere-Raws (CR)", 1080)]
    public void Read_FindsASingleEpisode(string name, int episode)
    {
        var details = Read(name);

        Assert.Equal(("episode", episode, episode), (details.Kind, details.FirstEpisode, details.LastEpisode));
    }

    [Theory]
    [InlineData("[SubsPlease] Bocchi the Rock! (01-12) (1080p) [Batch]", 1, 12)]
    [InlineData("[Erai-raws] Sousou no Frieren - 01 ~ 28 [1080p][BATCH][Multiple Subtitle]", 1, 28)]
    [InlineData("[ToonsHub] Frieren: Beyond Journey's End S01 E15-E28 2160p WEB-DL x264 (Multi-Subs) [Batch - Part 2]", 15, 28)]
    [InlineData("Boruto Naruto Next Generations S01E268-279 MULTi 1080p WEB x264 AAC -Tsundere-Raws (ADN) (VOSTFR, VF)", 268, 279)]
    [InlineData("[EMBER] 86 - Eighty Six (2021) (Season 1 (EP: 01-11) + Special) [BDRip] [1080p] (Batch)", 1, 11)]
    [InlineData("[ToonsHub] Kaguya-sama (01 - 04) (Multi-Audio 1080p x264 AAC) [Multi-Subs] [Batch]", 1, 4)]
    [InlineData("Jujutsu Kaisen S02E01-E07.1080p AMZN WEB-DL DDP2.0 H 264-VARYG (Multi-Subs)", 1, 7)]
    [InlineData("Jujutsu Kaisen 2nd Season - 01 & 02 VOSTFR par Fansub", 1, 2)]
    [InlineData("[Anime Time] One Piece (1001 to 1085) [Dual Audio] [1080p][HEVC 10bit x265][AAC][Eng Sub] [Batch]", 1001, 1085)]
    public void Read_FindsABatchAndItsEpisodes(string name, int first, int last)
    {
        var details = Read(name);

        Assert.Equal(("batch", first, last), (details.Kind, details.FirstEpisode, details.LastEpisode));
    }

    [Theory]
    [InlineData("KILL BLUE S01 MULTi 1080p ADN WEB-DL AAC2.0 x264-Tsundere-Raws (VF, FRENCH, SUBFRENCH, VOSTFR, Multi Subs, Kill Ao)")]
    [InlineData("[DB+neohevc] Bocchi the Rock! [10bit BD1080p][HEVC-x265]")]
    [InlineData("[Judas] Mob Psycho 100 (Seasons 1-2 + OVA + Specials) [BD 1080p][HEVC x265 10bit][Dual-Audio][Multi-Subs] (Batch)")]
    [InlineData("[DB] Mob Psycho 100 II + OVA [Dual Audio 10bit BD1080p][HEVC-x265]")]
    [InlineData("[VCB-Studio] 86 -不存在的战区- / EIGHTY SIX / 86 -エイティシックス- 10-bit 1080p HEVC BDRip [Fin]")]
    [InlineData("[Manga-FR] No Game No Life iNTEGRALE VOSTFR [BLURAY][1080p][h265_10b]")]
    [InlineData("[BlackRose] Your Name. (2016) (BD 1080p HEVC 10-bit Opus) [Dual-Audio] | Kimi no Na wa.")]
    [InlineData("[Fansubber] [2016] [BD-1080p] Your Name. (Kimi no Na wa.) v2")]
    [InlineData("Kimi.no.Na.wa.2016.BluRay.1080p.AVC.DTS-HD.MA5.1-ADC")]
    public void Read_TakesANameWithoutEpisodeForTheWholeThing(string name)
    {
        var details = Read(name);

        Assert.Equal(("batch", null, null), (details.Kind, details.FirstEpisode, details.LastEpisode));
    }

    [Theory]
    [InlineData("[Erai-raws] Jujutsu Kaisen 0 - Movie [BD][1080p][HEVC][Multiple Subtitle].mkv")]
    [InlineData("[ToonsHub] Kaguya-sama Love is War S00E15 1080p CR WEB-DL DUAL AAC2.0 H.264")]
    [InlineData("[ButcherAnimation] Kimi no Na wa. -your name.- NCOP (BD 1080p x264 FLAC 60fps)")]
    [InlineData("[Pig Assault] Kimetsu no Yaiba - Yuukaku-hen - 08.ass")]
    [InlineData("[uP] One Piece - Films 01-05 + Bonus (BDRip 1080p x264 AC3 Multi)")]
    [InlineData("[SubsPlease] One Piece - Egghead SP11 (1080p) [4F855D07].mkv")]
    [InlineData("[BlackRose] Mob Psycho 100 S2 - S00E08 (BD 1080p HEVC 10-bit Opus) [Dual-Audio]")]
    public void Read_SetsExtrasApart(string name)
    {
        Assert.Equal("extra", Read(name).Kind);
    }

    [Theory]
    [InlineData("[SubsPlease] Sousou no Frieren S2 - 05 (1080p).mkv", new[] { 2 })]
    [InlineData("[Erai-raws] Sousou no Frieren 2nd Season - 05 [1080p]", new[] { 2 })]
    [InlineData("Frieren S02E05 MULTi 1080p WEB x264 AAC -Tsundere-Raws (CR) (Sousou no Frieren 2nd Season)", new[] { 2 })]
    [InlineData("[Yameii] Mob Psycho 100 III - 08 [English Dub] [Funi WEB-DL 720p]", new[] { 3 })]
    [InlineData("[Xspitfire911] Sousou No Frieren S01 + S02 BDRIP 1080p X265 10bit VOSTFR", new[] { 1, 2 })]
    [InlineData("[DB] Kaguya-sama: Love is War (Season 1+2+3+Movie+OVA) [Dual Audio 10bit BD1080p][HEVC-x265]", new[] { 1, 2, 3 })]
    [InlineData("[Xspitfire911] Mob Psycho 100 S01 > S03 BDRIP 1080p X265 10bit VOSTFR", new[] { 1, 2, 3 })]
    [InlineData("Sousou no Frieren S01-02 [Vostfr][CR WEB-Rip][1080p AV1 10-bit]", new[] { 1, 2 })]
    [InlineData("[IssouCorp] Slime Integrale S01+S02+OAV VOSTFR (WEBrip 1920x1080 x264 AAC 8 bits)", new[] { 1, 2 })]
    [InlineData("[SubsPlease] Sousou no Frieren - 05 (1080p).mkv", new int[0])]
    public void Read_FindsEverySeasonNamed(string name, int[] seasons)
    {
        Assert.Equal(seasons, Read(name).Seasons);
    }

    [Theory]
    [InlineData("Sousou.No.Frieren.S02E07.VOSTFR.1080p.WEBRiP.x265-KAF", OtherLanguage, "french")]
    [InlineData("Frieren.Beyond.Journey.s.End.S01E17.MULTi.1080p.WEB.x264-T3KASHi", OtherLanguage, "french")]
    [InlineData("JUJUTSU KAISEN S02 MULTi 1080p WEB-DL H.264-Tsundere-Raws (READNFO, VF, FRENCH, VOSTFR, Multi Subs)", English, "french")]
    [InlineData("[Erai-raws] Bocchi the Rock! - 08 [1080p][Multiple Subtitle] [ENG][POR-BR][SPA][FRE][GER]", English, "multi")]
    [InlineData("[ToonsHub] Frieren - 02 (Multi-Audio 1080p) [Multi-Subs] (English, Japanese, Spanish, French Dubs)", English, "multi")]
    [InlineData("[AUTISM] Sousou no Frieren - S01v2 (BD Remux 1080p) [Multi-Audio, Multi-Sub] (English, Français, Deutsch)", OtherLanguage, "multi")]
    [InlineData("KILL BLUE S01E03 1080p AMZN WEB-DL MULTi DDP2.0 H 264-VARYG (Kill Ao)", English, "multi")]
    [InlineData("[Darki] Frieren (Multi-Audio) [1080p]", English, "english")]
    [InlineData("[SubsPlease] Bocchi the Rock! - 09 (720p) [4EBFF8B9].mkv", English, "english")]
    [InlineData("[Mo7tas] Ie Naki Ko [BD 1080p] [Multi Arabic Subs] [Full Series Batch]", OtherLanguage, "other")]
    [InlineData("[AnimeCenter] Kimetsu no Yaiba - Yuukaku-hen [1080p][HunSub]", OtherLanguage, "other")]
    public void Read_FindsTheLanguage(string name, string category, string language)
    {
        Assert.Equal(language, ReleaseDetailsReader.Read(name, category, []).Language);
    }

    [Theory]
    [InlineData("[SubsPlease] Bocchi the Rock! - 09 (720p) [4EBFF8B9].mkv", "SubsPlease", 720, null, null)]
    [InlineData("Psyren.S01E10.VOSTFR.1080p.WEBRiP.x265-KAF", "KAF", 1080, "web", "hevc")]
    [InlineData("One Piece S01E1150 VOSTFR 1080p WEB x264 AAC -Tsundere-Raws (ADN)", "Tsundere-Raws", 1080, "web", "avc")]
    [InlineData("KILL BLUE S01E03 Wipe Your Own Butt 1080p CR WEB-DL DUAL AAC2.0 H 264-VARYG (Kill Ao, Multi-Subs)", "VARYG", 1080, "web", "avc")]
    [InlineData("[TTGA] Kaguya-sama (2022) [BD Remux] [1080p DTS-HD MA+FLAC AVC]", "TTGA", 1080, "remux", "avc")]
    [InlineData("[NC-Raws] 孤独摇滚！ / Bocchi the Rock! - 11 (B-Global 1920x1080 HEVC AAC MKV)", "NC-Raws", 1080, "web", "hevc")]
    [InlineData("[amZero] Bocchi the Rock! - 12 [1080p AV1 10Bit][WEBRip][AAC][MultiSubs] (Weekly)", "amZero", 1080, "web", "av1")]
    [InlineData("Naruto.Shippuden.iNTEGRALE.Multi.FR.VOSTFR.Dvdrip.X264-MANGACiTY", "MANGACiTY", null, "dvd", "avc")]
    [InlineData("[BDMV] Mob Psycho 100 (USBD)", null, null, "remux", null)]
    public void Read_FindsTheTeamAndTheEncoding(string name, string? team, int? resolution, string? source, string? codec)
    {
        var details = Read(name);

        Assert.Equal((team, resolution, source, codec), (details.Team, details.Resolution, details.Source, details.Codec));
    }

    [Theory]
    [InlineData("[ASW] Mob Psycho 100 S3 - 10v2 [1080p HEVC x265 10Bit][AAC]", 2)]
    [InlineData("One Piece EP1174 REPACK SUBFRENCH 1080p ADN WEB-DL AAC2.0 x264-Tsundere-Raws (VOSTFR)", 2)]
    [InlineData("[ASW] Mob Psycho 100 S3 - 10 [1080p HEVC x265 10Bit][AAC]", 1)]
    public void Read_FindsCorrectedReleases(string name, int version)
    {
        Assert.Equal(version, Read(name).Version);
    }

    [Theory]
    [InlineData("[Shroud] Frieren Beyond Journey`s End (Season 1) (Vol 05) [1080p BD REMUX AVC FLAC] [Dual Audio]", true)]
    [InlineData("[GossoCinema] Jujutsu Kaisen Season 2 Vol. 6 (BD 1080p)", true)]
    [InlineData("[Dubs-Empire] Jujutsu Kaisen S02 PT1 [2160pp][AVC][WEB][Multi-Sub]", true)]
    [InlineData("[Judas] Sousou no Frieren (Season 01) [1080p][HEVC x265 10bit][Multi-Subs] (Batch)", false)]
    public void Read_FindsSlicesOfASeason(string name, bool isPart)
    {
        Assert.Equal(isPart, Read(name).IsPart);
    }

    [Theory]
    [InlineData("[Yameii] Mob Psycho 100 III - 08 [English Dub] [Funi WEB-DL 720p]", true)]
    [InlineData("[BlackRose] Mob Psycho 100 S2 (BD 1080p HEVC 10-bit Opus) [Dual-Audio] English Dub", false)]
    [InlineData("[SubsPlease] Sousou no Frieren - 05 (1080p).mkv", false)]
    public void Read_FindsDubsWithoutTheOriginalVoices(string name, bool isDubOnly)
    {
        Assert.Equal(isDubOnly, Read(name).IsDubOnly);
    }

    private static ReleaseDetails Read(string name) => ReleaseDetailsReader.Read(name, English, ["Mob Psycho 100", "86 EIGHTY-SIX", "Sousou no Frieren"]);
}
