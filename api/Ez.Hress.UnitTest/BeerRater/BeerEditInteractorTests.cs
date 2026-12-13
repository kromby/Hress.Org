using Ez.Hress.BeerRater.Entities;
using Ez.Hress.BeerRater.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.BeerRater;

public class BeerEditInteractorTests
{
    private const int Admin = 2630;
    private const int Member = 99;
    private static readonly DateTime Registered = new(2025, 11, 20, 18, 30, 0, DateTimeKind.Utc);

    private readonly Mock<IBeerDataAccess> _beerMock = new();
    private Beer? _updated;

    private static Beer Stored(string id, string name, string producer = "Carlsberg", int? imageID = null) => new()
    {
        ID = id,
        Name = name,
        Producer = producer,
        Country = "Danmörk",
        AlcoholPercentage = 5.6,
        Style = "Lager",
        ImageID = imageID,
        RegisteredBy = 12,
        RegisteredAt = Registered
    };

    private static NewBeer Edit(string name = "Jóla Kaldi", string producer = "Kaldi", int? imageID = null) => new()
    {
        Name = name,
        Producer = producer,
        Country = "Ísland",
        AlcoholPercentage = 6.2,
        ImageID = imageID
    };

    private BeerEditInteractor Arrange(IList<Beer>? beers = null)
    {
        beers ??= new List<Beer>
        {
            Stored("1", "Jóla Kaldi", "Kaldi", imageID: 77),
            Stored("2", "Jólabjór"),
            Stored("3", "Tuborg Lille Jul", "Tuborg")
        };
        _beerMock.Setup(d => d.GetBeersAsync()).ReturnsAsync(beers);
        _beerMock.Setup(d => d.UpdateBeerAsync(It.IsAny<Beer>()))
            .Callback<Beer>(b => _updated = b)
            .Returns(Task.CompletedTask);

        return new BeerEditInteractor(_beerMock.Object, new BeerAdmins($"{Admin},12"), Mock.Of<ILogger<BeerEditInteractor>>());
    }

    [Fact]
    public void Permissions_SaysWhetherUserCanEdit()
    {
        var interactor = Arrange();

        Assert.True(interactor.GetPermissions(Admin).CanEditBeers);
        Assert.False(interactor.GetPermissions(Member).CanEditBeers);
    }

    [Fact]
    public void EnsureCanEdit_NonAdmin_Throws()
    {
        var interactor = Arrange();

        Assert.Throws<UnauthorizedAccessException>(() => interactor.EnsureCanEdit(Member));
        interactor.EnsureCanEdit(Admin);
    }

    [Fact]
    public async Task Update_NonAdmin_ThrowsUnauthorized_WithoutTouchingData()
    {
        var interactor = Arrange();

        // Even an invalid body is rejected as forbidden, not as a bad request.
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => interactor.UpdateAsync("1", new NewBeer(), Member));

