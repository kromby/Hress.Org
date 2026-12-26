using Ez.Hress.Events.Entities;
using Ez.Hress.Notifications.UseCases;
using Microsoft.Extensions.Logging;
using System.Globalization;

namespace Ez.Hress.Events.UseCases;

public class EventInteractor
{
    private const int MaxShownEvents = 20;
    private const int MaxEventsWithNotShown = 50;
    private const int MaxNameLength = 42;
    private const int MaxLocationLength = 50;
    // The size of sch_Text.TextValue.
    private const int MaxDescriptionLength = 1000;
    private const int MaxLinkLength = 1000;
    private const int MinDaysShownBefore = 1;
    private const int MaxDaysShownBefore = 90;
    private const int DefaultDaysShownBefore = 6;
    private const int MinYear = 2000;

    // None of these accept a zone or an offset.
    private static readonly string[] DateFormats = ["yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd"];

    private readonly IEventDataAccess _eventDataAccess;
    private readonly ILogger<EventInteractor> _log;
    private readonly NotificationInteractor _notificationInteractor;
    private readonly TimeProvider _timeProvider;
    private readonly TimeSpan _notifyTimeout;

    public EventInteractor(IEventDataAccess eventDataAccess, NotificationInteractor notificationInteractor, ILogger<EventInteractor> log,
        TimeProvider? timeProvider = null, TimeSpan? notifyTimeout = null)
    {
        _eventDataAccess = eventDataAccess;
        _notificationInteractor = notificationInteractor;
        _notifyTimeout = notifyTimeout ?? TimeSpan.FromSeconds(5);
        _log = log;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    // Iceland is on UTC all year, so the UTC day is the Icelandic calendar day.
    private DateTime Today => _timeProvider.GetUtcNow().UtcDateTime.Date;

    // Read once per save, in whole seconds, so that the time saved in the database and the decision to notify
    // always agree on which side of the daily job's time the save was.
    private DateTime GetSaveTime()
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        return now.AddTicks(-(now.Ticks % TimeSpan.TicksPerSecond));
    }

    /// <summary>Gets the events from today onwards.</summary>
    public async Task<IList<Event>> GetUpcomingEventsAsync(bool includeNotShown)
    {
        _log.LogInformation("[{Class}.{Method}] includeNotShown: {IncludeNotShown}",
            nameof(EventInteractor), nameof(GetUpcomingEventsAsync), includeNotShown);

        var top = includeNotShown ? MaxEventsWithNotShown : MaxShownEvents;
        return await _eventDataAccess.GetUpcomingEvents(Today, includeNotShown, top);
    }

    /// <summary>Gets a single event, whatever its date.</summary>
    /// <returns>The event, or null when it doesn't exist.</returns>
    public async Task<Event?> GetEventAsync(int id)
    {
        _log.LogInformation("[{Class}.{Method}] id: {Id}", nameof(EventInteractor), nameof(GetEventAsync), id);

        return await _eventDataAccess.GetEvent(id);
    }

    /// <summary>Creates an event.</summary>
    /// <returns>The event as it was saved.</returns>
    /// <exception cref="ArgumentException">The input is invalid. The message can be shown to the user.</exception>
    public async Task<Event> CreateEventAsync(EventInput input, int userId)
    {
        _log.LogInformation("[{Class}.{Method}] userId: {UserId}", nameof(EventInteractor), nameof(CreateEventAsync), userId);

        var entity = ToEvent(input);
        var now = GetSaveTime();
        entity.Inserted = now;
        entity.InsertedBy = userId;

        var saved = await GetSavedEventAsync(await _eventDataAccess.CreateEvent(entity));
        await NotifySavedAsync(null, saved, userId, now);
        return saved;
    }

    /// <summary>Changes an event. Any logged-in user may change any event, as on the old web.</summary>
    /// <returns>The event as it was saved, or null when it doesn't exist.</returns>
    /// <exception cref="ArgumentException">The input is invalid. The message can be shown to the user.</exception>
    public async Task<Event?> UpdateEventAsync(int id, EventInput input, int userId)
    {
        _log.LogInformation("[{Class}.{Method}] id: {Id}, userId: {UserId}", nameof(EventInteractor), nameof(UpdateEventAsync), id, userId);

        var entity = ToEvent(input);
        entity.ID = id;
        var now = GetSaveTime();
        entity.Updated = now;
        entity.UpdatedBy = userId;

        var before = await _eventDataAccess.GetEvent(id);
        if (!await _eventDataAccess.UpdateEvent(entity))
            return null;

        var saved = await GetSavedEventAsync(id);
        await NotifySavedAsync(before, saved, userId, now);
        return saved;
    }

    // Best effort: the event is already saved, so a failing or slow notification is only logged.
    private async Task NotifySavedAsync(Event? before, Event saved, int userId, DateTime now)
    {
        try
        {
            await NotifyIfNeededAsync(before, saved, userId, now).WaitAsync(_notifyTimeout);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Failed to notify about event '{Id}'", nameof(EventInteractor), nameof(NotifySavedAsync), saved.ID);
        }
    }

    private Task NotifyIfNeededAsync(Event? before, Event saved, int userId, DateTime now)
    {
        if (IsOver(saved, now))
            return Task.CompletedTask;

        // Members have heard about it, so they are told when what they heard no longer holds.
        // An event that was over is announced as a new one. It may have been created with the wrong date.
        if (before != null && !IsOver(before, now) && IsAnnounced(before, now))
            return HasMoved(before, saved) ? _notificationInteractor.NotifyEventChangedAsync(saved.ToNotice(), userId) : Task.CompletedTask;

        // Otherwise the daily job tells them, on the day the event is first shown.
        return IsAnnounced(saved, now) ? _notificationInteractor.NotifyEventShownAsync(saved.ToNotice(), userId) : Task.CompletedTask;
    }

    /// <summary>Whether the time the daily job announces the event has passed. See <see cref="EventReminderInteractor"/>.</summary>
    private static bool IsAnnounced(Event entity, DateTime now) =>
        entity.ShownFrom.HasValue && now >= entity.ShownFrom.Value.Date + NotificationInteractor.EventJobTime;

    private static bool IsOver(Event entity, DateTime now) => entity.Date.Date < now.Date;

    private static bool HasMoved(Event before, Event saved) =>
        before.Date != saved.Date || (before.Location?.Trim() ?? "") != (saved.Location?.Trim() ?? "");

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
            ConnectedTo = GetConnection(input.ConnectedTo),
        };
    }

    // Whether it exists and is free is checked as the event is saved.
    private static EventConnection? GetConnection(EventConnectionInput? input)
    {
        if (input == null)
            return null;

        if (!ConnectionTypes.IsValid(input.Type) || input.ID <= 0)
            throw new ArgumentException("Tengingin er ekki gild.");

        return new EventConnection { Type = input.Type!, ID = input.ID };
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
