using Ruruka.Desktop.Windowing;

namespace Ruruka.Desktop.Tests;

public class RurukaLinkTests
{
    [Theory]
    [InlineData("ruruka://media/123", "/media/123")]
    [InlineData("ruruka://media/123/", "/media/123")]
    [InlineData("RURUKA://MEDIA/123", "/media/123")]
    [InlineData("ruruka://open/?path=%2Fuser%2FL%C3%A9a", "/user/Léa")]
    [InlineData("ruruka://open?path=%2Fsearch%2Fmanga%3Fq%3Dprecure%26genre%3DAction", "/search/manga?q=precure&genre=Action")]
    [InlineData("ruruka://open/?path=%2Fcalendar/", "/calendar")]
    public void LinkGivesTheAppPath(string link, string expected)
    {
        Assert.Equal(expected, RurukaLink.Find(["--startup", link]));
    }

    [Theory]
    [InlineData("ruruka://media/abc")]
    [InlineData("ruruka://media/123/extra")]
    [InlineData("ruruka://media/123?x=1")]
    [InlineData("ruruka://media/1234567890")]
    [InlineData("ruruka://settings")]
    [InlineData("ruruka://open/?path=calendar")]
    [InlineData("ruruka://open/?path=%2F%2Fexample.com")]
    [InlineData("ruruka://open/?path=%2Fsearch%0A")]
    [InlineData("ruruka://open/?path=%2Fa%5Cb")]
    [InlineData("ruruka://open/?path=%2Fa&other=1")]
    [InlineData("https://anilist.co/anime/123")]
    [InlineData("--startup")]
    public void AnythingElseIsIgnored(string argument)
    {
        Assert.Null(RurukaLink.Find([argument]));
    }

    [Fact]
    public void LongPathsAreIgnored()
    {
        Assert.False(RurukaLink.IsAppPath("/" + new string('a', 3000)));
    }

    [Fact]
    public void CommandQuotesThePathAndTheLink()
    {
        Assert.Equal("\"C:\\Program Files\\Ruruka\\Ruruka.exe\" \"%1\"", RurukaLink.CommandFor(@"C:\Program Files\Ruruka\Ruruka.exe"));
    }
}
