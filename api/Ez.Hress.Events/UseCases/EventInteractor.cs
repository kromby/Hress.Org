using Ez.Hress.Events.Entities;
using Microsoft.Extensions.Logging;
using System.Globalization;

namespace Ez.Hress.Events.UseCases;

public class EventInteractor
{
    private const int MaxShownEvents = 20;
    private const int MaxEventsWithNotShown = 50;
    private const int MaxNameLength = 42;
    private const int MaxDescriptionLength = 100;
    private const int MaxLocationLength = 50;
    // The size of sch_Text.TextValue.
    private const int MaxLinkLength = 1000;
    private const int MinDaysShownBefore = 1;
    private const int MaxDaysShownBefore = 90;
    private const int DefaultDaysShownBefore = 6;
    private const int MinYear = 2000;

    // None of these accept a zone or an offset.
    private static readonly string[] DateFormats = ["yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd"];

    private readonly IEventDataAccess _eventDataAccess;
    private readonly ILogger<EventInteractor> _log;
    private readonly TimeProvider _timeProvider;

    public EventInteractor(IEventDataAccess eventDataAccess, ILogger<EventInteractor> log, TimeProvider? timeProvider = null)
    {
        _eventDataAccess = eventDataAccess;
        _log = log;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    // Iceland is on UTC all year, so the UTC day is the Icelandic calendar day.
    private DateTime Today => _timeProvider.GetUtcNow().UtcDateTime.Date;

    /// <summary>Gets the events from today onwards. Logged-out callers only get public events.</summary>
    /// <exception cref="UnauthorizedAccessException">A logged-out caller asked for events that aren't shown yet.</exception>
    public async Task<IList<Event>> GetUpcomingEventsAsync(bool includeNotShown, bool isAuthenticated)
    {
        if (includeNotShown && !isAuthenticated)
            throw new UnauthorizedAccessException("Only logged-in users can list events that aren't shown yet.");

        _log.LogInformation("[{Class}.{Method}] includeNotShown: {IncludeNotShown}, isAuthenticated: {IsAuthenticated}",
            nameof(EventInteractor), nameof(GetUpcomingEventsAsync), includeNotShown, isAuthenticated);

        var top = includeNotShown ? MaxEventsWithNotShown : MaxShownEvents;
        return await _eventDataAccess.GetUpcomingEvents(Today, includeNotShown, isAuthenticated, top);
    }

    /// <summary>Gets a single event, whatever its date.</summary>
    /// <returns>The event, or null when it doesn't exist or is private and the caller is logged out.</returns>
    public async Task<Event?> GetEventAsync(int id, bool isAuthenticated)
    {
        _log.LogInformation("[{Class}.{Method}] id: {Id}, isAuthenticated: {IsAuthenticated}",
            nameof(EventInteractor), nameof(GetEventAsync), id, isAuthenticated);

        var entity = await _eventDataAccess.GetEvent(id);
        return entity != null && (entity.IsPublic || isAuthenticated) ? entity : null;
    }

    /// <summary>Creates an event.</summary>
    /// <returns>The event as it was saved.</returns>
    /// <exception cref="ArgumentException">The input is invalid. The message can be shown to the user.</exception>
    public async Task<Event> CreateEventAsync(EventInput input, int userId)
    {
        _log.LogInformation("[{Class}.{Method}] userId: {UserId}", nameof(EventInteractor), nameof(CreateEventAsync), userId);

        var entity = ToEvent(input);
        entity.Inserted = _timeProvider.GetUtcNow().UtcDateTime;
        entity.InsertedBy = userId;

        return await GetSavedEventAsync(await _eventDataAccess.CreateEvent(entity));
    }

    /// <summary>Changes an event. Any logged-in user may change any event, as on the old web.</summary>
    /// <returns>The event as it was saved, or null when it doesn't exist.</returns>
    /// <exception cref="ArgumentException">The input is invalid. The message can be shown to the user.</exception>
    public async Task<Event?> UpdateEventAsync(int id, EventInput input, int userId)
    {
        _log.LogInformation("[{Class}.{Method}] id: {Id}, userId: {UserId}", nameof(EventInteractor), nameof(UpdateEventAsync), id, userId);

        var entity = ToEvent(input);
        entity.ID = id;
        entity.Updated = _timeProvider.GetUtcNow().UtcDateTime;
        entity.UpdatedBy = userId;

        return await _eventDataAccess.UpdateEvent(entity) ? await GetSavedEventAsync(id) : null;
    }

    private async Task<Event> GetSavedEventAsync(int id) =>
        await _eventDataAccess.GetEvent(id) ?? throw new InvalidOperationException($"Event '{id}' was saved but can't be read");

    private static Event ToEvent(EventInput input)
    {
        var date = ParseDate(input.Date);
        return new Event
        {
            Name = GetText(input.Name, MaxNameLength, "Nafn") ?? throw new ArgumentException("Nafn vantar."),
            Description = GetText(input.Description, MaxDescriptionLength, "Lýsing"),
            Location = GetText(input.Location, MaxLocationLength, "Staðsetning"),
            Link = GetText(EventLink.Normalize(input.Link), MaxLinkLength, "Hlekkur"),
            Date = date,
            ShownFrom = GetShownFrom(date, input.DaysShownBefore ?? DefaultDaysShownBefore),
            IsPublic = input.IsPublic ?? true,
        };
    }

    private static string? GetText(string? input, int maxLength, string label)
    {
        var text = input?.Trim();
        if (string.IsNullOrEmpty(text))
            return null;

        return text.Length <= maxLength ? text : throw new ArgumentException($"{label} má að hámarki vera {maxLength} stafir.");
    }

    private static DateTime ParseDate(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
            throw new ArgumentException("Dagsetningu vantar.");

        if (!DateTime.TryParseExact(input.Trim(), DateFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            throw new ArgumentException("Dagsetning er ekki gild.");

        // The last day there is has no next day, so date arithmetic on it fails.
        if (date.Year < MinYear || date.Date == DateTime.MaxValue.Date)
            throw new ArgumentException("Dagsetning er utan leyfilegra marka.");

        return date;
    }

    private static DateTime GetShownFrom(DateTime date, int daysShownBefore)
    {
        if (daysShownBefore is < MinDaysShownBefore or > MaxDaysShownBefore)
            throw new ArgumentException($"Fjöldi daga sem viðburður birtist fyrirfram þarf að vera á bilinu {MinDaysShownBefore} til {MaxDaysShownBefore}.");

        return date.Date.AddDays(-daysShownBefore);
    }
}
