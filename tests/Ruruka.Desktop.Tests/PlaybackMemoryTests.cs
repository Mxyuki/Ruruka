using System.Text.Json;
using Ruruka.Desktop.Player;

namespace Ruruka.Desktop.Tests;

public sealed class PlaybackMemoryTests : IDisposable
{
    private const int MediaId = 42;

    private readonly string _folder = Path.Combine(Path.GetTempPath(), $"ruruka-preferences-{Guid.NewGuid():N}");
    private readonly PlaybackPreferenceStore _store;

    public PlaybackMemoryTests() => _store = new PlaybackPreferenceStore(_folder);

    public void Dispose()
    {
        if (Directory.Exists(_folder)) Directory.Delete(_folder, recursive: true);
    }

    [Fact]
    public void Save_KeepsOnlyAVolumeThatChanged()
    {
        var memory = new PlaybackMemory(_store, new FakePlayer());
        memory.StartEpisode(MediaId, 80);

        memory.RecordVolume(80);
        memory.Save();
        Assert.Null(_store.Load(MediaId).VolumePercent);

        memory.RecordVolume(54.6);
        memory.Save();
        Assert.Equal(55, _store.Load(MediaId).VolumePercent);
    }

    [Fact]
    public void StartEpisode_WritesTheVolumeLeftByThePreviousOne()
    {
        var memory = new PlaybackMemory(_store, new FakePlayer());
        memory.StartEpisode(MediaId, 100);
        memory.RecordVolume(40);

        memory.StartEpisode(7, 100);

        Assert.Equal(40, _store.Load(MediaId).VolumePercent);
        Assert.Null(_store.Load(7).VolumePercent);
    }

    [Fact]
    public async Task RestoreSubtitle_SelectsTheSavedTrackInTheNextEpisode()
    {
        _store.TryUpdate(MediaId, saved => saved with { Subtitle = new SubtitleChoice(false, "fre", "Complet", false, 1, 2) });
        var player = new FakePlayer(new Track(1, "eng", "Full", IsSelected: true), new Track(2, "fra", "Complet"));
        var memory = new PlaybackMemory(_store, player);
        memory.StartEpisode(MediaId, 100);

        await memory.RestoreSubtitleAsync();

        Assert.Equal(2, player.SelectedId);
    }

    [Fact]
    public async Task RestoreSubtitle_KeepsTheDefaultAndTheChoiceWhenTheTrackIsMissing()
    {
        var choice = new SubtitleChoice(false, "spa", "Latino", false, 0, 1);
        _store.TryUpdate(MediaId, saved => saved with { Subtitle = choice });
        var player = new FakePlayer(new Track(1, "eng", "Full", IsSelected: true));
        var memory = new PlaybackMemory(_store, player);
        memory.StartEpisode(MediaId, 100);

        await memory.RestoreSubtitleAsync();
        await memory.RecordSubtitleAsync();

        Assert.Equal(1, player.SelectedId);
        Assert.Equal(choice, _store.Load(MediaId).Subtitle);
    }

    [Fact]
    public async Task RecordSubtitle_SavesWhatThePersonPicksIncludingNone()
    {
        var player = new FakePlayer(new Track(1, "eng", "Full", IsSelected: true), new Track(2, "fre", "Complet"));
        var memory = new PlaybackMemory(_store, player);
        memory.StartEpisode(MediaId, 100);
        await memory.RestoreSubtitleAsync();

        player.SelectedId = 2;
        await memory.RecordSubtitleAsync();
        Assert.Equal("Complet", _store.Load(MediaId).Subtitle?.Title);

        player.SelectedId = null;
        await memory.RecordSubtitleAsync();
        Assert.True(_store.Load(MediaId).Subtitle?.IsOff);
    }

    [Fact]
    public async Task RecordSubtitle_IgnoresAFileThatIsClosing()
    {
        var player = new FakePlayer(new Track(1, "eng", "Full", IsSelected: true));
        var memory = new PlaybackMemory(_store, player);
        memory.StartEpisode(MediaId, 100);
        await memory.RestoreSubtitleAsync();

        player.Tracks.Clear();
        await memory.RecordSubtitleAsync();

        Assert.Null(_store.Load(MediaId).Subtitle);
    }

    [Theory]
    // Same name, whatever the language code or the track number.
    [InlineData("fre", "Dialogues", 0, 2, 3)]
    // Renamed tracks: the same rank among as many tracks of the language.
    [InlineData("fre", "Autre groupe", 1, 2, 3)]
    // Another count of that language and no matching name: nothing is sure.
    [InlineData("fre", "Autre groupe", 1, 3, null)]
    // The only track of the language.
    [InlineData("en", "Whatever", 0, 4, 1)]
    // A language the file doesn't have.
    [InlineData("de", "Dialogues", 0, 1, null)]
    public void Find_MatchesByNameThenLanguage(string language, string title, int rank, int count, int? expectedId)
    {
        SubtitleTrack[] tracks = [new(1, "eng", "Full", false, true), new(2, "fra", "Signes", false, false), new(3, "fra", "Dialogues", false, false)];

        var found = SubtitleMemory.Find(new SubtitleChoice(false, language, title, false, rank, count), tracks);

        Assert.Equal(expectedId, found?.Id);
    }

    [Fact]
    public void Find_FollowsAnExternalFileNamedAfterEachEpisode()
    {
        SubtitleTrack[] tracks = [new(1, null, "Show - 03.signs.ass", true, false), new(2, null, "Show - 03.fr.ass", true, false)];

        var found = SubtitleMemory.Find(new SubtitleChoice(false, null, "Show - 02.fr.ass", true, 1, 2), tracks);

        Assert.Equal(2, found?.Id);
    }

    private sealed record Track(int Id, string? Language, string? Title, bool IsSelected = false);

    private sealed class FakePlayer : IMpvControl
    {
        public FakePlayer(params Track[] tracks)
        {
            Tracks = [.. tracks];
            SelectedId = tracks.FirstOrDefault(track => track.IsSelected)?.Id;
        }

        public List<Track> Tracks { get; }

        public int? SelectedId { get; set; }

        public Task<JsonElement?> GetPropertyAsync(string name)
        {
            var list = Tracks.Select(track => new { type = "sub", id = track.Id, lang = track.Language, title = track.Title, selected = track.Id == SelectedId });
            return Task.FromResult<JsonElement?>(JsonSerializer.SerializeToElement(list));
        }

        public Task<bool> RunAsync(params object[] command)
        {
            SelectedId = command[2] as int?;
            return Task.FromResult(true);
        }
    }
}
