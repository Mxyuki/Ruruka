using Ruruka.Desktop.Library;

namespace Ruruka.Desktop.Tests;

public sealed class LibraryWatcherTests : IDisposable
{
    private static readonly TimeSpan QuietDelay = TimeSpan.FromMilliseconds(300);
    private static readonly TimeSpan LongestDelay = TimeSpan.FromSeconds(3);

    private readonly string _root = Directory.CreateTempSubdirectory("ruruka-watch-").FullName;
    private readonly SemaphoreSlim _signals = new(0);
    private readonly LibraryWatcher _watcher;

    public LibraryWatcherTests()
    {
        _watcher = new LibraryWatcher(() => _signals.Release(), QuietDelay, LongestDelay);
        _watcher.Watch(_root);
    }

    public void Dispose()
    {
        _watcher.Dispose();
        _signals.Dispose();
        Directory.Delete(_root, recursive: true);
    }

    [Fact]
    public async Task SeveralNewEpisodes_MakeOneSignal()
    {
        var show = Directory.CreateDirectory(Path.Combine(_root, "Show")).FullName;
        for (var episode = 1; episode <= 3; episode++) File.WriteAllText(Path.Combine(show, $"Show - 0{episode}.mkv"), "");

        Assert.True(await _signals.WaitAsync(LongestDelay * 2));
        Assert.False(await _signals.WaitAsync(QuietDelay * 3));
    }

    [Fact]
    public async Task FinishedDownload_SignalsWhenItIsRenamedToAVideo()
    {
        var partial = Path.Combine(_root, "Show - 01.mkv.part");
        File.WriteAllText(partial, "");
        Assert.False(await _signals.WaitAsync(QuietDelay * 3));

        File.Move(partial, Path.Combine(_root, "Show - 01.mkv"));

        Assert.True(await _signals.WaitAsync(LongestDelay * 2));
    }

    [Fact]
    public async Task OtherFilesAndGrowingVideos_StayQuiet()
    {
        var video = Path.Combine(_root, "Show - 01.mkv");
        File.WriteAllText(video, "");
        Assert.True(await _signals.WaitAsync(LongestDelay * 2));

        File.AppendAllText(video, "more bytes");
        File.WriteAllText(Path.Combine(_root, "notes.txt"), "");

        Assert.False(await _signals.WaitAsync(QuietDelay * 3));
    }
}
