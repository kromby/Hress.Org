using Ez.Hress.Chat.Entities;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Chat;

public class ChatThreadInteractorTests
{
    private const int Music = 10;
    private const int Beers = 20;
    private const int Creator = 1;
    private const int Member = 2;
    private const int Outsider = 3;

    private static readonly DateTime Start = new(2020, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    private readonly Mock<IChatThreadDataAccess> _dataMock = new();
    private readonly Mock<IChatDataAccess> _messageMock = new();
    private readonly Mock<IImageInfoDataAccess> _imageMock = new();
    private readonly Mock<IChatLinkProvider> _linkMock = new();
    private readonly List<ChatCategory> _categories = [new(Music, "Tónlist", true), new(Beers, "Ölrýnir", false)];

    private ChatThreadInteractor Arrange(params ChatThread[] threads)
    {
        _dataMock.Setup(d => d.GetCategoriesAsync()).ReturnsAsync(_categories);
        _dataMock.Setup(d => d.GetThreadsAsync()).ReturnsAsync(threads);
        _dataMock.Setup(d => d.GetThreadAsync(It.IsAny<int>())).ReturnsAsync((int id) => threads.FirstOrDefault(t => t.ID == id));
        _linkMock.Setup(l => l.CategoryID).Returns(Beers);
        _linkMock.Setup(l => l.GetLinksAsync()).ReturnsAsync(new Dictionary<int, string> { [200] = "/beer/b1" });

        var imageInteractor = new ImageInteractor(_imageMock.Object, new List<IImageContentDataAccess>(), Mock.Of<ILogger<ImageInteractor>>());
        var chatInteractor = new ChatInteractor(_messageMock.Object, imageInteractor, Mock.Of<ILogger<ChatInteractor>>());
        return new ChatThreadInteractor(_dataMock.Object, chatInteractor, [_linkMock.Object], Mock.Of<ILogger<ChatThreadInteractor>>());
    }

    private static ChatThread Thread(int id, int categoryID = Music, bool isPublic = true, int messages = 1, int day = 0, int[]? members = null, string? name = null) => new()
    {
        ID = id,
        Name = name ?? $"Spjall {id}",
        CategoryID = categoryID,
        IsPublic = isPublic,
        CreatedBy = Creator,
        LastActivity = Start.AddDays(day),
        MessageCount = messages,
        LastUser = new ChatUser(Creator, "Kromby", 5),
        MemberIDs = members ?? [],
    };

    private static ChatThread PrivateThread(int id = 100, int day = 0) => Thread(id, isPublic: false, members: [Member], day: day);

    [Theory]
    [InlineData(Creator, 1)]
    [InlineData(Member, 1)]
    [InlineData(Outsider, 0)]
    public async Task GetThreads_PrivateThread_OnlyForMembersAndCreator(int userID, int expected)
    {
        var result = await Arrange(PrivateThread()).GetThreadsAsync(userID, null, 1, 10);

        Assert.Equal(expected, result.Items.Count);
        Assert.Equal(expected, result.Total);
    }

    [Fact]
    public async Task GetThreads_LinkedCategory_OpenToEveryone()
    {
        var result = await Arrange(Thread(200, Beers, isPublic: false)).GetThreadsAsync(Outsider, null, 1, 10);

        Assert.Equal(200, Assert.Single(result.Items).ID);
    }

    [Fact]
    public async Task GetThreads_LinkedCategory_WithoutMessages_LeftOut()
    {
        var result = await Arrange(Thread(200, Beers, isPublic: false, messages: 0), Thread(100, messages: 0)).GetThreadsAsync(Outsider, null, 1, 10);

        Assert.Equal(100, Assert.Single(result.Items).ID);
    }

    [Fact]
    public async Task GetThreads_UnknownCategoryOfThread_LeftOut()
    {
        var result = await Arrange(Thread(100, categoryID: 99)).GetThreadsAsync(Outsider, null, 1, 10);

        Assert.Empty(result.Items);
    }

    [Fact]
    public async Task GetThreads_NewestFirst_Paged()
    {
        var interactor = Arrange(Enumerable.Range(1, 12).Select(i => Thread(i, day: i)).ToArray());

        var first = await interactor.GetThreadsAsync(Outsider, null, 1, 10);
        var second = await interactor.GetThreadsAsync(Outsider, null, 2, 10);

        Assert.Equal(12, first.Items[0].ID);
        Assert.Equal(new[] { 2, 1 }, second.Items.Select(t => t.ID));
        Assert.Equal(12, second.Total);
        Assert.Equal(2, second.Page);
        Assert.Equal(10, second.PageSize);
    }

    [Fact]
    public async Task GetThreads_SameTime_HighestIDFirst()
    {
        var result = await Arrange(Thread(1), Thread(2)).GetThreadsAsync(Outsider, null, 1, 10);

        Assert.Equal(new[] { 2, 1 }, result.Items.Select(t => t.ID));
    }

    [Theory]
    [InlineData(9)]
    [InlineData(int.MaxValue)]
    public async Task GetThreads_PageAfterLast_Empty(int page)
    {
        var result = await Arrange(Enumerable.Range(1, 12).Select(i => Thread(i)).ToArray()).GetThreadsAsync(Outsider, null, page, 10);

        Assert.Empty(result.Items);
        Assert.Equal(12, result.Total);
    }

    [Theory]
    [InlineData(0, 10)]
    [InlineData(1, 0)]
    [InlineData(1, 51)]
    public async Task GetThreads_InvalidPaging_Throws(int page, int pageSize)
    {
        var interactor = Arrange();

        await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => interactor.GetThreadsAsync(Outsider, null, page, pageSize));
    }

