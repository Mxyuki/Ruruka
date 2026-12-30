using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using Ruruka.Desktop.Bridge;
using Ruruka.Desktop.Settings;
using Ruruka.Desktop.Updates;

namespace Ruruka.Desktop.Search;

/// <summary>
/// Reads the results pages of the search site chosen in Settings. The site refuses requests from other
/// pages (no CORS), so the UI asks the host, one page at a time.
/// </summary>
internal sealed class SearchSiteClient(SettingsStore settings)
{
    /// <summary>Each search reads up to a dozen pages, so their number stays small.</summary>
    public const int MaxSearches = 6;

    private const int MaxPageBytes = 5 * 1024 * 1024;

    // One request at a time with a short gap: reading every page of a search must stay lighter than a person clicking around.
    private static readonly TimeSpan MinRequestGap = TimeSpan.FromMilliseconds(250);

    private static readonly HttpClient Http = CreateClient();
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly Stopwatch _sinceLastRequest = new();

    public async Task<ReleasePage> GetPageAsync(string url, IReadOnlyList<string> titles)
    {
        if (SiteAddress.Parse(settings.Current.SearchSiteUrl) is not { } site) throw new BridgeException("Indique un site de recherche dans les réglages.");
        if (!IsOnSite(url, site)) throw new BridgeException("Cette recherche ne vise pas ton site de recherche.");
        var html = await GetHtmlAsync(url);
        return ReleasePageReader.Read(html, site, titles) ?? throw new BridgeException("Ruruka ne sait pas lire les résultats de ce site.");
    }

    internal static bool IsOnSite(string url, Uri site) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri)
        && Uri.Compare(uri, site, UriComponents.SchemeAndServer, UriFormat.UriEscaped, StringComparison.OrdinalIgnoreCase) == 0;

    private async Task<string> GetHtmlAsync(string url)
    {
        await _gate.WaitAsync();
        try
        {
            var wait = MinRequestGap - _sinceLastRequest.Elapsed;
            if (_sinceLastRequest.IsRunning && wait > TimeSpan.Zero) await Task.Delay(wait);
            using var response = await Http.GetAsync(url);
            if (response.StatusCode == HttpStatusCode.TooManyRequests) throw new BridgeException("Ton site de recherche demande de ralentir, réessaie dans un instant.");
            if (!response.IsSuccessStatusCode) throw new BridgeException($"Ton site de recherche a refusé la demande ({(int)response.StatusCode}).");
            return await response.Content.ReadAsStringAsync();
        }
        catch (HttpRequestException)
        {
            throw new BridgeException("Ton site de recherche ne répond pas.");
        }
        catch (TaskCanceledException)
        {
            throw new BridgeException("Ton site de recherche met trop de temps à répondre.");
        }
        finally
        {
            _sinceLastRequest.Restart();
            _gate.Release();
        }
    }

    // The site may answer compressed even when it wasn't asked to.
    private static HttpClient CreateClient()
    {
        var handler = new HttpClientHandler { AutomaticDecompression = DecompressionMethods.All };
        var client = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(15), MaxResponseContentBufferSize = MaxPageBytes };
        client.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("Ruruka", UpdateService.CurrentVersion.ToString(3)));
        return client;
    }
}
