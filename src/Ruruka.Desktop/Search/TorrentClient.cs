using System.ComponentModel;
using System.Diagnostics;
using System.Text.RegularExpressions;
using Ruruka.Desktop.Bridge;
using Ruruka.Desktop.Library;
using Ruruka.Desktop.Settings;

namespace Ruruka.Desktop.Search;

/// <summary>Hands magnet links to the torrent program Windows opens them with; Ruruka downloads nothing itself.</summary>
internal sealed partial class TorrentClient(SettingsStore settings)
{
    /// <summary>Past this, one window per link would swamp the desktop.</summary>
    private const int MaxWindows = 50;

    // Torrent programs start a short-lived process per link and drop some when they all come at once.
    private static readonly TimeSpan LinkGap = TimeSpan.FromMilliseconds(200);

    /// <summary>
    /// Sends the links, to be saved in <paramref name="folderName"/> of the library when the program lets Ruruka choose
    /// the folder. Returns whether it did.
    /// </summary>
    public async Task<bool> SendAsync(IReadOnlyList<string> magnets, string? folderName)
    {
        if (magnets.Count == 0 || !magnets.All(IsMagnet)) throw new BridgeException("Lien magnet invalide.");
        if (folderName is not null && QBittorrent.FindForMagnets() is { } qBittorrent)
        {
            var folder = LibraryFolderPath.Resolve(settings.Current.LibraryRoot, folderName);
            await qBittorrent.DownloadAsync(magnets, folder);
            return true;
        }
        await OpenEachAsync(magnets);
        return false;
    }

    internal static bool IsMagnet(string link) => Magnet().IsMatch(link);

    private static async Task OpenEachAsync(IReadOnlyList<string> magnets)
    {
        if (magnets.Count > MaxWindows) throw new BridgeException($"{magnets.Count} liens ouvriraient autant de fenêtres : copie-les et colle-les d'un coup dans ton logiciel torrent.");
        foreach (var magnet in magnets)
        {
            try
            {
                Process.Start(new ProcessStartInfo(magnet) { UseShellExecute = true })?.Dispose();
            }
            catch (Win32Exception)
            {
                throw new BridgeException("Aucun programme n'ouvre les liens magnet sur ce PC. Active-les dans les options de ton logiciel torrent, ou copie les liens et colle-les dedans.");
            }
            await Task.Delay(LinkGap);
        }
    }

    [GeneratedRegex(@"^magnet:\?xt=urn:btih:(?:[0-9a-fA-F]{40}|[A-Za-z2-7]{32})(?:&[^\s""<>]*)?\z")]
    private static partial Regex Magnet();
}
