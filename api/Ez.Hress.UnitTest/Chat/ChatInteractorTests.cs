using Ez.Hress.Chat.Entities;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Chat;

public class ChatInteractorTests
{
    private const int ThreadID = 1234;

    private readonly Mock<IChatDataAccess> _dataMock = new();
    private readonly Mock<IImageInfoDataAccess> _imageMock = new();

    private ChatInteractor Arrange() => new(_dataMock.Object,
        new ImageInteractor(_imageMock.Object, new List<IImageContentDataAccess>(), Mock.Of<ILogger<ImageInteractor>>()),
        new Mock<ILogger<ChatInteractor>>().Object);

    [Fact]
    public async Task GetMessages_ReturnsPlainText_InStoredOrder()
    {
        // ARRANGE
        _dataMock.Setup(d => d.GetMessagesAsync(ThreadID)).ReturnsAsync(new List<ChatMessage>
        {
            new() { ID = 1, ThreadID = ThreadID, Text = "Fyrst&amp;fremst" },
            new() { ID = 2, ThreadID = ThreadID, Text = "a<br />b" },
        });
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetMessagesAsync(ThreadID);

        // ASSERT
        Assert.Equal(new[] { 1, 2 }, result.Select(m => m.ID));
        Assert.Equal("Fyrst&fremst", result[0].Text);
        Assert.Equal("a\nb", result[1].Text);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task GetMessages_InvalidThread_ThrowsArgument(int threadID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.GetMessagesAsync(threadID));
        _dataMock.Verify(d => d.GetMessagesAsync(It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task GetMessageCounts_SkipsInvalidAndDuplicateThreads()
    {
        // ARRANGE
        _dataMock.Setup(d => d.GetMessageCountsAsync(It.IsAny<IReadOnlyCollection<int>>()))
            .ReturnsAsync(new Dictionary<int, int> { [ThreadID] = 4 });
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetMessageCountsAsync(new[] { ThreadID, 0, -1, ThreadID });

        // ASSERT
        Assert.Equal(4, result[ThreadID]);
        _dataMock.Verify(d => d.GetMessageCountsAsync(It.Is<IReadOnlyCollection<int>>(ids => ids.SequenceEqual(new[] { ThreadID }))), Times.Once);
    }

    [Fact]
    public async Task GetMessageCounts_NoThreads_DoesNotQuery()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetMessageCountsAsync(Array.Empty<int>());

        // ASSERT
        Assert.Empty(result);
        _dataMock.Verify(d => d.GetMessageCountsAsync(It.IsAny<IReadOnlyCollection<int>>()), Times.Never);
    }

    [Fact]
    public async Task GetLatestMessage_ReturnsPlainText_SkipsInvalidAndDuplicateThreads()
    {
        // ARRANGE
        _dataMock.Setup(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>()))
            .ReturnsAsync(new ChatMessage { ID = 9, ThreadID = ThreadID, Text = "Góður&amp;sætur<br />bjór" });
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetLatestMessageAsync(new[] { ThreadID, 0, -1, ThreadID, 5678 });

        // ASSERT
        Assert.NotNull(result);
        Assert.Equal(9, result.ID);
        Assert.Equal("Góður&sætur\nbjór", result.Text);
        _dataMock.Verify(d => d.GetLatestMessageAsync(It.Is<IReadOnlyCollection<int>>(ids => ids.SequenceEqual(new[] { ThreadID, 5678 }))), Times.Once);
    }

    [Fact]
    public async Task GetLatestMessage_NoMessages_ReturnsNull()
    {
        // ARRANGE
        _dataMock.Setup(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>())).ReturnsAsync((ChatMessage?)null);
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetLatestMessageAsync(new[] { ThreadID });

        // ASSERT
        Assert.Null(result);
    }

    [Theory]
    [InlineData()]
    [InlineData(0)]
    [InlineData(0, -1)]
    public async Task GetLatestMessage_NoValidThreads_ReturnsNull_DoesNotQuery(params int[] threadIDs)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetLatestMessageAsync(threadIDs);

