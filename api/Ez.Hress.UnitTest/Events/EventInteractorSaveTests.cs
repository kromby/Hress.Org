using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Events;

public class EventInteractorSaveTests
{
    private const int EventId = 7;
    private const int UserId = 2630;

    private static readonly DateTimeOffset Now = new(2026, 11, 1, 21, 30, 0, TimeSpan.Zero);

    private readonly Mock<IEventDataAccess> _dataAccess = new();
    private readonly EventInteractor _interactor;
    private Event? _saved;

    public EventInteractorSaveTests()
    {
        _dataAccess.Setup(d => d.CreateEvent(It.IsAny<Event>())).Callback<Event>(e => _saved = e).ReturnsAsync(EventId);
        _dataAccess.Setup(d => d.GetEvent(EventId)).ReturnsAsync(() => _saved);

        var timeProvider = new Mock<TimeProvider>();
        timeProvider.Setup(t => t.GetUtcNow()).Returns(Now);
        // A machine that isn't on Icelandic time, so saving its local time would fail the tests.
        timeProvider.Setup(t => t.LocalTimeZone).Returns(TimeZoneInfo.CreateCustomTimeZone("Test", TimeSpan.FromHours(5), "Test", "Test"));
        _interactor = new EventInteractor(_dataAccess.Object, EventNotificationMocks.CreateInteractor(), Mock.Of<ILogger<EventInteractor>>(), timeProvider.Object);
    }

    private static EventInput ValidInput() => new() { Name = "Jólahlaðborð", Date = "2026-11-20T20:00:00" };

    private async Task<Event> Create(EventInput input)
    {
        await _interactor.CreateEventAsync(input, UserId);
        return _saved!;
    }

