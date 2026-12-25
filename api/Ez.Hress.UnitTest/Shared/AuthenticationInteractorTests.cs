using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Shared;

public class AuthenticationInteractorTests
{
    private readonly Mock<IAuthenticationDataAccess> _authMock;
    private readonly Mock<ILogger<AuthenticationInteractor>> _log;
    public AuthenticationInteractorTests()
    {
        _authMock = new();
        _log = new();
    }

    [Fact]
    public async Task CreateMagicCodeOK_TestAsync()
    {
        // ARRANGE
        var userID = 220;
        _authMock.Setup(x => x.SaveMagicCode(userID, It.IsAny<string>(), It.Is<DateTime>(x => x > DateTime.UtcNow && x < DateTime.UtcNow.AddMinutes(3)))).Returns(Task.FromResult(1));
        var authInfo = new AuthenticationInfo("keyKEYkey1234.#keyKEYkey1234.#keyKEYkey1234.#keyKEYkey1234.#", "issuer", "audience", "salt");
        var interactor = new AuthenticationInteractor(authInfo, _authMock.Object, _log.Object);

        // ACT
        var result = await interactor.CreateMagicCodeAsync(userID);

        // ASSERT
        Assert.False(string.IsNullOrWhiteSpace(result));
    }
}
