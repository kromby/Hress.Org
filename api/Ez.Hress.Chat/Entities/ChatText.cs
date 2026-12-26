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

    // Stand-ins while the markup is removed: a line break in the source, which a browser shows
    // as a space, and the start or end of a block, such as a paragraph.
    private const char SourceBreakMark = '\u0001';
    private const char BlockMark = '\u0002';

    [GeneratedRegex(@"[\r\n]\s*")]
    private static partial Regex SourceBreak();

    [GeneratedRegex(@"\u0001?<br\b[^>]*>\u0001?", RegexOptions.IgnoreCase)]
    private static partial Regex LineBreak();

    [GeneratedRegex(@"</?(p|div|li|ul|ol|table|tr|blockquote|h[1-6])\b[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex Block();

    [GeneratedRegex(@"(\u0001?</?(td|th)\b[^>]*>\u0001?)+", RegexOptions.IgnoreCase)]
    private static partial Regex Cell();

    // One line break however many blocks start or end. A <br> just before the end of a block doesn't show.
    [GeneratedRegex(@"\n?\u0001?\u0002[\u0001\u0002]*")]
    private static partial Regex BlockEdge();

    [GeneratedRegex(@"<a\b[^>]*?\bhref\s*=\s*(?:""(?<url>[^""]*)""|'(?<url>[^']*)')[^>]*>(?<text>.*?)</a\s*>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex Link();

    [GeneratedRegex(@"<img\b[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex Image();

    [GeneratedRegex(@"\balt\s*=\s*(?:""(?<value>[^""]*)""|'(?<value>[^']*)'|(?<value>[^\s""'>]+))", RegexOptions.IgnoreCase)]
    private static partial Regex AltAttribute();

    [GeneratedRegex(@"\bsrc\s*=\s*(?:""(?<value>[^""]*)""|'(?<value>[^']*)'|(?<value>[^\s""'>]+))", RegexOptions.IgnoreCase)]
    private static partial Regex SourceAttribute();

    // A video or another page shown in the message.
    [GeneratedRegex(@"[\s\u0001]*(<object\b[^>]*>.*?</object\s*>|<iframe\b[^>]*>([\s\u0001]*</iframe\s*>)?|<embed\b[^>]*>)[\s\u0001]*", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex Embedded();

    [GeneratedRegex(@"\bname\s*=\s*[""']movie[""']\s+value\s*=\s*[""'](?<value>[^""']*)", RegexOptions.IgnoreCase)]
    private static partial Regex MovieParameter();

    [GeneratedRegex(@"\byoutube(-nocookie)?\.com/(v|embed)/(?<id>[\w-]{11})", RegexOptions.IgnoreCase)]
    private static partial Regex YouTubePlayer();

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
    // messages is removed, but the addresses of links and pictures are kept, so that
    // nothing but the looks is lost if the message is edited.
    public static string ToPlainText(string? html)
    {
        if (string.IsNullOrEmpty(html))
            return string.Empty;

        var text = Hidden().Replace(html, string.Empty);
        text = SourceBreak().Replace(text, SourceBreakMark.ToString());
        text = Embedded().Replace(text, DescribeEmbedded);
        text = Image().Replace(text, DescribeImage);
        text = Link().Replace(text, DescribeLink);
        text = LineBreak().Replace(text, "\n");
        text = Block().Replace(text, BlockMark.ToString());
        text = Cell().Replace(text, SourceBreakMark.ToString());
        text = Tag().Replace(text, string.Empty);
        text = BlockEdge().Replace(text, "\n");
        text = text.Replace(SourceBreakMark, ' ');

        // Last, so that text that was written as "<b>" isn't mistaken for markup.
        return WebUtility.HtmlDecode(text).Trim();
    }

    // The text of a picture, e.g. ":)" for a smiley, or else its address.
    private static string DescribeImage(Match image)
    {
        var alt = AltAttribute().Match(image.Value).Groups["value"].Value.Trim();
        if (alt.Length > 0)
            return alt;

        var source = SourceAttribute().Match(image.Value).Groups["value"].Value.Trim();
        return source.Length > 0 ? $"({source})" : string.Empty;
    }

    // The address of the video, on YouTube's own page if it's from there.
    private static string DescribeEmbedded(Match embedded)
    {
        var movie = MovieParameter().Match(embedded.Value);
        var address = (movie.Success ? movie : SourceAttribute().Match(embedded.Value)).Groups["value"].Value.Trim();
        if (address.Length == 0)
            return embedded.Value;

        var youTube = YouTubePlayer().Match(address);
        var shown = youTube.Success ? $"https://www.youtube.com/watch?v={youTube.Groups["id"].Value}" : address;
        return $"{SourceBreakMark}{shown}{SourceBreakMark}";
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
