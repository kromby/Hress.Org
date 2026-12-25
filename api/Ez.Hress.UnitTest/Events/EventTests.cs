using Ez.Hress.Events.Entities;
using Newtonsoft.Json;
using Newtonsoft.Json.Serialization;

namespace Ez.Hress.UnitTest.Events;

public class EventTests
{
    [Theory]
    [InlineData(20, 0, "20:00")]
    [InlineData(9, 5, "09:05")]
    [InlineData(0, 30, "00:30")]
    [InlineData(0, 0, null)]
    public void StartTimeString_IsTheTimeOfTheDate_OrNullWhenNoTimeIsSet(int hour, int minute, string? expected)
    {
        var entity = new Event { Date = new DateTime(2026, 11, 20, hour, minute, 0) };

        Assert.Equal(expected, entity.StartTimeString);
    }

    // The settings match those in the API's Program.cs.
    private static string Serialize(Event entity) => JsonConvert.SerializeObject(entity, new JsonSerializerSettings
    {
        NullValueHandling = NullValueHandling.Ignore,
        DefaultValueHandling = DefaultValueHandling.Ignore,
        ContractResolver = new CamelCasePropertyNamesContractResolver(),
    });

    [Fact]
    public void Json_DatesHaveNoZone()
    {
        var json = Serialize(new Event
        {
            ID = 7,
            Name = "Jólahlaðborð",
            Date = new DateTime(2026, 11, 20, 20, 0, 0),
            ShownFrom = new DateTime(2026, 11, 14),
            IsPublic = true,
        });

        Assert.Contains("\"id\":7", json);
        Assert.Contains("\"date\":\"2026-11-20T20:00:00\"", json);
        Assert.Contains("\"shownFrom\":\"2026-11-14T00:00:00\"", json);
        Assert.Contains("\"startTimeString\":\"20:00\"", json);
        Assert.Contains("\"isPublic\":true", json);
    }

    [Fact]
    public void Json_LeavesOutWhatIsNotSet()
    {
        var json = Serialize(new Event { ID = 7, Name = "Fundur", Date = new DateTime(2026, 11, 20) });

        Assert.DoesNotContain("startTimeString", json);
        Assert.DoesNotContain("shownFrom", json);
        Assert.DoesNotContain("isPublic", json);
        Assert.DoesNotContain("inserted", json);
    }
}
