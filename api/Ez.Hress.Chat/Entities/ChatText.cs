using System.Net;
using System.Text.RegularExpressions;

namespace Ez.Hress.Chat.Entities;

// Chat messages are stored as HTML in scr_Text, like the legacy chat's FreeTextBox
// content. New messages are plain text, stored HTML-encoded with <br /> for line breaks.
public static partial class ChatText
{
    public const int MaxLength = 2000;

    // Not shown in a browser: comments, styles and scripts.
    [GeneratedRegex(@"<!--.*?-->|<(style|script)\b[^>]*>.*?</\1\s*>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex Hidden();

    // Line breaks in the source next to a tag, which a browser doesn't show.
    [GeneratedRegex(@"(?<=>)[ \t]*[\r\n]\s*|\s*[\r\n][ \t]*(?=<)")]
    private static partial Regex SourceBreakAtTag();

    [GeneratedRegex(@"[ \t]*[\r\n]\s*")]
    private static partial Regex SourceBreak();

    [GeneratedRegex(@"<br\b[^>]*>|</(p|div|li|tr)\s*>", RegexOptions.IgnoreCase)]
    private static partial Regex LineBreak();

    [GeneratedRegex(@"<a\b[^>]*?\bhref\s*=\s*(?:""(?<url>[^""]*)""|'(?<url>[^']*)')[^>]*>(?<text>.*?)</a\s*>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex Link();

    [GeneratedRegex(@"<img\b[^>]*?\balt\s*=\s*(?:""(?<alt>[^""]*)""|'(?<alt>[^']*)')[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex ImageWithText();

    // A tag starts with a letter, so "3 < 4" is left alone.
    [GeneratedRegex(@"</?[a-z][^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex Tag();

    // Trims a new message and checks its length. Throws ArgumentException for an invalid one.
    // A message with a photo may have no text (allowEmpty).
    public static string Validate(string? text, bool allowEmpty = false)
    {
        var trimmed = text?.Trim() ?? string.Empty;
        if (trimmed.Length == 0 && !allowEmpty)
            throw new ArgumentException("Message text is required.", nameof(text));
        if (trimmed.Length > MaxLength)
            throw new ArgumentException($"Message text can be at most {MaxLength} characters.", nameof(text));

        return trimmed;
    }

    // Encodes a plain-text message for storage, so it's safe wherever it's shown as HTML.
    // Only HTML's special characters are encoded; WebUtility.HtmlEncode would also turn
    // Icelandic letters into numeric entities.
    public static string ToStoredHtml(string text) =>
        text.Replace("&", "&amp;")
            .Replace("<", "&lt;")
            .Replace(">", "&gt;")
            .Replace("\"", "&quot;")
            .Replace("'", "&#39;")
            .Replace("\r\n", "\n")
            .Replace('\r', '\n')
            .Replace("\n", "<br />");

    // Turns a stored message back into the plain text it was written as. Markup in legacy
    // messages is removed, but the address of a link and the text of a picture are kept.
    public static string ToPlainText(string? html)
    {
        if (string.IsNullOrEmpty(html))
            return string.Empty;

        var text = Hidden().Replace(html, string.Empty);
        text = SourceBreakAtTag().Replace(text, string.Empty);
        text = SourceBreak().Replace(text, " ");
        text = ImageWithText().Replace(text, "${alt}");
        text = Link().Replace(text, DescribeLink);
        text = LineBreak().Replace(text, "\n");
        text = Tag().Replace(text, string.Empty);

        // Last, so that text that was written as "<b>" isn't mistaken for markup.
        return WebUtility.HtmlDecode(text).Trim();
    }

    private static string DescribeLink(Match link)
    {
        var url = link.Groups["url"].Value;
        var text = link.Groups["text"].Value;
        var shown = Tag().Replace(text, string.Empty).Trim();

        if (shown.Length == 0)
            return url;
        return shown == url ? text : $"{text} ({url})";
    }
}
