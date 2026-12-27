using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;

namespace Ruruka.Desktop.Streaming;

/// <summary>Supplies the bytes of the streamed file, at most <paramref name="length"/> from <paramref name="offset"/>.</summary>
internal delegate Task<byte[]> ChunkReader(long offset, int length, CancellationToken cancellation);

/// <summary>
/// The HTTP address a friend's mpv reads the stream from. It listens on this PC only, and the
/// random token keeps other local programs out. Bytes come from a <see cref="ChunkReader"/>.
/// </summary>
internal sealed class LoopbackStreamServer : IDisposable
{
    private const int MaxHeaderBytes = 8 * 1024;
    private const int ChunkBytes = 256 * 1024;

    // A far host answers after 200 ms or more: chunks asked one by one would leave the link idle most of the time.
    private const int FirstChunksInFlight = 4;
    private const int MaxChunksInFlight = 16;
    private const int MinChunksInFlight = 2;
    private static readonly TimeSpan FastChunk = TimeSpan.FromSeconds(3);
    private static readonly TimeSpan SlowChunk = TimeSpan.FromSeconds(8);

    private static readonly TimeSpan FirstRetryDelay = TimeSpan.FromMilliseconds(250);
    private static readonly TimeSpan MaxRetryDelay = TimeSpan.FromSeconds(2);

    private readonly TcpListener _listener = new(IPAddress.Loopback, 0);
    private readonly CancellationTokenSource _closing = new();
    private readonly ChunkReader _readChunk;
    private readonly long _fileSize;
    private readonly string _path;
    private readonly string _expectedHost;

    public LoopbackStreamServer(ChunkReader readChunk, long fileSize, string extension)
    {
        _readChunk = readChunk;
        _fileSize = fileSize;
        _path = $"/{Convert.ToHexString(RandomNumberGenerator.GetBytes(32))}/video{extension}";
        _listener.Start();
        _expectedHost = $"127.0.0.1:{((IPEndPoint)_listener.LocalEndpoint).Port}";
        Url = $"http://{_expectedHost}{_path}";
        _ = AcceptAsync();
    }

    public string Url { get; }

    public void Dispose()
    {
        _closing.Cancel();
        _listener.Stop();
    }

    private async Task AcceptAsync()
    {
        try
        {
            while (!_closing.IsCancellationRequested)
            {
                var client = await _listener.AcceptTcpClientAsync(_closing.Token);
                _ = ServeAsync(client);
            }
        }
        catch (Exception error) when (error is OperationCanceledException or SocketException or ObjectDisposedException)
        {
            Debug.WriteLine($"[stream] listener stopped: {error.Message}");
        }
    }

    // <-- mpv rouvre une connexion à chaque saut : une requête par connexion suffit -->
    private async Task ServeAsync(TcpClient client)
    {
        using (client)
        {
            try
            {
                var stream = client.GetStream();
                var request = await ReadRequestAsync(stream);
                if (request is not null) await RespondAsync(client, stream, request);
            }
            catch (Exception error) when (error is IOException or OperationCanceledException or TimeoutException or SocketException or ObjectDisposedException)
            {
                Debug.WriteLine($"[stream] request ended: {error.Message}");
            }
        }
    }

    private async Task<StreamRequest?> ReadRequestAsync(NetworkStream stream)
    {
        var received = new byte[MaxHeaderBytes];
        var size = 0;
        while (size < received.Length)
        {
            var read = await stream.ReadAsync(received.AsMemory(size), _closing.Token);
            if (read == 0) return null;
            size += read;
            var text = Encoding.ASCII.GetString(received, 0, size);
            if (text.Contains("\r\n\r\n", StringComparison.Ordinal)) return StreamRequest.Parse(text);
        }
        return null;
    }

    private async Task RespondAsync(TcpClient client, NetworkStream stream, StreamRequest request)
    {
        var isAuthorized = request.Path == _path && request.Host == _expectedHost && request.Method is "GET" or "HEAD";
        if (!isAuthorized)
        {
            await WriteHeadAsync(stream, "404 Not Found", ["Content-Length: 0"]);
            return;
        }

        var range = new HttpByteRange(0, _fileSize - 1);
        var hasValidRange = request.Range is not null && HttpByteRange.TryParse(request.Range, _fileSize, out range);
        if (request.Range is not null && !hasValidRange)
        {
            await WriteHeadAsync(stream, "416 Range Not Satisfiable", [$"Content-Range: bytes */{_fileSize}", "Content-Length: 0"]);
            return;
        }

        var headers = new List<string>
        {
            "Accept-Ranges: bytes",
            "Content-Type: application/octet-stream",
            $"Content-Length: {range.Length.ToString(CultureInfo.InvariantCulture)}",
        };
        if (hasValidRange) headers.Add($"Content-Range: bytes {range.Start}-{range.End}/{_fileSize}");
        await WriteHeadAsync(stream, hasValidRange ? "206 Partial Content" : "200 OK", headers);
        if (request.Method == "GET") await CopyRangeAsync(client, stream, range);
    }

