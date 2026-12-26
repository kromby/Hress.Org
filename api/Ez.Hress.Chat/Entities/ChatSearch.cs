namespace Ez.Hress.Chat.Entities;

// A message with its text as stored (HTML).
public record ChatMessageText(int ThreadID, string Html);

// Searching the text of messages that are stored as HTML.
public static class ChatSearch
{
    public const int MinLength = 2;
    public const int MaxLength = 100;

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

    // The ways a word can be stored, in lower case: with HTML's special characters encoded or not.
    // Every letter is stored as it is, also in the legacy chat's messages.
    public static IReadOnlyList<string> GetStoredForms(string word)
    {
        var lower = word.ToLowerInvariant();
        return new[] { ChatText.ToStoredHtml(lower), lower }.Distinct(StringComparer.Ordinal).ToList();
    }

    // For LIKE ... ESCAPE '\'.
    public static string EscapeLike(string text) =>
        text.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_").Replace("[", @"\[");

    public static bool ContainsAll(string plainText, IReadOnlyList<string> words) =>
        words.All(word => plainText.Contains(word, StringComparison.OrdinalIgnoreCase));
}