    [Fact]
    public async Task GetThreads_Category_OnlyItsThreads()
    {
        var result = await Arrange(Thread(100), Thread(200, Beers)).GetThreadsAsync(Outsider, Music, 1, 10);

        Assert.Equal(100, Assert.Single(result.Items).ID);
        Assert.Equal(1, result.Total);
    }

    [Fact]
    public async Task GetThreads_UnknownCategory_Throws()
    {
        var interactor = Arrange();

        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.GetThreadsAsync(Outsider, 99, 1, 10));
    }

    [Theory]
    [InlineData(200, Beers, "/beer/b1", false)]
    [InlineData(201, Beers, "/chat/201", false)]
    [InlineData(100, Music, "/chat/100", true)]
    public async Task GetThreads_HrefAndCanPost(int id, int categoryID, string href, bool canPost)
    {
        var view = Assert.Single((await Arrange(Thread(id, categoryID)).GetThreadsAsync(Outsider, null, 1, 10)).Items);

        Assert.Equal(href, view.Href);
        Assert.Equal(canPost, view.CanPost);
    }

    [Fact]
    public async Task GetThreads_DescribesTheThread()
    {
        var view = Assert.Single((await Arrange(Thread(100, messages: 448, name: "STAR TREK")).GetThreadsAsync(Outsider, null, 1, 10)).Items);

        Assert.Equal("STAR TREK", view.Name);
        Assert.Equal(Music, view.CategoryID);
        Assert.Equal("Tónlist", view.CategoryName);
        Assert.Equal(448, view.MessageCount);
        Assert.Equal(Start, view.LastActivity);
        Assert.Equal("Kromby", view.LastUser?.Username);
    }

    [Fact]
    public async Task GetCategories_CountsOnlyVisibleThreads()
    {
        _categories.Insert(0, new ChatCategory(30, "Hress", true));

        var result = await Arrange(Thread(100, day: 1), PrivateThread(101, day: 5), Thread(200, Beers, day: 3)).GetCategoriesAsync(Outsider);

        // Newest first, and the ones without chats last.
        Assert.Equal(new[] { Beers, Music, 30 }, result.Select(c => c.ID));
        Assert.Equal(new[] { 1, 1, 0 }, result.Select(c => c.ChatCount));
        Assert.Equal(new DateTime?[] { Start.AddDays(3), Start.AddDays(1), null }, result.Select(c => c.LastActivity));
    }

    [Fact]
    public async Task GetCategories_CanCreate_OnlyInPublicOnesThatAreNotLinked()
    {
        _categories.Add(new ChatCategory(30, "Lokað", false));
        _categories[1] = new ChatCategory(Beers, "Ölrýnir", true);

        var result = await Arrange().GetCategoriesAsync(Outsider);

        Assert.Equal(new[] { Music }, result.Where(c => c.CanCreate).Select(c => c.ID));
    }

    [Theory]
    [InlineData(Outsider, 100)]
    [InlineData(Creator, 999)]
    public async Task GetThread_NotVisible_ThrowsNotFound(int userID, int threadID)
    {
        var interactor = Arrange(PrivateThread());

        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.GetThreadAsync(threadID, userID));
    }

    [Fact]
    public async Task GetThread_Member_ReturnsIt()
    {
        var view = await Arrange(PrivateThread()).GetThreadAsync(100, Member);

        Assert.Equal("Spjall 100", view.Name);
        Assert.True(view.CanPost);
    }

    private void ArrangeMessages(params ChatMessageText[] messages) =>
        _dataMock.Setup(d => d.FindMessagesAsync(It.IsAny<IReadOnlyList<IReadOnlyList<string>>>())).ReturnsAsync(messages);

    [Fact]
    public async Task Search_MatchesNameOrMessage()
    {
        ArrangeMessages(new ChatMessageText(1, "Góður bj&oacute;r"), new ChatMessageText(2, "bjór"), new ChatMessageText(2, "annar bjór"));
        var interactor = Arrange(Thread(1), Thread(2, name: "Besti Bjór í heimi", day: 1), Thread(3, name: "Bjórskólinn", day: 2), Thread(4));

        var result = await interactor.SearchAsync(Outsider, "bjór", 1, 10);

        Assert.Equal(new[] { 3, 2, 1 }, result.Items.Select(t => t.ID));
        Assert.Equal(3, result.Total);
    }

    [Fact]
    public async Task Search_AsksForEveryWordInAllForms()
    {
        ArrangeMessages();

        await Arrange().SearchAsync(Outsider, "góður bjór", 1, 10);

        _dataMock.Verify(d => d.FindMessagesAsync(It.Is<IReadOnlyList<IReadOnlyList<string>>>(w =>
            w.Count == 2 && w[0].Contains("góður") && w[1].Contains("bj&oacute;r"))), Times.Once);
    }

    [Fact]
    public async Task Search_IgnoresMatchesInMarkup()
    {
        ArrangeMessages(new ChatMessageText(1, "<b class=\"bjor\">x</b>"));

        var result = await Arrange(Thread(1)).SearchAsync(Outsider, "bjor", 1, 10);

        Assert.Empty(result.Items);
    }

    [Theory]
    [InlineData(Member, 2)]
    [InlineData(Outsider, 0)]
    public async Task Search_PrivateThread_NotFoundByOthers(int userID, int expected)
    {
        ArrangeMessages(new ChatMessageText(100, "leyndarmál"));
        var named = PrivateThread(101);
        named.Name = "Leyndarmál";

        var result = await Arrange(PrivateThread(), named).SearchAsync(userID, "leyndarmál", 1, 10);

        Assert.Equal(expected, result.Total);
    }

    [Fact]
    public async Task Search_Paged()
    {
        ArrangeMessages();
        var interactor = Arrange(Enumerable.Range(1, 12).Select(i => Thread(i, day: i)).ToArray());

        var result = await interactor.SearchAsync(Outsider, "spjall", 2, 10);

        Assert.Equal(new[] { 2, 1 }, result.Items.Select(t => t.ID));
        Assert.Equal(12, result.Total);
    }

    [Fact]
    public async Task CreateThread_TrimsNameAndCreates()
    {
        var interactor = Arrange(Thread(77, name: "Nýtt"));
        _dataMock.Setup(d => d.CreatePublicThreadAsync(Music, "Nýtt", Member, It.IsAny<DateTime>())).ReturnsAsync(77);

        var view = await interactor.CreateThreadAsync(Member, Music, "  Nýtt ");

        Assert.Equal(77, view.ID);
        Assert.Equal("/chat/77", view.Href);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(" ")]
    [InlineData("too long")]
    public async Task CreateThread_InvalidName_Throws(string? name)
    {
        var interactor = Arrange();

        await Assert.ThrowsAsync<ArgumentException>(() => interactor.CreateThreadAsync(Member, Music, name == "too long" ? new string('a', 51) : name));
        VerifyNothingCreated();
    }

    [Theory]
    [InlineData(Beers)]
    [InlineData(30)]
    [InlineData(99)]
    public async Task CreateThread_LinkedPrivateOrUnknownCategory_Throws(int categoryID)
    {
        _categories.Add(new ChatCategory(30, "Lokað", false));
        var interactor = Arrange();

        await Assert.ThrowsAsync<ArgumentException>(() => interactor.CreateThreadAsync(Member, categoryID, "Nýtt"));
        VerifyNothingCreated();
    }

    private void VerifyNothingCreated() =>
        _dataMock.Verify(d => d.CreatePublicThreadAsync(It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);

    [Theory]
    [InlineData(51, 50, true)]
    [InlineData(50, 50, false)]
    [InlineData(0, 0, false)]
    public async Task GetMessages_AsksForOneMore_ReturnsOldestFirst(int stored, int expected, bool hasOlder)
    {
        var interactor = Arrange(Thread(100));
        _dataMock.Setup(d => d.GetMessagesBeforeAsync(100, 500, 51))
            .ReturnsAsync(Enumerable.Range(0, stored).Select(i => new ChatMessage { ID = 499 - i, ThreadID = 100, Text = "a<br />b" }).ToList());

        var page = await interactor.GetMessagesAsync(100, Outsider, 500);

        Assert.Equal(expected, page.Messages.Count);
        Assert.Equal(hasOlder, page.HasOlder);
        Assert.Equal(page.Messages.Select(m => m.ID).Order(), page.Messages.Select(m => m.ID));
        if (expected > 0)
        {
            Assert.Equal(499, page.Messages[^1].ID);
            Assert.Equal("a\nb", page.Messages[0].Text);
        }
    }

    [Fact]
    public async Task Messages_NotVisible_NotFound()
    {
        var interactor = Arrange(PrivateThread());

        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.GetMessagesAsync(100, Outsider, null));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.PostMessageAsync(100, Outsider, "Hæ", null));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.EditMessageAsync(100, 1, Outsider, "Hæ", null));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.DeleteMessageAsync(100, 1, Outsider));
        _messageMock.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Write_LinkedCategory_Forbidden()
    {
        var interactor = Arrange(Thread(200, Beers, isPublic: false));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => interactor.PostMessageAsync(200, Creator, "Hæ", null));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => interactor.EditMessageAsync(200, 1, Creator, "Hæ", null));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => interactor.DeleteMessageAsync(200, 1, Creator));
        _messageMock.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Write_Member_PostsEditsAndDeletes()
    {
        var interactor = Arrange(PrivateThread());
        var message = new ChatMessage { ID = 7, ThreadID = 100, UserID = Member, Username = "Anna", Text = "Hæ", Inserted = Start };
        _messageMock.Setup(d => d.AddMessageAsync(100, Member, "Hæ", null, It.IsAny<DateTime>())).ReturnsAsync(7);
        _messageMock.Setup(d => d.GetMessageAsync(7)).ReturnsAsync(message);
        _messageMock.Setup(d => d.UpdateMessageAsync(100, 7, Member, "Bæ", null, It.IsAny<DateTime>()))
            .Callback(() => { message.Text = "Bæ"; message.Updated = Start.AddDays(1); }).ReturnsAsync(true);
        _messageMock.Setup(d => d.DeleteMessageAsync(100, 7, Member, It.IsAny<DateTime>())).ReturnsAsync(true);

        var posted = await interactor.PostMessageAsync(100, Member, "Hæ", null);
        var edited = await interactor.EditMessageAsync(100, 7, Member, "Bæ", null);
        await interactor.DeleteMessageAsync(100, 7, Member);

        Assert.Equal(new ChatMessageView(7, Member, "Anna", null, "Hæ", null, Start, null), posted);
        Assert.Equal(new ChatMessageView(7, Member, "Anna", null, "Bæ", null, Start, Start.AddDays(1)), edited);
        _messageMock.Verify(d => d.DeleteMessageAsync(100, 7, Member, It.IsAny<DateTime>()), Times.Once);
    }
}