    private async Task AssertInvalid(EventInput input)
    {
        var exception = await Assert.ThrowsAsync<ArgumentException>(() => _interactor.CreateEventAsync(input, UserId));

        // The message is shown to the user, so it must not have a parameter name added to it.
        Assert.Null(exception.ParamName);
        _dataAccess.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Create_SavesEveryField_AndReturnsTheSavedEvent()
    {
        var stored = new Event { ID = EventId };
        _dataAccess.Setup(d => d.GetEvent(EventId)).ReturnsAsync(stored);

        var result = await _interactor.CreateEventAsync(new EventInput
        {
            Name = " Jólahlaðborð ",
            Description = " Matur ",
            Location = " Perlan ",
            Link = " https://Example.com/A ",
            Date = "2026-11-20T20:00:00",
            DaysShownBefore = 10,
        }, UserId);

        Assert.Same(stored, result);
        Assert.NotNull(_saved);
        Assert.Equal("Jólahlaðborð", _saved.Name);
        Assert.Equal("Matur", _saved.Description);
        Assert.Equal("Perlan", _saved.Location);
        Assert.Equal("https://Example.com/A", _saved.Link);
        Assert.Equal(new DateTime(2026, 11, 20, 20, 0, 0), _saved.Date);
        Assert.Equal(new DateTime(2026, 11, 10), _saved.ShownFrom);
        Assert.Equal(UserId, _saved.InsertedBy);
        Assert.Equal(Now.UtcDateTime, _saved.Inserted);
    }

    [Fact]
    public async Task Create_MissingOptionalFields_UsesDefaults()
    {
        var saved = await Create(ValidInput());

        Assert.Equal(new DateTime(2026, 11, 14), saved.ShownFrom);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public async Task Create_EmptyOptionalTexts_AreNull(string? empty)
    {
        var input = ValidInput();
        input.Description = input.Location = input.Link = empty;

        var saved = await Create(input);

        Assert.Null(saved.Description);
        Assert.Null(saved.Location);
        Assert.Null(saved.Link);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public async Task Create_WithoutName_Throws(string? name)
    {
        var input = ValidInput();
        input.Name = name;

        await AssertInvalid(input);
    }

    [Fact]
    public async Task Create_TextsAtTheLimit_AreSaved()
    {
        var input = ValidInput();
        input.Name = new string('a', 42);
        input.Description = new string('b', 1000);
        input.Location = new string('c', 50);

        var saved = await Create(input);

        Assert.Equal((42, 1000, 50), (saved.Name!.Length, saved.Description!.Length, saved.Location!.Length));
    }

    [Theory]
    [InlineData(43, 0, 0)]
    [InlineData(1, 1001, 0)]
    [InlineData(1, 0, 51)]
    public async Task Create_TextOverTheLimit_Throws(int name, int description, int location)
    {
        var input = ValidInput();
        input.Name = new string('a', name);
        input.Description = new string('b', description);
        input.Location = new string('c', location);

        await AssertInvalid(input);
    }

    [Theory]
    [InlineData("2026-11-20T20:00:30", 20, 0, 30)]
    [InlineData("2026-11-20T20:05", 20, 5, 0)]
    [InlineData("2026-11-20", 0, 0, 0)]
    public async Task Create_DateWithoutZone_IsKeptAsWritten(string date, int hour, int minute, int second)
    {
        var input = ValidInput();
        input.Date = date;

        var saved = await Create(input);

        Assert.Equal(new DateTime(2026, 11, 20, hour, minute, second), saved.Date);
        Assert.Equal(DateTimeKind.Unspecified, saved.Date.Kind);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("20.11.2026")]
    [InlineData("2026-02-30T20:00:00")]
    [InlineData("2026-11-20T20:00:00Z")]
    [InlineData("2026-11-20T20:00:00+01:00")]
    [InlineData("2026-11-20T20:00:00-00:00")]
    [InlineData("1999-12-31T20:00:00")]
    [InlineData("0001-01-01T00:00:00")]
    [InlineData("9999-12-31T00:00:00")]
    public async Task Create_InvalidDate_Throws(string? date)
    {
        var input = ValidInput();
        input.Date = date;

        await AssertInvalid(input);
    }

    [Theory]
    [InlineData("2026-11-20T23:59:00", 1, "2026-11-19")]
    [InlineData("2026-11-20T00:00:00", 90, "2026-08-22")]
    [InlineData("2027-01-03T20:00:00", 6, "2026-12-28")]
    [InlineData("2000-01-01T00:00:00", 90, "1999-10-03")]
    public async Task Create_ShownFrom_IsMidnightThatManyDaysBeforeTheEvent(string date, int days, string expected)
    {
        var input = ValidInput();
        input.Date = date;
        input.DaysShownBefore = days;

        var saved = await Create(input);

        Assert.Equal(DateTime.Parse(expected), saved.ShownFrom);
    }

    [Theory]
    [InlineData(int.MinValue)]
    [InlineData(-1)]
    [InlineData(0)]
    [InlineData(91)]
    [InlineData(int.MaxValue)]
    public async Task Create_DaysShownBeforeOutOfRange_Throws(int days)
    {
        var input = ValidInput();
        input.DaysShownBefore = days;

        await AssertInvalid(input);
    }

    [Theory]
    // Kept as they are.
    [InlineData("https://Example.com/Some/Path?Q=A#Frag", "https://Example.com/Some/Path?Q=A#Frag")]
    [InlineData("http://example.com", "http://example.com")]
    [InlineData("HTTPS://example.com/A", "HTTPS://example.com/A")]
    [InlineData("/album/12?A=B#C", "/album/12?A=B#C")]
    [InlineData("/", "/")]
    // Links to hress.org become relative.
    [InlineData("https://www.hress.org/Album/12?A=B#C", "/Album/12?A=B#C")]
    [InlineData("http://HRESS.org/x", "/x")]
    [InlineData("WWW.Hress.Org/Album", "/Album")]
    [InlineData("hress.org", "/")]
    [InlineData("https://hress.org/", "/")]
    [InlineData("hress.org?A=B", "/?A=B")]
    [InlineData("hress.org#Top", "/#Top")]
    // Links that only look like hress.org.
    [InlineData("nothress.org/x", "https://nothress.org/x")]
    [InlineData("hress.org.example.com", "https://hress.org.example.com")]
    [InlineData("https://example.com/hress.org/A", "https://example.com/hress.org/A")]
    [InlineData("https://hress.org@example.com/x", "https://hress.org@example.com/x")]
    // No scheme.
    [InlineData("Example.com/Path", "https://Example.com/Path")]
    [InlineData("example.com:8080/x", "https://example.com:8080/x")]
    [InlineData("localhost:3000", "https://localhost:3000")]
    [InlineData("example.com/?u=http://other.com", "https://example.com/?u=http://other.com")]
    public async Task Create_Link_IsNormalized(string link, string expected)
    {
        var input = ValidInput();
        input.Link = link;

        Assert.Equal(expected, (await Create(input)).Link);
    }

    [Theory]
    [InlineData("javascript:alert(1)")]
    [InlineData("JavaScript:alert(1)")]
    [InlineData("java\tscript:alert(1)")]
    [InlineData("javascript://example.com/%0Aalert(1)")]
    [InlineData("data:text/html,x")]
    [InlineData("mailto:a@example.com")]
    [InlineData("tel:5551234")]
    [InlineData("ftp://example.com")]
    [InlineData("//example.com")]
    [InlineData("/\\example.com")]
    [InlineData("\\\\example.com")]
    [InlineData("/\t/example.com")]
    [InlineData("https://hress.org//example.com")]
    [InlineData("hress.org/\\example.com")]
    [InlineData("hress.org\\\\example.com")]
    [InlineData("https://")]
    [InlineData("https:///example.com")]
    [InlineData("http:example.com")]
    [InlineData("example.com:99999")]
    [InlineData("ekki hlekkur")]
    public async Task Create_InvalidLink_Throws(string link)
    {
        var input = ValidInput();
        input.Link = link;

        await AssertInvalid(input);
    }

    private void SetupUpdate(bool exists) =>
        _dataAccess.Setup(d => d.UpdateEvent(It.IsAny<Event>())).Callback<Event>(e => _saved = e).ReturnsAsync(exists);

    [Fact]
    public async Task Update_SavesEveryField_AndReturnsTheSavedEvent()
    {
        var stored = new Event { ID = EventId, InsertedBy = 1 };
        SetupUpdate(true);
        _dataAccess.Setup(d => d.GetEvent(EventId)).ReturnsAsync(stored);

        var result = await _interactor.UpdateEventAsync(EventId, new EventInput
        {
            Name = "Árshátíð",
            Description = "Matur",
            Location = "Perlan",
            Link = "https://www.hress.org/Album/1",
            Date = "2026-12-20T19:30:00",
            DaysShownBefore = 10,
        }, UserId);

        Assert.Same(stored, result);
        Assert.NotNull(_saved);
        Assert.Equal(EventId, _saved.ID);
        Assert.Equal("Árshátíð", _saved.Name);
        Assert.Equal("Matur", _saved.Description);
        Assert.Equal("Perlan", _saved.Location);
        Assert.Equal("/Album/1", _saved.Link);
        Assert.Equal(new DateTime(2026, 12, 20, 19, 30, 0), _saved.Date);
        Assert.Equal(new DateTime(2026, 12, 10), _saved.ShownFrom);
        Assert.Equal(UserId, _saved.UpdatedBy);
        Assert.Equal(Now.UtcDateTime, _saved.Updated);
    }

    [Fact]
    public async Task Update_EmptiedTexts_AreNullSoTheyGetRemoved()
    {
        SetupUpdate(true);
        var input = ValidInput();
        input.Description = input.Location = input.Link = "";

        await _interactor.UpdateEventAsync(EventId, input, UserId);

        Assert.NotNull(_saved);
        Assert.Null(_saved.Description);
        Assert.Null(_saved.Location);
        Assert.Null(_saved.Link);
    }

    [Fact]
    public async Task Update_Unknown_ReturnsNull()
    {
        SetupUpdate(false);

        Assert.Null(await _interactor.UpdateEventAsync(EventId, ValidInput(), UserId));
    }

    [Theory]
    [InlineData(null, "2026-11-20T20:00:00", 6, null)]
    [InlineData("Nafn", "2026-11-20T20:00:00Z", 6, null)]
    [InlineData("Nafn", "2026-11-20T20:00:00", 91, null)]
    [InlineData("Nafn", "2026-11-20T20:00:00", 6, "javascript:alert(1)")]
    public async Task Update_InvalidInput_ThrowsWithoutSaving(string? name, string date, int days, string? link)
    {
        var input = new EventInput { Name = name, Date = date, DaysShownBefore = days, Link = link };

        await Assert.ThrowsAsync<ArgumentException>(() => _interactor.UpdateEventAsync(EventId, input, UserId));

        _dataAccess.VerifyNoOtherCalls();
    }

    // The column holds 1000 characters, counted after https:// is added.
    [Theory]
    [InlineData(1000, true)]
    [InlineData(1001, false)]
    public async Task Create_LinkMustFitTheColumn(int storedLength, bool isValid)
    {
        const string start = "example.com/";
        var input = ValidInput();
        input.Link = start + new string('a', storedLength - "https://".Length - start.Length);

        if (isValid)
        {
            var created = await _interactor.CreateEventAsync(input, 1);
            Assert.Equal(storedLength, created.Link!.Length);
        }
        else
        {
            var exception = await Assert.ThrowsAsync<ArgumentException>(() => _interactor.CreateEventAsync(input, 1));
            Assert.Equal("Hlekkur má að hámarki vera 1000 stafir.", exception.Message);
        }
    }

    private static EventInput ConnectedInput(string? type, int id)
    {
        var input = ValidInput();
        input.ConnectedTo = new EventConnectionInput { Type = type, ID = id };
        return input;
    }

    [Theory]
    [InlineData("hardhead")]
    [InlineData("dinnerparty")]
    public async Task Create_Connected_SavesTheConnection(string type)
    {
        var saved = await Create(ConnectedInput(type, 123));

        Assert.Equal((type, 123), (saved.ConnectedTo?.Type, saved.ConnectedTo?.ID));
    }

    [Theory]
    [InlineData(null, 123)]
    [InlineData("Hardhead", 123)]
    [InlineData("event", 123)]
    [InlineData("hardhead", 0)]
    [InlineData("dinnerparty", -1)]
    public Task Create_InvalidConnection_Throws(string? type, int id) => AssertInvalid(ConnectedInput(type, id));

    [Fact]
    public async Task Update_WithoutAConnection_RemovesIt()
    {
        _dataAccess.Setup(d => d.GetEvent(EventId)).ReturnsAsync(new Event { ID = EventId, ConnectedTo = new EventConnection { Type = "hardhead", ID = 123 } });
        _dataAccess.Setup(d => d.UpdateEvent(It.IsAny<Event>())).Callback<Event>(e => _saved = e).ReturnsAsync(true);

        await _interactor.UpdateEventAsync(EventId, ValidInput(), UserId);

        Assert.NotNull(_saved);
        Assert.Null(_saved.ConnectedTo);
    }
}
