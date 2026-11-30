using System.Text.Json;

namespace Ruruka.Desktop.Player;

/// <summary>The two things <see cref="PlaybackMemory"/> asks of mpv.</summary>
internal interface IMpvControl
{
    Task<JsonElement?> GetPropertyAsync(string name);

    Task<bool> RunAsync(params object[] command);
}

/// <summary>
/// Follows one player window's volume and subtitles: puts the anime's saved subtitle back on each episode, and saves
/// only what changes afterwards, so an episode that lacks the saved track doesn't make it forgotten.
/// </summary>
internal sealed class PlaybackMemory(PlaybackPreferenceStore store, IMpvControl player)
{
    private readonly object _gate = new();
    private int _mediaId;
    private int _episodeVersion;
    private int _volumePercent;
    private int? _unsavedVolumePercent;

    // The subtitle in use once the saved one is back; null until then, while mpv still picks its own.
    private SubtitleChoice? _subtitle;

    /// <summary>A new episode starts at <paramref name="volumePercent"/>; what the previous one left unsaved is written first.</summary>
    public void StartEpisode(int mediaId, int volumePercent)
    {
        lock (_gate)
        {
            Save();
            _mediaId = mediaId;
            _episodeVersion++;
            _volumePercent = volumePercent;
            _unsavedVolumePercent = null;
            _subtitle = null;
        }
    }

    /// <summary>Notes a volume reported by mpv; it is written by the next <see cref="Save"/>, not at each step of a slider.</summary>
    public void RecordVolume(double volume)
    {
        var volumePercent = (int)Math.Round(volume);
        lock (_gate)
        {
            if (volumePercent == _volumePercent) return;
            _volumePercent = volumePercent;
            _unsavedVolumePercent = volumePercent;
        }
    }

    /// <summary>Writes the changed volume, if any. A refused write is tried again next time.</summary>
    public void Save()
    {
        lock (_gate)
        {
            if (_unsavedVolumePercent is not { } volumePercent) return;
            if (store.TryUpdate(_mediaId, saved => saved with { VolumePercent = volumePercent })) _unsavedVolumePercent = null;
        }
    }

    /// <summary>Call once the episode plays, when its tracks are all listed.</summary>
    public async Task RestoreSubtitleAsync()
    {
        var (mediaId, version) = Episode();
        var tracks = await ReadTracksAsync();
        if (tracks is null || !IsCurrent(version)) return;

        if (store.Load(mediaId).Subtitle is { } saved && TrackToSelect(saved, tracks) is { } trackId)
        {
            await player.RunAsync("set_property", "sid", trackId);
            tracks = await ReadTracksAsync();
            if (tracks is null) return;
        }

        lock (_gate)
        {
            if (version == _episodeVersion) _subtitle = SubtitleMemory.Describe(tracks);
        }
    }

    /// <summary>Call when mpv reports another subtitle track.</summary>
    public async Task RecordSubtitleAsync()
    {
        var (mediaId, version) = Episode();
        var tracks = await ReadTracksAsync();
        if (tracks is null) return;

        var choice = SubtitleMemory.Describe(tracks);
        lock (_gate)
        {
            if (version != _episodeVersion || _subtitle is null || choice == _subtitle) return;
            _subtitle = choice;
            store.TryUpdate(mediaId, saved => saved with { Subtitle = choice });
        }
    }

    // <-- Le « sid » à demander à mpv, ou null quand il n'y a rien à changer : la piste manque ou elle est déjà choisie -->
    private static object? TrackToSelect(SubtitleChoice saved, IReadOnlyList<SubtitleTrack> tracks)
    {
        if (saved.IsOff) return tracks.Any(track => track.IsSelected) ? "no" : null;
        return SubtitleMemory.Find(saved, tracks) is { IsSelected: false } match ? match.Id : null;
    }

    // <-- Un fichier en train de se fermer n'a plus aucune piste : ce n'est pas quelqu'un qui coupe les sous-titres -->
    private async Task<IReadOnlyList<SubtitleTrack>?> ReadTracksAsync()
    {
        if (await player.GetPropertyAsync("track-list") is not { ValueKind: JsonValueKind.Array } list || list.GetArrayLength() == 0) return null;
        return SubtitleMemory.ReadTracks(list);
    }

    private (int MediaId, int Version) Episode()
    {
        lock (_gate) return (_mediaId, _episodeVersion);
    }

    private bool IsCurrent(int version)
    {
        lock (_gate) return version == _episodeVersion;
    }
}