        // ASSERT
        Assert.Null(result);
        _dataMock.Verify(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>()), Times.Never);
    }

    [Fact]
    public async Task PostMessage_StoresEncodedHtml_ReturnsPlainText()
    {
        // ARRANGE
        string? storedHtml = null;
        _dataMock.Setup(d => d.AddMessageAsync(ThreadID, 7, It.IsAny<string>(), null, It.IsAny<DateTime>()))
            .Callback<int, int, string, int?, DateTime>((_, _, html, _, _) => storedHtml = html)
            .ReturnsAsync(99);
        _dataMock.Setup(d => d.GetMessageAsync(99)).ReturnsAsync(() =>
            new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = storedHtml! });
        var interactor = Arrange();

        // ACT
        var result = await interactor.PostMessageAsync(ThreadID, 7, "  <img src=x onerror=alert(1)>\nGóður  ");

        // ASSERT
        Assert.Equal("&lt;img src=x onerror=alert(1)&gt;<br />Góður", storedHtml);
        Assert.Equal(99, result.ID);
        Assert.Equal("<img src=x onerror=alert(1)>\nGóður", result.Text);
    }

    [Fact]
    public async Task PostMessage_UsesUtcTime()
    {
        // ARRANGE
        DateTime? created = null;
        _dataMock.Setup(d => d.AddMessageAsync(ThreadID, 7, It.IsAny<string>(), null, It.IsAny<DateTime>()))
            .Callback<int, int, string, int?, DateTime>((_, _, _, _, c) => created = c)
            .ReturnsAsync(99);
        _dataMock.Setup(d => d.GetMessageAsync(99)).ReturnsAsync(new ChatMessage { ID = 99 });
        var interactor = Arrange();

        // ACT
        await interactor.PostMessageAsync(ThreadID, 7, "Góður");

        // ASSERT
        Assert.Equal(DateTimeKind.Utc, created!.Value.Kind);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task PostMessage_BlankText_ThrowsArgument(string text)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<ArgumentException>(() => interactor.PostMessageAsync(ThreadID, 7, text));
        _dataMock.Verify(d => d.AddMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task PostMessage_PhotoOnly_StoresEmptyTextWithImage(string? text)
    {
        // ARRANGE
        _imageMock.Setup(d => d.ImageExistsAsync(55)).ReturnsAsync(true);
        _dataMock.Setup(d => d.AddMessageAsync(ThreadID, 7, string.Empty, 55, It.IsAny<DateTime>())).ReturnsAsync(99);
        _dataMock.Setup(d => d.GetMessageAsync(99)).ReturnsAsync(new ChatMessage { ID = 99, ImageID = 55, Text = string.Empty });
        var interactor = Arrange();

        // ACT
        var result = await interactor.PostMessageAsync(ThreadID, 7, text, 55);

        // ASSERT
        Assert.Equal(55, result.ImageID);
        Assert.Equal(string.Empty, result.Text);
        _dataMock.Verify(d => d.AddMessageAsync(ThreadID, 7, string.Empty, 55, It.IsAny<DateTime>()), Times.Once);
    }

    [Fact]
    public async Task PostMessage_TextAndPhoto_StoresBoth()
    {
        // ARRANGE
        _imageMock.Setup(d => d.ImageExistsAsync(55)).ReturnsAsync(true);
        _dataMock.Setup(d => d.AddMessageAsync(ThreadID, 7, "Góður", 55, It.IsAny<DateTime>())).ReturnsAsync(99);
        _dataMock.Setup(d => d.GetMessageAsync(99)).ReturnsAsync(new ChatMessage { ID = 99, ImageID = 55, Text = "Góður" });
        var interactor = Arrange();

        // ACT
        var result = await interactor.PostMessageAsync(ThreadID, 7, " Góður ", 55);

        // ASSERT
        Assert.Equal(55, result.ImageID);
        Assert.Equal("Góður", result.Text);
    }

    [Fact]
    public async Task PostMessage_UnknownImage_ThrowsArgument_StoresNothing()
    {
        // ARRANGE
        _imageMock.Setup(d => d.ImageExistsAsync(55)).ReturnsAsync(false);
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<ArgumentException>(() => interactor.PostMessageAsync(ThreadID, 7, "Góður", 55));
        _dataMock.Verify(d => d.AddMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task PostMessage_InvalidImageID_ThrowsArgument(int imageID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.PostMessageAsync(ThreadID, 7, "Góður", imageID));
        _imageMock.Verify(d => d.ImageExistsAsync(It.IsAny<int>()), Times.Never);
        _dataMock.Verify(d => d.AddMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task CreateThread_TrimsName()
    {
        // ARRANGE
        _dataMock.Setup(d => d.CreateThreadAsync(77, "Tuborg Lille Jul (Jólabjór 2026)", 7, It.IsAny<DateTime>())).ReturnsAsync(ThreadID);
        var interactor = Arrange();

        // ACT
        var result = await interactor.CreateThreadAsync(77, " Tuborg Lille Jul (Jólabjór 2026) ", 7);

        // ASSERT
        Assert.Equal(ThreadID, result);
    }

    [Theory]
    [InlineData(0, "Nafn")]
    [InlineData(77, " ")]
    public async Task CreateThread_InvalidInput_ThrowsArgument(int categoryID, string name)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.CreateThreadAsync(categoryID, name, 7));
        _dataMock.Verify(d => d.CreateThreadAsync(It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task GetPosterIDs_PassesCategoryAndSince()
    {
        // ARRANGE
        var since = new DateTime(2026, 5, 22, 0, 0, 0, DateTimeKind.Utc);
        _dataMock.Setup(d => d.GetPosterIDsAsync(77, since)).ReturnsAsync(new List<int> { 7, 8 });
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetPosterIDsAsync(77, since);

        // ASSERT
        Assert.Equal(new[] { 7, 8 }, result);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task GetPosterIDs_InvalidCategory_ThrowsArgument(int categoryID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.GetPosterIDsAsync(categoryID, DateTime.UtcNow));
        _dataMock.Verify(d => d.GetPosterIDsAsync(It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task EditMessage_AuthorEditsOwnMessage_StoresEncodedHtmlWithUtc_ReturnsPlainText()
    {
        // ARRANGE
        string? storedHtml = null;
        DateTime? updatedAt = null;
        var editedTime = new DateTime(2026, 12, 20, 15, 30, 0, DateTimeKind.Utc);
        _dataMock.SetupSequence(d => d.GetMessageAsync(99))
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = "Gamall" })
            .ReturnsAsync(() => new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = storedHtml!, Updated = editedTime });
        _dataMock.Setup(d => d.UpdateMessageAsync(ThreadID, 99, 7, It.IsAny<string>(), null, It.IsAny<DateTime>()))
            .Callback<int, int, int, string, int?, DateTime>((_, _, _, html, _, u) => { storedHtml = html; updatedAt = u; })
            .ReturnsAsync(true);
        var interactor = Arrange();

        // ACT
        var result = await interactor.EditMessageAsync(ThreadID, 99, 7, "  <b>Nýr</b>\ntexti  ");

        // ASSERT
        Assert.Equal("&lt;b&gt;Nýr&lt;/b&gt;<br />texti", storedHtml);
        Assert.Equal(DateTimeKind.Utc, updatedAt!.Value.Kind);
        Assert.Equal("<b>Nýr</b>\ntexti", result.Text);
        Assert.Equal(editedTime, result.Updated);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task EditMessage_TextOnlyBlank_ThrowsArgument(string text)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<ArgumentException>(() => interactor.EditMessageAsync(ThreadID, 99, 7, text));
        _dataMock.Verify(d => d.UpdateMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task EditMessage_KeepExistingPhoto_AllowsEmptyTextWithoutRecheckingImage()
    {
        // ARRANGE
        _dataMock.SetupSequence(d => d.GetMessageAsync(99))
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = "Myndatexti", ImageID = 55 })
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = string.Empty, ImageID = 55, Updated = DateTime.UtcNow });
        _dataMock.Setup(d => d.UpdateMessageAsync(ThreadID, 99, 7, string.Empty, 55, It.IsAny<DateTime>())).ReturnsAsync(true);
        var interactor = Arrange();

        // ACT
        var result = await interactor.EditMessageAsync(ThreadID, 99, 7, "   ", 55);

        // ASSERT
        Assert.Equal(string.Empty, result.Text);
        Assert.Equal(55, result.ImageID);
        _imageMock.Verify(d => d.ImageExistsAsync(It.IsAny<int>()), Times.Never);
        _dataMock.Verify(d => d.UpdateMessageAsync(ThreadID, 99, 7, string.Empty, 55, It.IsAny<DateTime>()), Times.Once);
    }

    [Fact]
    public async Task EditMessage_ReplacePhoto_ChecksNewImageAndUpdates()
    {
        // ARRANGE
        _imageMock.Setup(d => d.ImageExistsAsync(66)).ReturnsAsync(true);
        _dataMock.SetupSequence(d => d.GetMessageAsync(99))
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = "Gamall", ImageID = 55 })
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = "Ný mynd", ImageID = 66, Updated = DateTime.UtcNow });
        _dataMock.Setup(d => d.UpdateMessageAsync(ThreadID, 99, 7, "Ný mynd", 66, It.IsAny<DateTime>())).ReturnsAsync(true);
        var interactor = Arrange();

        // ACT
        var result = await interactor.EditMessageAsync(ThreadID, 99, 7, "Ný mynd", 66);

        // ASSERT
        Assert.Equal(66, result.ImageID);
        Assert.Equal("Ný mynd", result.Text);
        _imageMock.Verify(d => d.ImageExistsAsync(66), Times.Once);
    }

    [Fact]
    public async Task EditMessage_RemovePhotoWithText_ClearsImage()
    {
        // ARRANGE
        _dataMock.SetupSequence(d => d.GetMessageAsync(99))
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = "Gamall", ImageID = 55 })
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = "Bara texti", ImageID = null, Updated = DateTime.UtcNow });
        _dataMock.Setup(d => d.UpdateMessageAsync(ThreadID, 99, 7, "Bara texti", null, It.IsAny<DateTime>())).ReturnsAsync(true);
        var interactor = Arrange();

        // ACT
        var result = await interactor.EditMessageAsync(ThreadID, 99, 7, "Bara texti", null);

        // ASSERT
        Assert.Null(result.ImageID);
        Assert.Equal("Bara texti", result.Text);
    }

    [Fact]
    public async Task EditMessage_UnknownNewImage_ThrowsArgument()
    {
        // ARRANGE
        _imageMock.Setup(d => d.ImageExistsAsync(66)).ReturnsAsync(false);
        _dataMock.Setup(d => d.GetMessageAsync(99))
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = "Gamall", ImageID = 55 });
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<ArgumentException>(() => interactor.EditMessageAsync(ThreadID, 99, 7, "Ný mynd", 66));
        _dataMock.Verify(d => d.UpdateMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task EditMessage_InvalidImageID_ThrowsArgument(int imageID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.EditMessageAsync(ThreadID, 99, 7, "Breytt", imageID));
        _dataMock.Verify(d => d.GetMessageAsync(It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task EditMessage_AnotherUsersMessage_ThrowsUnauthorized()
    {
        // ARRANGE
        _dataMock.Setup(d => d.GetMessageAsync(99))
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 8, Text = "Annars" });
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => interactor.EditMessageAsync(ThreadID, 99, 7, "Breytt"));
        _dataMock.Verify(d => d.UpdateMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task EditMessage_NotFoundOrOtherThread_ThrowsKeyNotFound()
    {
        // ARRANGE
        _dataMock.Setup(d => d.GetMessageAsync(99)).ReturnsAsync((ChatMessage?)null);
        _dataMock.Setup(d => d.GetMessageAsync(100)).ReturnsAsync(new ChatMessage { ID = 100, ThreadID = 9999, UserID = 7, Text = "Annar þráður" });
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.EditMessageAsync(ThreadID, 99, 7, "Breytt"));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.EditMessageAsync(ThreadID, 100, 7, "Breytt"));
        _dataMock.Verify(d => d.UpdateMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Theory]
    [InlineData(0, 99)]
    [InlineData(-1, 99)]
    [InlineData(ThreadID, 0)]
    [InlineData(ThreadID, -1)]
    public async Task EditMessage_InvalidIDs_ThrowsArgument(int threadID, int messageID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.EditMessageAsync(threadID, messageID, 7, "Breytt"));
        _dataMock.Verify(d => d.GetMessageAsync(It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task DeleteMessage_AuthorDeletesOwnMessage_UsesUtcTime()
    {
        // ARRANGE
        DateTime? deletedAt = null;
        _dataMock.Setup(d => d.GetMessageAsync(99))
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 7, Text = "Eyða" });
        _dataMock.Setup(d => d.DeleteMessageAsync(ThreadID, 99, 7, It.IsAny<DateTime>()))
            .Callback<int, int, int, DateTime>((_, _, _, dt) => deletedAt = dt)
            .ReturnsAsync(true);
        var interactor = Arrange();

        // ACT
        await interactor.DeleteMessageAsync(ThreadID, 99, 7);

        // ASSERT
        Assert.Equal(DateTimeKind.Utc, deletedAt!.Value.Kind);
        _dataMock.Verify(d => d.DeleteMessageAsync(ThreadID, 99, 7, It.IsAny<DateTime>()), Times.Once);
    }

    [Fact]
    public async Task DeleteMessage_AnotherUsersMessage_ThrowsUnauthorized()
    {
        // ARRANGE
        _dataMock.Setup(d => d.GetMessageAsync(99))
            .ReturnsAsync(new ChatMessage { ID = 99, ThreadID = ThreadID, UserID = 8, Text = "Annars" });
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => interactor.DeleteMessageAsync(ThreadID, 99, 7));
        _dataMock.Verify(d => d.DeleteMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task DeleteMessage_NotFoundOrOtherThread_ThrowsKeyNotFound()
    {
        // ARRANGE
        _dataMock.Setup(d => d.GetMessageAsync(99)).ReturnsAsync((ChatMessage?)null);
        _dataMock.Setup(d => d.GetMessageAsync(100)).ReturnsAsync(new ChatMessage { ID = 100, ThreadID = 9999, UserID = 7 });
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.DeleteMessageAsync(ThreadID, 99, 7));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.DeleteMessageAsync(ThreadID, 100, 7));
        _dataMock.Verify(d => d.DeleteMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Theory]
    [InlineData(0, 99)]
    [InlineData(ThreadID, 0)]
    public async Task DeleteMessage_InvalidIDs_ThrowsArgument(int threadID, int messageID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.DeleteMessageAsync(threadID, messageID, 7));
        _dataMock.Verify(d => d.GetMessageAsync(It.IsAny<int>()), Times.Never);
    }
}
