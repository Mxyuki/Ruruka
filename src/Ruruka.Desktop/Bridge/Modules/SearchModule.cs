using Ruruka.Desktop.Search;

namespace Ruruka.Desktop.Bridge.Modules;

/// <param name="Titles">The anime's titles, so their numbers aren't read as episodes.</param>
public sealed record SearchPageRequest(string Url, IReadOnlyList<string> Titles);

/// <param name="FolderName">Folder of the library to save in, created if needed; null leaves the choice to the torrent program.</param>
public sealed record MagnetsRequest(IReadOnlyList<string> Magnets, string? FolderName);

internal sealed class SearchModule(SearchSiteClient site, TorrentClient torrents) : IBridgeModule
{
    public void Register(BridgeRouter router)
    {
        router.Register<SearchPageRequest, ReleasePage>("search.getPage", request => site.GetPageAsync(request.Url, request.Titles));
        router.Register<MagnetsRequest, bool>("search.openMagnets", request => torrents.SendAsync(request.Magnets, request.FolderName));
    }
}
