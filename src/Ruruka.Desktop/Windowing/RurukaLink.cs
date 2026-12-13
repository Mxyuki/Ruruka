using System.Diagnostics;
using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.Win32;
using Ruruka.Desktop.Discord;

namespace Ruruka.Desktop.Windowing;

/// <summary>
/// The ruruka:// links of shared pages and of the Discord button, registered with Windows and handed to the running app,
/// and the protocol Discord opens to start Ruruka for an accepted invitation.
/// </summary>
internal static partial class RurukaLink
{
    private const string ProtocolKeyPath = @"Software\Classes\ruruka";
    private const string DiscordProtocolKeyPath = @"Software\Classes\discord-" + DiscordPresence.ApplicationId;
    private const int MaxPathLength = 2048;

    /// <summary>
    /// The in-app path of a link in the arguments Windows passes: <c>ruruka://media/{id}</c> or <c>ruruka://open/?path={encoded path}</c>.
    /// Anything else is ignored, since any website can open such a link; the UI then checks the path against its own pages.
    /// </summary>
    public static string? Find(IEnumerable<string> arguments)
    {
        foreach (var argument in arguments)
        {
            var media = MediaPattern().Match(argument);
            if (media.Success) return $"/media/{media.Groups[1].Value}";
            var open = OpenPattern().Match(argument);
            if (open.Success && Unescape(open.Groups[1].Value) is { } path && IsAppPath(path)) return path;
        }
        return null;
    }

    private static string? Unescape(string encodedPath)
    {
        try
        {
            return Uri.UnescapeDataString(encodedPath);
        }
        catch (UriFormatException)
        {
            return null;
        }
    }

    // <-- Un chemin d'app commence par un seul « / » et ne contient aucun caractère de contrôle -->
    internal static bool IsAppPath(string path) =>
        path.Length <= MaxPathLength
        && path.StartsWith('/')
        && !path.StartsWith("//", StringComparison.Ordinal)
        && !path.Any(character => char.IsControl(character) || character == '\\');

    // <-- Écrit à chaque lancement pour suivre l'exe s'il change de dossier ; HKCU ne demande aucun droit admin -->
    public static void Register()
    {
        var executablePath = Environment.ProcessPath!;
        try
        {
            RegisterProtocol(ProtocolKeyPath, executablePath);
            RegisterProtocol(DiscordProtocolKeyPath, executablePath);
        }
        catch (Exception error) when (error is UnauthorizedAccessException or System.Security.SecurityException or IOException)
        {
            Debug.WriteLine($"[link] protocol not registered: {error.Message}");
        }
    }

    private static void RegisterProtocol(string keyPath, string executablePath)
    {
        using var protocolKey = Registry.CurrentUser.CreateSubKey(keyPath, writable: true);
        protocolKey.SetValue("", "URL:Ruruka");
        protocolKey.SetValue("URL Protocol", "");
        using var iconKey = protocolKey.CreateSubKey("DefaultIcon", writable: true);
        iconKey.SetValue("", $"\"{executablePath}\",0");
        using var commandKey = protocolKey.CreateSubKey(@"shell\open\command", writable: true);
        commandKey.SetValue("", CommandFor(executablePath));
    }

    /// <summary>A second Ruruka started by a link leaves the path for the running one, then quits.</summary>
    public static void LeaveForRunningInstance(string path)
    {
        try
        {
            File.WriteAllText(AppPaths.PendingLinkFile, path);
        }
        catch (Exception error) when (error is UnauthorizedAccessException or IOException)
        {
            Debug.WriteLine($"[link] not handed over: {error.Message}");
        }
    }

    /// <summary>The path left by a second Ruruka, if any; it goes through the same checks as a link.</summary>
    public static string? TakeLeftByOtherInstance()
    {
        try
        {
            if (!File.Exists(AppPaths.PendingLinkFile)) return null;
            var path = File.ReadAllText(AppPaths.PendingLinkFile);
            File.Delete(AppPaths.PendingLinkFile);
            return IsAppPath(path) ? path : null;
        }
        catch (Exception error) when (error is UnauthorizedAccessException or IOException)
        {
            Debug.WriteLine($"[link] not read: {error.Message}");
            return null;
        }
    }

    internal static string CommandFor(string executablePath) => $"\"{executablePath}\" \"%1\"";

    [GeneratedRegex(@"^ruruka://media/(\d{1,9})/?$", RegexOptions.IgnoreCase)]
    private static partial Regex MediaPattern();

    [GeneratedRegex(@"^ruruka://open/?\?path=([^&#\s/]+)/?$", RegexOptions.IgnoreCase)]
    private static partial Regex OpenPattern();
}
