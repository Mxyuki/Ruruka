using System.Diagnostics;

namespace Ruruka.Desktop.Player;

/// <summary>What the person chose on the last episode of an anime; a null value was never changed, so the default applies.</summary>
public sealed record PlaybackPreference(int? VolumePercent = null, SubtitleChoice? Subtitle = null);

/// <summary>Keeps one small file per AniList anime, read when an episode starts and written when a choice changes.</summary>
public sealed class PlaybackPreferenceStore(string folder)
{
    private readonly object _gate = new();

    public PlaybackPreference Load(int mediaId)
    {
        lock (_gate)
        {
            try
            {
                return JsonDefaults.ReadFile(FileFor(mediaId), new PlaybackPreference());
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException)
            {
                Debug.WriteLine($"[preferences] not read: {error.Message}");
                return new PlaybackPreference();
            }
        }
    }

    /// <summary>Applies <paramref name="change"/> to the anime's file; false when Windows refused to write it.</summary>
    public bool TryUpdate(int mediaId, Func<PlaybackPreference, PlaybackPreference> change)
    {
        lock (_gate)
        {
            try
            {
                Directory.CreateDirectory(folder);
                JsonDefaults.WriteFile(FileFor(mediaId), change(Load(mediaId)));
                return true;
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException)
            {
                Debug.WriteLine($"[preferences] not saved: {error.Message}");
                return false;
            }
        }
    }

    private string FileFor(int mediaId) => Path.Combine(folder, $"{mediaId}.json");
}
