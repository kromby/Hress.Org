using Ez.Hress.Shared.Entities;

namespace Ez.Hress.MajorEvents.Entities;

public class MissionComment
{
    public int ID { get; set; }

    public required UserBasicEntity User { get; init; }

    public required string Text { get; init; }

    public DateTime Date { get; set; }

    public string DateString => Mission.FormatDate(Date);

    /// <summary>The commenter's own rating of the visit, or 0 when there is none.</summary>
    public int Rating { get; set; }
}
