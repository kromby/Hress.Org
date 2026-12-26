using Ez.Hress.Chat.Entities;

namespace Ez.Hress.UnitTest.Chat;

public class ChatTextTests
{
    [Theory]
    [InlineData("Góður", "Góður")]
    [InlineData("Fyrsta lína<br />Önnur lína", "Fyrsta lína\nÖnnur lína")]
    [InlineData("a<br>b<BR/>c<br  />d", "a\nb\nc\nd")]
    [InlineData("&lt;img src=x onerror=alert(1)&gt;", "<img src=x onerror=alert(1)>")]
    [InlineData("Malt &amp; humlar", "Malt & humlar")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void ToPlainText_DecodesStoredText(string? stored, string expected)
    {
        // ACT
        var text = ChatText.ToPlainText(stored);

        // ASSERT
        Assert.Equal(expected, text);
    }

    [Theory]
    [InlineData("Góður", "Góður")]
    [InlineData("Fyrsta lína\nÖnnur lína", "Fyrsta lína<br />Önnur lína")]
    [InlineData("a\r\nb\rc", "a<br />b<br />c")]
    [InlineData("<img src=x onerror=alert(1)>", "&lt;img src=x onerror=alert(1)&gt;")]
    [InlineData("Malt & \"humlar\"", "Malt &amp; &quot;humlar&quot;")]
    public void ToStoredHtml_EncodesText(string text, string expected)
    {
        // ACT
        var stored = ChatText.ToStoredHtml(text);

        // ASSERT
        Assert.Equal(expected, stored);
    }

    [Theory]
    [InlineData("<b>Feitt</b>\nog <br /> líka")]
    [InlineData("Malt & humlar 'n' \"meira\"")]
    [InlineData("Þrjár\n\nlínur")]
    public void StoredHtml_RoundTripsToSameText(string text)
    {
        // ACT
        var roundTrip = ChatText.ToPlainText(ChatText.ToStoredHtml(text));

        // ASSERT
        Assert.Equal(text, roundTrip);
    }

    [Fact]
    public void Validate_TrimsText()
    {
        // ACT & ASSERT
        Assert.Equal("Góður", ChatText.Validate("  Góður\n"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \n\t ")]
    public void Validate_Blank_ThrowsArgument(string? text)
    {
        // ACT & ASSERT
        Assert.Throws<ArgumentException>(() => ChatText.Validate(text));
    }

    [Fact]
    public void Validate_MaxLength_AllowedOnlyUpToLimit()
    {
        // ACT & ASSERT
        Assert.Equal(ChatText.MaxLength, ChatText.Validate(new string('a', ChatText.MaxLength)).Length);
        Assert.Throws<ArgumentException>(() => ChatText.Validate(new string('a', ChatText.MaxLength + 1)));
    }

    [Theory]
    [InlineData("<b>Feitt</b><br />næsta", "Feitt\nnæsta")]
    [InlineData("<p>Fyrsta</p>\r\n<p>Önnur</p>", "Fyrsta\nÖnnur")]
    [InlineData("<a href=\"http://x.is/a\">hér</a>", "hér (http://x.is/a)")]
    [InlineData("<a href=\"http://x.is\">http://x.is</a>", "http://x.is")]
    [InlineData("<a href='http://x.is/?a=1&amp;b=2'><b>hér</b></a>", "hér (http://x.is/?a=1&b=2)")]
    [InlineData("Hæ <img src=\"/s.gif\" alt=\":)\" />", "Hæ :)")]
    [InlineData("Hæ <img src=\"/s.gif\">", "Hæ (/s.gif)")]
    [InlineData("<img alt=\"\" src='http://x.is/a.jpg' />", "(http://x.is/a.jpg)")]
    [InlineData("<a href=\"http://x.is\"><img src=\"/a.jpg\"></a>", "(/a.jpg) (http://x.is)")]
    [InlineData("Sjáið\r\n<b>þetta</b>\r\nnúna", "Sjáið þetta núna")]
    [InlineData("fyrsta<div>önnur</div>þriðja", "fyrsta\nönnur\nþriðja")]
    [InlineData("<div>ein</div>\r\n<div>tvö</div>", "ein\ntvö")]
    [InlineData("<ul><li>a</li><li>b</li></ul>", "a\nb")]
    [InlineData("<style>p{color:red}</style><!-- x -->Hæ", "Hæ")]
    [InlineData("ein\r\nlína", "ein lína")]
    [InlineData("5 &lt; 6 &amp; &lt;b&gt;", "5 < 6 & <b>")]
    [InlineData("3 < 4 og 5 > 2", "3 < 4 og 5 > 2")]
    public void ToPlainText_LegacyMarkup_Removed(string stored, string expected)
    {
        // ACT
        var text = ChatText.ToPlainText(stored);

        // ASSERT
        Assert.Equal(expected, text);
    }
}
