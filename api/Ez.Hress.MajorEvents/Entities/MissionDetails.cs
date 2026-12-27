using Ez.Hress.Shared.Entities;

namespace Ez.Hress.MajorEvents.Entities;

public class MissionDetails
{
    public required Mission Mission { get; init; }

    public required IList<UserBasicEntity> Attendees { get; init; }

    public required IList<HrefEntity> Photos { get; init; }

    public required IList<MissionComment> Comments { get; init; }
}
