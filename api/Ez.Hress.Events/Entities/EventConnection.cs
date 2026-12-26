namespace Ez.Hress.Events.Entities;

/// <summary>What an event is connected to: a Hardhead night or a dinner party.</summary>
public class EventConnection
{
    /// <summary>One of <see cref="ConnectionTypes"/>.</summary>
    public required string Type { get; init; }

    /// <summary>The night's or party's id. No two of them share one, whatever their types.</summary>
    public required int ID { get; init; }

    public string Name { get; init; } = string.Empty;

    /// <summary>The address of its page on the site.</summary>
    public string Href => Type == ConnectionTypes.DinnerParty ? $"/dinnerparties/{ID}" : $"/hardhead/{ID}";
}

public static class ConnectionTypes
{
    public const string Hardhead = "hardhead";
    public const string DinnerParty = "dinnerparty";

    public static bool IsValid(string? type) => type is Hardhead or DinnerParty;

    /// <summary>The names used on the pages of the nights and parties.</summary>
    public static string GetName(string type, int number, DateTime date) =>
        type == DinnerParty ? $"Matar- og Rauðvínskvöld {date.Year}" : $"Harðhaus #{number}";
}

/// <summary>What a user connects an event to, before validation.</summary>
public class EventConnectionInput
{
    public string? Type { get; set; }

    public int ID { get; set; }
}
