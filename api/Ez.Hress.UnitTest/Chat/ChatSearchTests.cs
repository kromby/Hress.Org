using Ez.Hress.Chat.Entities;

namespace Ez.Hress.UnitTest.Chat;

public class ChatSearchTests
{
    [Fact]
    public void GetWords_SplitsOnSpaces() =>
        Assert.Equal(new[] { "bjór", "heimi" }, ChatSearch.GetWords("  bjór   heimi "));

    [Fact]
    public void GetWords_SameWordTwice_OnlyOnce() =>
        Assert.Equal(new[] { "bjór" }, ChatSearch.GetWords("bjór Bjór"));

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData(" a ")]
    public void GetWords_TooShort_ThrowsArgument(string? query) =>
        Assert.Throws<ArgumentException>(() => ChatSearch.GetWords(query));

    [Fact]
    public void GetWords_TooLong_ThrowsArgument()
    {
        Assert.Single(ChatSearch.GetWords(new string('a', 100)));
        Assert.Throws<ArgumentException>(() => ChatSearch.GetWords(new string('a', 101)));
    }

    [Theory]
    [InlineData("bjór", new[] { "bjór", "bj&#243;r", "bj&oacute;r" })]
    [InlineData("Þ", new[] { "Þ", "&#222;", "&THORN;" })]
    [InlineData("a&b", new[] { "a&amp;b" })]
    [InlineData("rokk", new[] { "rokk" })]
    public void GetStoredForms_CoversTheWaysLettersAreStored(string word, string[] expected) =>
        Assert.Equal(expected, ChatSearch.GetStoredForms(word));

    [Fact]
    public void EscapeLike_EscapesWildcards() =>
        Assert.Equal(@"100\%\_\[\\", ChatSearch.EscapeLike(@"100%_[\"));

    [Fact]
    public void ContainsAll_IgnoresCase_AndNeedsEveryWord()
    {
        Assert.True(ChatSearch.ContainsAll("Besti BJÓR í heimi", ["bjór", "heimi"]));
        Assert.False(ChatSearch.ContainsAll("Besti bjór", ["bjór", "heimi"]));
    }
}
