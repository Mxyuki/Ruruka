using Ruruka.Desktop.Bridge;

namespace Ruruka.Desktop.Library;

internal static class LibraryFolderPath
{
    /// <summary>Where a folder of the library is, or will be, from its name (<see cref="LibraryFolder.Name"/>).</summary>
    public static string Resolve(string? root, string folderName)
    {
        if (string.IsNullOrWhiteSpace(root) || !Directory.Exists(root)) throw new BridgeException("Ton dossier d'anime est introuvable : vérifie-le dans les réglages.");
        var parts = folderName.Split('/');
        if (!parts.All(IsFolderName)) throw new BridgeException($"« {folderName} » ne peut pas être un nom de dossier.");
        return Path.Combine([Path.GetFullPath(root), .. parts]);
    }

    // Windows drops final dots and spaces, which also rules out "..", the way out of the library.
    private static bool IsFolderName(string name) =>
        name.Length > 0 && !name.EndsWith('.') && !name.EndsWith(' ') && name.IndexOfAny(Path.GetInvalidFileNameChars()) < 0;
}
