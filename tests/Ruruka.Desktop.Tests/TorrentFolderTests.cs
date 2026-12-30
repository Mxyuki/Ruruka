using Ruruka.Desktop.Bridge;
using Ruruka.Desktop.Library;
using Ruruka.Desktop.Search;

namespace Ruruka.Desktop.Tests;

public sealed class TorrentFolderTests : IDisposable
{
    private const string Folder = @"E:\Anime\Sousou no Frieren";

    private readonly string _root = Directory.CreateTempSubdirectory("ruruka-library-").FullName;

    public void Dispose() => Directory.Delete(_root, recursive: true);

    [Fact]
    public void APack_GoesToItsFolderWithoutAWindowPerEpisode()
    {
        var arguments = Assert.Single(QBittorrent.ArgumentsFor(["magnet:1", "magnet:2"], Folder));

        Assert.Equal([$"--save-path={Folder}", "--skip-dialog=true", "magnet:1", "magnet:2"], arguments);
    }

    [Fact]
    public void ALinkAlone_KeepsTheWindowOfTheProgram()
    {
        var arguments = Assert.Single(QBittorrent.ArgumentsFor(["magnet:1"], Folder));

        Assert.Equal([$"--save-path={Folder}", "magnet:1"], arguments);
    }

    [Fact]
    public void ALongPack_IsSplitWithoutLosingALink()
    {
        var magnets = Enumerable.Range(1, 200).Select(number => $"magnet:{number}".PadRight(500, 'x')).ToList();

        var commands = QBittorrent.ArgumentsFor(magnets, Folder).ToList();

        Assert.True(commands.Count > 1);
        Assert.All(commands, command => Assert.Equal([$"--save-path={Folder}", "--skip-dialog=true"], command.Take(2)));
        Assert.All(commands, command => Assert.True(command.Sum(argument => argument.Length + 1) <= QBittorrent.MaxLinksLength + 500));
        Assert.Equal(magnets, commands.SelectMany(command => command.Skip(2)));
    }

    [Theory]
    [InlineData("Sousou no Frieren", "Sousou no Frieren")]
    [InlineData("Nanoha/StrikerS", @"Nanoha\StrikerS")]
    public void AFolderName_IsFoundUnderTheLibrary(string folderName, string expected)
    {
        Assert.Equal(Path.Combine(_root, expected), LibraryFolderPath.Resolve(_root, folderName));
    }

    [Theory]
    [InlineData("")]
    [InlineData("..")]
    [InlineData("../Windows")]
    [InlineData(@"C:\Windows")]
    [InlineData("Re:Zero")]
    [InlineData("Frieren.")]
    [InlineData("Frieren/")]
    public void AnythingElse_IsRefused(string folderName)
    {
        Assert.Throws<BridgeException>(() => LibraryFolderPath.Resolve(_root, folderName));
    }

    [Fact]
    public void WithoutALibrary_NothingIsCreated()
    {
        Assert.Throws<BridgeException>(() => LibraryFolderPath.Resolve(null, "Frieren"));
        Assert.Throws<BridgeException>(() => LibraryFolderPath.Resolve(Path.Combine(_root, "absent"), "Frieren"));
    }
}
