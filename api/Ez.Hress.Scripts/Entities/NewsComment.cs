using Ez.Hress.Shared.Entities;

namespace Ez.Hress.Scripts.Entities;

public class NewsComment : EntityBase<int>
{
    public int NewsId { get; set; }
    public string Content { get; set; } = string.Empty;
    public UserBasicEntity? Author { get; set; }
}
