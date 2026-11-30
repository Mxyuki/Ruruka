using System.Diagnostics;

namespace Ruruka.Desktop.Library;

/// <summary>
/// Tells when videos or folders appear, vanish or are renamed in the library, as one signal per burst. Windows raises
/// the changes, so nothing runs while the folder is quiet. Writes into a file are ignored: a download in progress
/// would otherwise signal all the time.
/// </summary>
internal sealed class LibraryWatcher(Action onChanged, TimeSpan quietDelay, TimeSpan longestDelay) : IDisposable
{
    // Large enough for a season copied at once; past it, Windows reports an overflow, which counts as a change.
    private const int BufferBytes = 32 * 1024;

    private readonly object _gate = new();
    private readonly List<FileSystemWatcher> _watchers = [];
    private readonly Stopwatch _sinceFirstChange = new();
    private System.Threading.Timer? _timer;
    private string? _root;
    private bool _isDisposed;

    /// <summary>Watches <paramref name="root"/> instead of the previous folder; calling it again with the same one costs nothing.</summary>
    public void Watch(string? root)
    {
        lock (_gate)
        {
            if (_isDisposed || string.Equals(root, _root, StringComparison.OrdinalIgnoreCase)) return;
            StopWatching();
            if (string.IsNullOrWhiteSpace(root) || !Directory.Exists(root)) return;
            try
            {
                // <-- Deux veilleurs : un dossier compte quel que soit son nom, un fichier seulement s'il s'agit d'une vidéo -->
                _watchers.Add(Create(root, NotifyFilters.DirectoryName, _ => true));
                _watchers.Add(Create(root, NotifyFilters.FileName, IsVideoChange));
                _root = root;
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException)
            {
                // Some network drives can't be watched; opening a page still rescans them.
                Debug.WriteLine($"[library] not watched: {error.Message}");
                StopWatching();
            }
        }
    }

    public void Dispose()
    {
        lock (_gate)
        {
            _isDisposed = true;
            StopWatching();
            _timer?.Dispose();
            _timer = null;
        }
    }

    private static bool IsVideoChange(FileSystemEventArgs change) =>
        LibraryScanner.IsVideo(change.FullPath) || (change is RenamedEventArgs renamed && LibraryScanner.IsVideo(renamed.OldFullPath));

    private FileSystemWatcher Create(string root, NotifyFilters filter, Func<FileSystemEventArgs, bool> isRelevant)
    {
        var watcher = new FileSystemWatcher(root)
        {
            IncludeSubdirectories = true,
            NotifyFilter = filter,
            InternalBufferSize = BufferBytes,
        };
        void Handle(object sender, FileSystemEventArgs change)
        {
            if (isRelevant(change)) Schedule();
        }
        watcher.Created += Handle;
        watcher.Deleted += Handle;
        watcher.Renamed += (sender, change) => Handle(sender, change);
        watcher.Error += (_, error) => Recover(error.GetException());
        watcher.EnableRaisingEvents = true;
        return watcher;
    }

    // <-- Après une erreur (trop de changements d'un coup, disque débranché), la prochaine lecture de la bibliothèque relance la surveillance -->
    private void Recover(Exception error)
    {
        Debug.WriteLine($"[library] watch interrupted: {error.Message}");
        lock (_gate) StopWatching();
        Schedule();
    }

    // Each change pushes the signal back, but a long stream of them can't hold it for ever.
    private void Schedule()
    {
        lock (_gate)
        {
            if (_isDisposed) return;
            if (!_sinceFirstChange.IsRunning) _sinceFirstChange.Restart();
            var remaining = longestDelay - _sinceFirstChange.Elapsed;
            var delay = remaining < quietDelay ? remaining : quietDelay;
            _timer ??= new System.Threading.Timer(_ => Signal());
            _timer.Change(delay > TimeSpan.Zero ? delay : TimeSpan.Zero, Timeout.InfiniteTimeSpan);
        }
    }

    private void Signal()
    {
        lock (_gate)
        {
            if (_isDisposed) return;
            _sinceFirstChange.Reset();
        }
        onChanged();
    }

    private void StopWatching()
    {
        foreach (var watcher in _watchers) watcher.Dispose();
        _watchers.Clear();
        _root = null;
    }
}