    // <-- Plusieurs morceaux d'avance, rendus dans l'ordre : si mpv cesse de lire, l'écriture attend et plus rien n'est demandé à l'hôte -->
    private async Task CopyRangeAsync(TcpClient client, NetworkStream stream, HttpByteRange range)
    {
        using var leaving = CancellationTokenSource.CreateLinkedTokenSource(_closing.Token);
        var inFlight = new Queue<Task<ReceivedChunk>>();
        var maxInFlight = FirstChunksInFlight;
        var cursor = range.Start;
        try
        {
            while (true)
            {
                while (inFlight.Count < maxInFlight && cursor <= range.End)
                {
                    var length = (int)Math.Min(ChunkBytes, range.End - cursor + 1);
                    inFlight.Enqueue(ReadUntilReceivedAsync(client, cursor, length, leaving.Token));
                    cursor += length;
                }
                if (!inFlight.TryDequeue(out var next)) return;
                var chunk = await next;
                await stream.WriteAsync(chunk.Bytes, _closing.Token);
                maxInFlight = AdaptToLink(maxInFlight, chunk.Elapsed);
            }
        }
        finally
        {
            await leaving.CancelAsync();
        }
    }

    // <-- Une connexion lente garde peu de morceaux en route, sinon un saut attendrait derrière tous ceux déjà demandés -->
    private static int AdaptToLink(int maxInFlight, TimeSpan elapsed)
    {
        if (elapsed < FastChunk) return Math.Min(MaxChunksInFlight, maxInFlight + 1);
        return elapsed > SlowChunk ? Math.Max(MinChunksInFlight, maxInFlight / 2) : maxInFlight;
    }

    // <-- mpv prend une réponse coupée pour la fin de l'épisode : un refus ou une coupure se retente tant qu'il attend -->
    private async Task<ReceivedChunk> ReadUntilReceivedAsync(TcpClient client, long offset, int length, CancellationToken cancellation)
    {
        var elapsed = Stopwatch.StartNew();
        for (var delay = FirstRetryDelay; ; delay = delay * 2 < MaxRetryDelay ? delay * 2 : MaxRetryDelay)
        {
            var bytes = await TryReadAsync(offset, length, cancellation);
            if (bytes.Length == length) return new ReceivedChunk(bytes, elapsed.Elapsed);
            if (HasLeft(client)) throw new IOException("The player closed its connection.");
            await Task.Delay(delay, cancellation);
        }
    }

    private async Task<byte[]> TryReadAsync(long offset, int length, CancellationToken cancellation)
    {
        try
        {
            return await _readChunk(offset, length, cancellation);
        }
        catch (TimeoutException error)
        {
            Debug.WriteLine($"[stream] chunk at {offset} timed out: {error.Message}");
            return [];
        }
    }

    private static bool HasLeft(TcpClient client) => client.Client.Poll(0, SelectMode.SelectRead) && client.Available == 0;

    private async Task WriteHeadAsync(NetworkStream stream, string status, IEnumerable<string> headers)
    {
        var lines = headers.Prepend($"HTTP/1.1 {status}").Append("Connection: close");
        var head = string.Join("\r\n", lines) + "\r\n\r\n";
        await stream.WriteAsync(Encoding.ASCII.GetBytes(head), _closing.Token);
    }

    private sealed record ReceivedChunk(byte[] Bytes, TimeSpan Elapsed);

    private sealed record StreamRequest(string Method, string Path, string? Host, string? Range)
    {
        public static StreamRequest? Parse(string text)
        {
            var lines = text.Split("\r\n");
            var requestLine = lines[0].Split(' ');
            if (requestLine.Length != 3) return null;
            return new StreamRequest(requestLine[0], requestLine[1], Header(lines, "Host"), Header(lines, "Range"));
        }

        private static string? Header(string[] lines, string name) => lines
            .Skip(1)
            .Where(line => line.StartsWith(name + ":", StringComparison.OrdinalIgnoreCase))
            .Select(line => line[(name.Length + 1)..].Trim())
            .FirstOrDefault();
    }
}
