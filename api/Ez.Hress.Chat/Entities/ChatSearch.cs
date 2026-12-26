namespace Ez.Hress.Chat.Entities;

// A message with its text as stored (HTML).
public record ChatMessageText(int ThreadID, string Html);

// Searching the text of messages that are stored as HTML.
public static class ChatSearch
{
    public const int MinLength = 2;
    public const int MaxLength = 100;

    // The legacy chat's editor stored Icelandic letters in different ways through the years.
    private static readonly Dictionary<char, string> NamedEntities = new()
    {
        ['á'] = "aacute", ['é'] = "eacute", ['í'] = "iacute", ['ó'] = "oacute", ['ú'] = "uacute", ['ý'] = "yacute",
        ['Á'] = "Aacute", ['É'] = "Eacute", ['Í'] = "Iacute", ['Ó'] = "Oacute", ['Ú'] = "Uacute", ['Ý'] = "Yacute",
        ['ð'] = "eth", ['þ'] = "thorn", ['æ'] = "aelig", ['ö'] = "ouml",
        ['Ð'] = "ETH", ['Þ'] = "THORN", ['Æ'] = "AElig", ['Ö'] = "Ouml",
    };

    // The words to search for. Throws ArgumentException if the query is too short or too long.
    public static IReadOnlyList<string> GetWords(string? query)
    {
        var trimmed = query?.Trim() ?? string.Empty;
        if (trimmed.Length < MinLength || trimmed.Length > MaxLength)
            throw new ArgumentException($"A search must be {MinLength} to {MaxLength} characters.", nameof(query));

        return trimmed.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    // The ways a word can be stored: as it is, or with numeric or named entities for the Icelandic letters.
    public static IReadOnlyList<string> GetStoredForms(string word)
    {
        var stored = ChatText.ToStoredHtml(word);
        return new[]
        {
            stored,
            Encode(stored, (letter, _) => $"&#{(int)letter};"),
            Encode(stored, (_, name) => $"&{name};"),
        }.Distinct(StringComparer.Ordinal).ToList();
    }

    // For LIKE ... ESCAPE '\'.
    public static string EscapeLike(string text) =>
        text.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_").Replace("[", @"\[");

    public static bool ContainsAll(string plainText, IReadOnlyList<string> words) =>
        words.All(word => plainText.Contains(word, StringComparison.OrdinalIgnoreCase));

    private static string Encode(string text, Func<char, string, string> encode) =>
        string.Concat(text.Select(c => NamedEntities.TryGetValue(c, out var name) ? encode(c, name) : c.ToString()));
}
