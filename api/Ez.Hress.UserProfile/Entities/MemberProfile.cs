using Ez.Hress.Shared.Entities;

namespace Ez.Hress.UserProfile.Entities;

public record Contact(string Type, string Value);

public class MemberProfile
{
    public MemberProfile(UserBasicEntity user)
    {
        User = user;
    }

    public UserBasicEntity User { get; }
    public string? FullName { get; set; }
    public DateOnly? Birthday { get; set; }
    public string? Town { get; set; }
    public string? Motto { get; set; }
    public string? AboutMe { get; set; }
    public string? Interests { get; set; }
    public bool IsHardhead { get; set; }
    public IList<Contact> Contacts { get; set; } = [];

    /// <summary>The other profile photos. The main one is on <see cref="User"/>.</summary>
    public IList<HrefEntity> Photos { get; set; } = [];
}
