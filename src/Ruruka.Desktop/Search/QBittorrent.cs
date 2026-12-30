using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using Ruruka.Desktop.Bridge;

namespace Ruruka.Desktop.Search;

/// <summary>
/// A magnet link can't say where to save. qBittorrent's command line can, and it passes the links on to the window
/// already open, so a whole pack lands in one folder without a question per episode.
/// </summary>
internal sealed partial class QBittorrent(string executable)
{
    // Windows refuses command lines past 32 767 characters, and a magnet link takes several hundred.
    internal const int MaxLinksLength = 30_000;
    private const int ExecutableOfAssociation = 2;
    private const int MaxPathLength = 1024;

    private static readonly TimeSpan CommandGap = TimeSpan.FromMilliseconds(500);

    /// <summary>qBittorrent when it is the program this PC opens magnet links with, else null.</summary>
    public static QBittorrent? FindForMagnets()
    {
        var buffer = new char[MaxPathLength];
        var length = (uint)buffer.Length;
        if (AssocQueryString(0, ExecutableOfAssociation, "magnet", "open", buffer, ref length) != 0) return null;
        var executable = new string(buffer).TrimEnd('\0');
        return Path.GetFileName(executable).Equals("qbittorrent.exe", StringComparison.OrdinalIgnoreCase) ? new QBittorrent(executable) : null;
    }

    public async Task DownloadAsync(IReadOnlyList<string> magnets, string folder)
    {
        // <-- qBittorrent ne crée le dossier qu'au premier octet reçu : on le crée ici, sauf pour un lien seul, dont la fenêtre peut être refusée -->
        if (magnets.Count > 1) CreateFolder(folder);
        foreach (var arguments in ArgumentsFor(magnets, folder))
        {
            Start(arguments);
            await Task.Delay(CommandGap);
        }
    }

    /// <summary>One command line, or several when the links don't fit in one. A link sent alone keeps qBittorrent's own window.</summary>
    internal static IEnumerable<IReadOnlyList<string>> ArgumentsFor(IReadOnlyList<string> magnets, string folder)
    {
        string[] options = magnets.Count > 1 ? [$"--save-path={folder}", "--skip-dialog=true"] : [$"--save-path={folder}"];
        var links = new List<string>();
        var length = 0;
        foreach (var magnet in magnets)
        {
            if (links.Count > 0 && length + magnet.Length > MaxLinksLength)
            {
                yield return [.. options, .. links];
                links.Clear();
                length = 0;
            }
            links.Add(magnet);
            length += magnet.Length + 1;
        }
        yield return [.. options, .. links];
    }

    private static void CreateFolder(string folder)
    {
        try
        {
            Directory.CreateDirectory(folder);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            throw new BridgeException($"Impossible de créer le dossier « {folder} » : {error.Message}");
        }
    }

    private void Start(IReadOnlyList<string> arguments)
    {
        try
        {
            Process.Start(new ProcessStartInfo(executable, arguments) { WorkingDirectory = Path.GetDirectoryName(executable) })?.Dispose();
        }
        catch (Win32Exception error)
        {
            throw new BridgeException($"qBittorrent n'a pas pu s'ouvrir : {error.Message}");
        }
    }

    [LibraryImport("shlwapi.dll", EntryPoint = "AssocQueryStringW", StringMarshalling = StringMarshalling.Utf16)]
    private static partial int AssocQueryString(uint flags, int kind, string association, string verb, [Out] char[] output, ref uint length);
}
