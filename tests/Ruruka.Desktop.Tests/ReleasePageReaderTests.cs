using Ruruka.Desktop.Search;

namespace Ruruka.Desktop.Tests;

public sealed class ReleasePageReaderTests
{
    private static readonly Uri Site = new("https://monsite.org");

    private const string Hash = "e738213eba3cb50034e8c37955d7f58c7b9ae53f";

    private const string ResultsPage = $"""
        <table><tbody>
          <tr class="success">
            <td><a href="/?c=1_2" title="Anime - English-translated"><img src="/1_2.png"></a></td>
            <td colspan="2">
              <a href="/view/2088335#comments" class="comments" title="1 comment"><i></i>1</a>
              <a href="/view/2088335" title="[Équipe] Tom &amp; Mashutan - 09 [1080p]">[Équipe] Tom &amp; Mashutan - 09 [1080p]</a>
            </td>
            <td class="text-center">
              <a href="/download/2088335.torrent"><i></i></a>
              <a href="magnet:?xt=urn:btih:{Hash}&amp;dn=Tom&amp;tr=udp%3A%2F%2Fsuivi.example"><i></i></a>
            </td>
            <td class="text-center">1.5 GiB</td>
            <td class="text-center" data-timestamp="1774018847">2026-03-20 15:00</td>

            <td class="text-center">592</td>
            <td class="text-center">3</td>
            <td class="text-center">38009</td>
          </tr>
        </tbody></table>
        <div class="pagination-page-info">Displaying results 1-75 out of 577 results.<br></div>
        """;

    [Fact]
    public void Read_KeepsWhatARowSays()
    {
        var page = ReleasePageReader.Read(ResultsPage, Site, []);

        var release = Assert.Single(page!.Releases);
        Assert.Equal("[Équipe] Tom & Mashutan - 09 [1080p]", release.Name);
        Assert.Equal("https://monsite.org/view/2088335", release.PageUrl);
        Assert.Equal($"magnet:?xt=urn:btih:{Hash}&dn=Tom&tr=udp%3A%2F%2Fsuivi.example", release.Magnet);
        Assert.Equal((1610612736L, 1774018847L, 592, 3), (release.SizeBytes, release.PublishedAt, release.Seeders, release.Leechers));
        Assert.Equal(9, release.Details.FirstEpisode);
        Assert.Equal((577, true), (page.ResultCount, page.HasMore));
    }

    [Fact]
    public void Read_StopsAfterTheLastPage()
    {
        var page = ReleasePageReader.Read(ResultsPage.Replace("1-75 out of 577", "526-577 out of 577"), Site, []);

        Assert.False(page!.HasMore);
    }

    [Fact]
    public void Read_AcceptsASearchWithoutResults()
    {
        var page = ReleasePageReader.Read("<h3>No results found</h3><div>Displaying results 0-0 out of 0 results.</div>", Site, []);

        Assert.NotNull(page);
        Assert.Empty(page.Releases);
        Assert.False(page.HasMore);
    }

    [Fact]
    public void Read_RefusesAPageItDoesNotKnow()
    {
        Assert.Null(ReleasePageReader.Read("<html><body>Un blog</body></html>", Site, []));
    }

    [Theory]
    [InlineData("https://monsite.org/?f=0&c=1_0&q=Frieren", true)]
    [InlineData("https://MONSITE.org/?q=Frieren", true)]
    [InlineData("http://monsite.org/?q=Frieren", false)]
    [InlineData("https://monsite.org.evil.example/?q=Frieren", false)]
    [InlineData("https://monsite.org@evil.example/?q=Frieren", false)]
    [InlineData("file:///C:/Windows", false)]
    public void IsOnSite_OnlyAcceptsTheChosenSite(string url, bool expected)
    {
        Assert.Equal(expected, SearchSiteClient.IsOnSite(url, Site));
    }

    [Theory]
    [InlineData($"magnet:?xt=urn:btih:{Hash}&dn=Tom&tr=udp%3A%2F%2Fsuivi.example", true)]
    [InlineData($"magnet:?xt=urn:btih:{Hash}", true)]
    [InlineData("magnet:?xt=urn:btih:court", false)]
    [InlineData($"magnet:?xt=urn:btih:{Hash}&dn=a b", false)]
    [InlineData("https://monsite.org/fichier.torrent", false)]
    [InlineData("C:/Windows/System32/cmd.exe", false)]
    public void IsMagnet_RefusesAnythingElse(string link, bool expected)
    {
        Assert.Equal(expected, TorrentClient.IsMagnet(link));
    }
}
