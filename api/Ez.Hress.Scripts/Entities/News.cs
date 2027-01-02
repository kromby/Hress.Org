using System.ComponentModel;
using Ez.Hress.Shared.Entities;

namespace Ez.Hress.Scripts.Entities;

/// <summary>
/// Specifies the alignment of an image in relation to the text of a Web page.
/// </summary>
public enum Align
{
    Left = 1,
    Right = 2,
    Top = 4,
}

public class News : EntityBase<int>
{
    public string? Content { get; set; }
    public Align ImageAlign { get; set; }
    public ImageHrefEntity? Image { get; set; }
    public UserBasicEntity? Author { get; set; }

    public int Hits { get; set; }
    public bool Public { get; set; }

    // DefaultValue(-1) ensures Newtonsoft.Json with DefaultValueHandling.Ignore still emits "commentCount": 0.
    [DefaultValue(-1)]
    public int CommentCount { get; set; }
}
