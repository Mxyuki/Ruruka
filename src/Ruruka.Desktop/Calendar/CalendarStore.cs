using System.Text.Json;
using System.Text.Json.Nodes;

namespace Ruruka.Desktop.Calendar;

/// <summary>
/// An anime attached to a calendar event. <see cref="EpisodesPerSession"/> is the viewer's own pace:
/// 0 attaches the anime without any episode goal.
/// </summary>
public sealed record CalendarEventAnime(
    int MediaId,
    string Title,
    string CoverUrl,
    int? TotalEpisodes,
    int FirstEpisode,
    int EpisodesPerSession);

/// <summary>
/// A personal event. <see cref="Date"/> is the first day (yyyy-MM-dd), <see cref="RepeatCount"/> how many times
/// it happens (that first day included) and <see cref="RepeatEveryDays"/> the days between two of them.
/// <see cref="Partners"/> are the people of a group watch, written like the AniList note (« @Léa », « Maman »).
/// </summary>
public sealed record CalendarEvent(
    string Id,
    string Title,
    string Date,
    string? Time,
    string Notes,
    int RepeatCount,
    CalendarEventAnime? Anime,
    int RepeatEveryDays = 7,
    IReadOnlyList<string>? Partners = null);

/// <summary>Everything persisted in calendar.json.</summary>
public sealed record CalendarData(IReadOnlyList<int> HiddenMediaIds, IReadOnlyList<CalendarEvent> Events)
{
    public static CalendarData Empty { get; } = new([], []);
}

/// <summary>Persists personal events and the anime the viewer hid from the calendar.</summary>
public sealed class CalendarStore
{
    private readonly string _path;
    private readonly object _gate = new();
    private CalendarData _data;

    public CalendarStore(string path)
    {
        _path = path;
        _data = Read(path);
    }

    // <-- Avant les répétitions en jours, le nombre de fois s'appelait repeatWeeks : on le renomme à la lecture -->
    private static CalendarData Read(string path)
    {
        if (!File.Exists(path)) return CalendarData.Empty;
        try
        {
            var root = JsonNode.Parse(File.ReadAllText(path));
            foreach (var calendarEvent in root?["events"]?.AsArray() ?? [])
            {
                if (calendarEvent is not JsonObject fields || fields.ContainsKey("repeatCount")) continue;
                if (fields.Remove("repeatWeeks", out var repeatWeeks)) fields["repeatCount"] = repeatWeeks;
            }
            return root?.Deserialize<CalendarData>(JsonDefaults.Options) ?? CalendarData.Empty;
        }
        catch (JsonException)
        {
            return CalendarData.Empty;
        }
    }

    public CalendarData Current
    {
        get { lock (_gate) return _data; }
    }

    /// <summary>Adds the event, or replaces the one with the same id.</summary>
    public void SaveEvent(CalendarEvent calendarEvent) => Update(data => data with
    {
        Events = [.. data.Events.Where(saved => saved.Id != calendarEvent.Id), calendarEvent],
    });

    public void RemoveEvent(string id) => Update(data => data with
    {
        Events = [.. data.Events.Where(saved => saved.Id != id)],
    });

    public void HideMedia(int mediaId) => Update(data => data with
    {
        HiddenMediaIds = [.. data.HiddenMediaIds.Append(mediaId).Distinct()],
    });

    public void ShowMedia(IReadOnlyCollection<int> mediaIds) => Update(data => data with
    {
        HiddenMediaIds = [.. data.HiddenMediaIds.Except(mediaIds)],
    });

    private void Update(Func<CalendarData, CalendarData> change)
    {
        lock (_gate)
        {
            _data = change(_data);
            JsonDefaults.WriteFile(_path, _data);
        }
    }
}
