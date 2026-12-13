using Ez.Hress.BeerRater.Entities;

namespace Ez.Hress.UnitTest.BeerRater;

public class BeerAdminsTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(",,")]
    public void MissingOrEmpty_NobodyIsAdmin(string? setting)
    {
        var admins = new BeerAdmins(setting);

        Assert.False(admins.IsAdmin(2630));
        Assert.False(admins.IsAdmin(0));
    }

    [Fact]
    public void List_EveryListedUserIsAdmin()
    {
        var admins = new BeerAdmins("2630,12");

        Assert.True(admins.IsAdmin(2630));
        Assert.True(admins.IsAdmin(12));
        Assert.False(admins.IsAdmin(13));
    }

    [Fact]
    public void Spaces_AreIgnored()
    {
        var admins = new BeerAdmins(" 2630 ,  12 ,");

        Assert.True(admins.IsAdmin(2630));
        Assert.True(admins.IsAdmin(12));
    }

    [Fact]
    public void BadEntries_AreSkipped()
    {
        var admins = new BeerAdmins("abc,2630,1.5,99999999999,-4,0,12x,12");

        Assert.True(admins.IsAdmin(2630));
        Assert.True(admins.IsAdmin(12));
        Assert.False(admins.IsAdmin(-4));
        Assert.False(admins.IsAdmin(0));
        Assert.False(admins.IsAdmin(1));
    }
}
