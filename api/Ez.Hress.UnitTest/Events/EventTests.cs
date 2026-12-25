using Ez.Hress.Events.Entities;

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
}