        _beerMock.Verify(d => d.GetBeersAsync(), Times.Never);
        _beerMock.Verify(d => d.UpdateBeerAsync(It.IsAny<Beer>()), Times.Never);
    }

    [Fact]
    public async Task Update_UnknownBeer_ThrowsKeyNotFound()
    {
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Arrange().UpdateAsync("nope", Edit(), Admin));

        _beerMock.Verify(d => d.UpdateBeerAsync(It.IsAny<Beer>()), Times.Never);
    }

    [Theory]
    [InlineData("", "P", "C", 5.0, null, null)]
    [InlineData("N", " ", "C", 5.0, null, null)]
    [InlineData("N", "P", "", 5.0, null, null)]
    [InlineData("N", "P", "C", null, null, null)]
    [InlineData("N", "P", "C", 0.0, null, null)]
    [InlineData("N", "P", "C", 20.1, null, null)]
    [InlineData("NAME101", "P", "C", 5.0, null, null)]
    [InlineData("N", "P", "C", 5.0, "DESC2001", null)]
    [InlineData("N", "P", "C", 5.0, null, "vinbudin.is/vara/1")]
    [InlineData("N", "P", "C", 5.0, null, "http://vinbudin.is/x")]
    public async Task Update_Invalid_ThrowsArgument_WithoutSaving(string name, string producer, string country, double? abv, string? description, string? url)
    {
        var edit = new NewBeer
        {
            Name = name == "NAME101" ? new string('n', 101) : name,
            Producer = producer,
            Country = country,
            AlcoholPercentage = abv,
            Description = description == "DESC2001" ? new string('d', 2001) : description,
            VinbudinUrl = url
        };

        await Assert.ThrowsAsync<ArgumentException>(() => Arrange().UpdateAsync("1", edit, Admin));

        _beerMock.Verify(d => d.UpdateBeerAsync(It.IsAny<Beer>()), Times.Never);
    }

    [Fact]
    public async Task Update_SameNameAndProducerAsAnotherBeer_ThrowsDuplicate()
    {
        // Beer 1 renamed to match beer 2, with different case and spacing.
        var ex = await Assert.ThrowsAsync<DuplicateBeerException>(() => Arrange().UpdateAsync("1", Edit("  JÓLABJÓR ", "carlsberg"), Admin));

        Assert.Equal("2", ex.Existing.ID);
        _beerMock.Verify(d => d.UpdateBeerAsync(It.IsAny<Beer>()), Times.Never);
    }

    [Fact]
    public async Task Update_KeepingOwnName_IsAllowed()
    {
        var result = await Arrange().UpdateAsync("1", Edit("Jóla Kaldi", "Kaldi"), Admin);

        Assert.Equal("Jóla Kaldi", result.Name);
        _beerMock.Verify(d => d.UpdateBeerAsync(It.IsAny<Beer>()), Times.Once);
    }

    [Fact]
    public async Task Update_SavesTrimmedFields_AndClearsBlankOptionals()
    {
        var edit = new NewBeer
        {
            Name = "  Jóla Kaldi Dökkur ",
            Producer = " Kaldi ",
            Country = " Ísland ",
            AlcoholPercentage = 6.2,
            Style = "  ",
            Description = " Dökkur jólabjór ",
            VinbudinUrl = " https://www.vinbudin.is/x "
        };

        var result = await Arrange().UpdateAsync("1", edit, Admin);

        Assert.Same(result, _updated);
        Assert.Equal("Jóla Kaldi Dökkur", result.Name);
        Assert.Equal("Kaldi", result.Producer);
        Assert.Equal("Ísland", result.Country);
        Assert.Equal(6.2, result.AlcoholPercentage);
        Assert.Null(result.Style);
        Assert.Equal("Dökkur jólabjór", result.Description);
        Assert.Equal("https://www.vinbudin.is/x", result.VinbudinUrl);
    }

    [Fact]
    public async Task Update_NoImageID_KeepsCurrentPhoto()
    {
        var result = await Arrange().UpdateAsync("1", Edit(imageID: null), Admin);

        Assert.Equal(77, result.ImageID);
        Assert.Equal(77, _updated!.ImageID);
    }

    [Fact]
    public async Task Update_ImageID_ReplacesPhoto()
    {
        var result = await Arrange().UpdateAsync("1", Edit(imageID: 123), Admin);

        Assert.Equal(123, result.ImageID);
        Assert.Equal(123, _updated!.ImageID);
    }

    [Fact]
    public async Task Update_KeepsIDAndRegistration()
    {
        var result = await Arrange().UpdateAsync("1", Edit("Nýtt nafn"), Admin);

        Assert.Equal("1", result.ID);
        Assert.Equal(12, result.RegisteredBy);
        Assert.Equal(Registered, result.RegisteredAt);
        Assert.Equal("1", _updated!.ID);
        Assert.Equal(12, _updated.RegisteredBy);
        Assert.Equal(Registered, _updated.RegisteredAt);
    }

    [Fact]
    public async Task Update_StorageLosesBeer_PropagatesKeyNotFound()
    {
        var interactor = Arrange();
        _beerMock.Setup(d => d.UpdateBeerAsync(It.IsAny<Beer>())).ThrowsAsync(new KeyNotFoundException());

        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.UpdateAsync("1", Edit(), Admin));
    }
}
