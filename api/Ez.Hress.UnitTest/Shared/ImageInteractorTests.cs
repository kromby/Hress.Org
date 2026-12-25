using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using Moq;
using SkiaSharp;

namespace Ez.Hress.UnitTest.Shared;

public class ImageInteractorTests
{
    private readonly Mock<IImageInfoDataAccess> _infoMock;
    private readonly Mock<IImageContentDataAccess> _contentHttpMock;
    private readonly Mock<IImageContentDataAccess> _contentBlobMock;
    private readonly Mock<IImageContentDataAccess> _contentRelativeMock;        
    private readonly Mock<ILogger<ImageInteractor>> _log;
    
    public ImageInteractorTests()
    {
        _infoMock = new();
        _contentHttpMock = new(MockBehavior.Strict);
        _contentHttpMock.Setup(c => c.Prefix).Returns("http");
        _contentBlobMock = new(MockBehavior.Strict);
        _contentBlobMock.Setup(c => c.Prefix).Returns("blob");
        _contentRelativeMock = new(MockBehavior.Strict);
        _contentRelativeMock.Setup(c => c.Prefix).Returns("~/");
        _log = new();
    }

    [Fact]
    public async Task GetContentHttpOK_TestAsync()
    {
        // ARRANGE
        ImageEntity? entity = new(1979, "Test", "https://asdfkjasf.com") { };
        _infoMock.Setup(i => i.GetImage(It.IsAny<int>())).Returns(Task.FromResult<ImageEntity?>(entity));
        _contentHttpMock.Setup(c => c.GetContent(It.Is<string>(entity.PhotoUrl, StringComparer.Ordinal))).Returns(Task.FromResult<byte[]?>(new [] { new byte() }));
        var contentList = new List<IImageContentDataAccess>() { _contentHttpMock.Object, _contentBlobMock.Object, _contentRelativeMock.Object };
        var interactor = new ImageInteractor(_infoMock.Object, contentList, _log.Object);

        // ACT
        var result = await interactor.GetContentAsync(1979, 250,250);

        // ASSERT
        Assert.NotNull(result);
        Assert.NotNull(result.Content);
        _contentHttpMock.Verify();
    }

    [Fact]
    public async Task GetContent_ResizedTransparentPng_HasWhiteBackground()
    {
        // ARRANGE - a fully transparent PNG, like a cut-out of a beer can.
        var png = TestImages.Create(20, 40, SKEncodedImageFormat.Png, canvas => canvas.Clear(SKColors.Transparent));
        ImageEntity? entity = new(279076, "Tuborg Lille Jul", "https://example.com/tuborg.png") { };
        _infoMock.Setup(i => i.GetImage(It.IsAny<int>())).Returns(Task.FromResult<ImageEntity?>(entity));
        _contentHttpMock.Setup(c => c.GetContent(entity.PhotoUrl)).Returns(Task.FromResult<byte[]?>(png));
        var contentList = new List<IImageContentDataAccess>() { _contentHttpMock.Object, _contentBlobMock.Object, _contentRelativeMock.Object };
        var interactor = new ImageInteractor(_infoMock.Object, contentList, _log.Object);

        // ACT
        var result = await interactor.GetContentAsync(279076, 10, 0);

        // ASSERT - resized to JPEG, with white (not black) where it was transparent.
        Assert.NotNull(result?.Content);
        using var jpeg = SKBitmap.Decode(result.Content);
        Assert.Equal(10, jpeg.Width);
        Assert.Equal(20, jpeg.Height);
        AssertColor(SKColors.White, jpeg.GetPixel(5, 10));
    }

    [Fact]
    public async Task GetContentBlobOK_TestAsync()
    {
        // ARRANGE
        ImageEntity? entity = new(1979, "Test", "BLOB://asdfkjasf.com") { };
        _infoMock.Setup(i => i.GetImage(It.IsAny<int>())).Returns(Task.FromResult<ImageEntity?>(entity));
        _contentBlobMock.Setup(c => c.GetContent(It.Is<string>(entity.PhotoUrl, StringComparer.Ordinal))).Returns(Task.FromResult<byte[]?>(new [] { new byte() }));
        var contentList = new List<IImageContentDataAccess>() { _contentHttpMock.Object, _contentBlobMock.Object, _contentRelativeMock.Object };
        var interactor = new ImageInteractor(_infoMock.Object, contentList, _log.Object);

        // ACT
        var result = await interactor.GetContentAsync(1979, 350,350);

        // ASSERT
        Assert.NotNull(result);
        Assert.NotNull(result.Content);
        _contentBlobMock.Verify();
    }

    [Fact]
    public async Task GetContentRelativeOK_TestAsync()
    {
        // ARRANGE
        ImageEntity? entity = new(1979, "Test", "~/images/external/prump.png") { };
        _infoMock.Setup(i => i.GetImage(It.IsAny<int>())).Returns(Task.FromResult<ImageEntity?>(entity));
        _contentRelativeMock.Setup(c => c.GetContent(It.Is<string>(entity.PhotoUrl, StringComparer.Ordinal))).Returns(Task.FromResult<byte[]?>(new [] { new byte() }));
        var contentList = new List<IImageContentDataAccess>() { _contentHttpMock.Object, _contentBlobMock.Object, _contentRelativeMock.Object };
        var interactor = new ImageInteractor(_infoMock.Object, contentList, _log.Object);

        // ACT
        var result = await interactor.GetContentAsync(1979, 500,500);

        // ASSERT
        Assert.NotNull(result);
        Assert.NotNull(result.Content);
        _contentBlobMock.Verify();
    }

    [Fact]
    public async Task SaveBeerContainer_SetsBlobBeerPhotoUrl()
    {
        // ARRANGE
        var blobSaveMock = new Mock<IImageContentDataAccess>();
        blobSaveMock.Setup(c => c.Prefix).Returns("blob:/");
        blobSaveMock.Setup(c => c.Save(It.IsAny<string>(), It.IsAny<byte[]>(), It.IsAny<int>())).Returns(Task.CompletedTask);

        ImageEntity? savedEntity = null;
        _infoMock.Setup(i => i.Save(It.IsAny<ImageEntity>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>()))
            .Callback<ImageEntity, int, int, int>((e, _, _, _) => savedEntity = e)
            .ReturnsAsync(42);

        var png = TestImages.Create(1, 1, SKEncodedImageFormat.Png, canvas => canvas.Clear(SKColors.Transparent));
        var entity = new ImageEntity(0, "x", "") { Content = png, Container = ImageContainer.Beer };
        var interactor = new ImageInteractor(_infoMock.Object, new List<IImageContentDataAccess> { blobSaveMock.Object }, _log.Object);

        // ACT
        var result = await interactor.SaveAsync(entity, 7);

        // ASSERT
        Assert.Equal(42, result.ID);
        Assert.NotNull(savedEntity);
        Assert.StartsWith("BLOB:/beer/", savedEntity.PhotoUrl);
        blobSaveMock.Verify(c => c.Save("beer", It.IsAny<byte[]>(), 42), Times.Once);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ImageExists_ReturnsWhetherImageExists(bool exists)
    {
        // ARRANGE
        _infoMock.Setup(i => i.ImageExistsAsync(55)).ReturnsAsync(exists);
        var interactor = new ImageInteractor(_infoMock.Object, new List<IImageContentDataAccess>(), _log.Object);

        // ACT
        var result = await interactor.ImageExistsAsync(55);

        // ASSERT
        Assert.Equal(exists, result);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task ImageExists_InvalidID_FalseWithoutLookup(int id)
    {
        // ARRANGE
        var interactor = new ImageInteractor(_infoMock.Object, new List<IImageContentDataAccess>(), _log.Object);

        // ACT
        var result = await interactor.ImageExistsAsync(id);

        // ASSERT
        Assert.False(result);
        _infoMock.Verify(i => i.ImageExistsAsync(It.IsAny<int>()), Times.Never);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    [InlineData(5)]
    [InlineData(6)]
    [InlineData(7)]
    [InlineData(8)]
    public async Task GetContent_ExifOrientation_IsUpright(int orientation)
    {
        // ARRANGE - upright, the photo is 80x40 with a different color in each corner.
        var photo = TestImages.CreatePhoto(orientation);

        // ACT
        using var result = await GetResizedAsync(photo, 40, 0);

        // ASSERT
        AssertFourColors(result, 40, 20);
    }

    [Theory]
    [InlineData(SKEncodedImageFormat.Png)]
    [InlineData(SKEncodedImageFormat.Webp)]
    public async Task GetContent_ExifOrientationInOtherFormats_IsUpright(SKEncodedImageFormat format)
    {
        using var result = await GetResizedAsync(TestImages.CreatePhoto(6, format), 40, 0);

        AssertFourColors(result, 40, 20);
    }

    [Fact]
    public async Task GetContent_BigEndianExif_IsUpright()
    {
        using var result = await GetResizedAsync(TestImages.CreatePhoto(6, bigEndian: true), 40, 0);

        AssertFourColors(result, 40, 20);
    }

    [Fact]
    public async Task GetContent_MarkerWithoutLengthBeforeExif_IsUpright()
    {
        var photo = TestImages.CreatePhoto(6);

        using var result = await GetResizedAsync([.. photo[..2], 0xFF, 0x01, .. photo[2..]], 40, 0);

        AssertFourColors(result, 40, 20);
    }

    [Theory]
    [InlineData(100, 0, 100, 67)] // The height follows from the width, rounded
    [InlineData(100, 100, 100, 100)]
    [InlineData(50, 120, 50, 120)]
    [InlineData(500, 0, 500, 333)]
    [InlineData(5000, 0, 600, 400)] // At most twice the original width
    [InlineData(5000, 10, 600, 10)]
    [InlineData(1, 0, 1, 1)]
    [InlineData(100, -5, 100, 1)]
    public async Task GetContent_Resized_HasExpectedSize(int width, int height, int expectedWidth, int expectedHeight)
    {
        var png = TestImages.Create(300, 200, SKEncodedImageFormat.Png, canvas => canvas.Clear(SKColors.Teal));

        using var result = await GetResizedAsync(png, width, height);

        Assert.Equal((expectedWidth, expectedHeight), (result.Width, result.Height));
    }

    [Fact]
    public async Task GetContent_SidewaysPhoto_IsLimitedByTheStoredWidth()
    {
        // Stored as 40x80 and shown as 80x40: the limit is twice 40.
        using var result = await GetResizedAsync(TestImages.CreatePhoto(6), 5000, 0);

        Assert.Equal((80, 40), (result.Width, result.Height));
    }

    [Theory]
    [InlineData(300, 100)]
    [InlineData(100, 300)]
    public async Task GetContent_OtherProportions_CropsAroundTheCenter(int width, int height)
    {
        // ARRANGE - a green square in the middle, and red where it is cropped.
        var png = TestImages.Create(width, height, SKEncodedImageFormat.Png, canvas =>
        {
            canvas.Clear(SKColors.Red);
            canvas.DrawRect((width - 100) / 2, (height - 100) / 2, 100, 100, new SKPaint { Color = SKColors.Lime });
        });

        // ACT
        using var result = await GetResizedAsync(png, 50, 50);

        // ASSERT
        Assert.Equal((50, 50), (result.Width, result.Height));
        foreach (var (x, y) in new[] { (4, 4), (45, 4), (4, 45), (45, 45), (25, 25) })
            AssertColor(SKColors.Lime, result.GetPixel(x, y));
    }

    [Fact]
    public async Task GetContent_HalfTransparent_IsBlendedWithWhite()
    {
        var png = TestImages.Create(40, 40, SKEncodedImageFormat.Png, canvas => canvas.Clear(new SKColor(255, 0, 0, 128)));

        using var result = await GetResizedAsync(png, 20, 0);

        AssertColor(new SKColor(255, 127, 127), result.GetPixel(10, 10));
    }

    [Fact]
    public async Task GetContent_Downscaled_AveragesThePixels()
    {
        // ARRANGE - thin black and white lines. Without good downscaling they become black or white.
        var png = TestImages.Create(400, 400, SKEncodedImageFormat.Png, canvas =>
        {
            canvas.Clear(SKColors.White);
            for (int x = 0; x < 400; x += 2)
                canvas.DrawRect(x, 0, 1, 400, new SKPaint { Color = SKColors.Black });
        });

        // ACT
        using var result = await GetResizedAsync(png, 50, 0);

        // ASSERT
        foreach (int x in new[] { 10, 11, 24, 25, 38 })
            AssertColor(new SKColor(127, 127, 127), result.GetPixel(x, 25));
    }

    [Theory]
    [InlineData(50)]
    [InlineData(75)]
    [InlineData(92)]
    public async Task GetContent_Jpeg_KeepsTheQuality(int quality)
    {
        // ARRANGE
        var jpeg = TestImages.Create(80, 80, SKEncodedImageFormat.Jpeg, canvas => canvas.Clear(SKColors.Teal), quality);

        // ACT
        var result = await GetContentAsync(jpeg, 40, 0);

        // ASSERT
        Assert.Equal(TestImages.QuantizationTable(jpeg), TestImages.QuantizationTable(result));
        AssertSize(result, 40, 40);
    }

    [Theory]
    [InlineData(SKJpegEncoderDownsample.Downsample444, 0x11)]
    [InlineData(SKJpegEncoderDownsample.Downsample422, 0x21)]
    [InlineData(SKJpegEncoderDownsample.Downsample420, 0x22)]
    public async Task GetContent_Jpeg_KeepsTheColorDetail(SKJpegEncoderDownsample downsample, byte sampling)
    {
        var result = await GetContentAsync(TestImages.CreateJpeg(downsample), 40, 0);

        Assert.Equal(sampling, TestImages.Sampling(result));
        AssertSize(result, 40, 40);
    }

    [Fact]
    public async Task GetContent_Png_BecomesJpegWithQuality75()
    {
        // ARRANGE
        var png = TestImages.Create(80, 80, SKEncodedImageFormat.Png, canvas => canvas.Clear(SKColors.Teal));
        var jpeg75 = TestImages.Create(80, 80, SKEncodedImageFormat.Jpeg, canvas => canvas.Clear(SKColors.Teal), 75);

        // ACT
        var result = await GetContentAsync(png, 40, 0);

        // ASSERT
        Assert.Equal(TestImages.QuantizationTable(jpeg75), TestImages.QuantizationTable(result));
        AssertSize(result, 40, 40);
    }

    [Fact]
    public async Task GetContent_WideGamutPhoto_KeepsTheColorProfile()
    {
        // ARRANGE - phones save photos in the Display P3 color space.
        using var displayP3 = SKColorSpace.CreateRgb(SKColorSpaceTransferFn.Srgb, SKColorSpaceXyz.DisplayP3);
        using var bitmap = new SKBitmap(new SKImageInfo(40, 40, SKColorType.Rgba8888, SKAlphaType.Premul, displayP3));
        bitmap.Erase(SKColors.Teal);
        using var photo = bitmap.Encode(SKEncodedImageFormat.Jpeg, 90);

        // ACT
        var result = await GetContentAsync(photo.ToArray(), 20, 0);

        // ASSERT
        using var codec = SKCodec.Create(new MemoryStream(result));
        Assert.False(codec.Info.ColorSpace.IsSrgb);
        AssertSize(result, 20, 20);
    }

    [Fact]
    public async Task GetContent_WithoutWidth_ReturnsTheStoredFile()
    {
        var photo = TestImages.CreatePhoto(6);

        Assert.Same(photo, await GetContentAsync(photo, 0, 0));
    }

    [Fact]
    public async Task GetContent_InvalidImage_ReturnsTheStoredFile()
    {
        var truncatedPng = TestImages.CreateNoise(100, 100, SKEncodedImageFormat.Png)[..5000];

        foreach (byte[] content in new[] { [], [0], "not an image"u8.ToArray(), truncatedPng })
            Assert.Same(content, await GetContentAsync(content, 50, 0));
    }

    [Fact]
    public async Task GetContent_TooHighForJpeg_ReturnsTheStoredFile()
    {
        var png = TestImages.Create(10, 10, SKEncodedImageFormat.Png, canvas => canvas.Clear(SKColors.Teal));

        Assert.Same(png, await GetContentAsync(png, 10, 66000));
    }

    [Fact]
    public async Task GetContent_TooManyPixelsRequested_ReturnsTheStoredFile()
    {
        var png = TestImages.Create(4000, 10, SKEncodedImageFormat.Png, canvas => canvas.Clear(SKColors.Teal));

        Assert.Same(png, await GetContentAsync(png, 4000, 20000));
    }

    [Fact]
    public async Task GetContent_ExtremeProportions_StillShowsTheImage()
    {
        // Scaled to cover the height, the image is wider than an int can hold.
        var png = TestImages.Create(40000, 1, SKEncodedImageFormat.Png, canvas => canvas.Clear(SKColors.Teal));

        using var result = await GetResizedAsync(png, 10, 60000);

        Assert.Equal((10, 60000), (result.Width, result.Height));
        AssertColor(SKColors.Teal, result.GetPixel(5, 30000));
    }

    [Theory]
    [InlineData(1, 80, 40)]
    [InlineData(3, 80, 40)]
    [InlineData(6, 80, 40)]
    [InlineData(8, 80, 40)]
    public async Task Save_SavesTheUprightSizeAndTheUnchangedFile(int orientation, int width, int height)
    {
        // ARRANGE
        var photo = TestImages.CreatePhoto(orientation);

        // ACT
        var blobMock = await SaveAsync(photo);

        // ASSERT
        _infoMock.Verify(i => i.Save(It.IsAny<ImageEntity>(), 20, height, width), Times.Once);
        blobMock.Verify(c => c.Save("album", photo, 42), Times.Once);
    }

    [Theory]
    [InlineData(SKEncodedImageFormat.Jpeg, false)]
    [InlineData(SKEncodedImageFormat.Jpeg, true)]
    [InlineData(SKEncodedImageFormat.Png, false)]
    [InlineData(SKEncodedImageFormat.Webp, false)]
    public async Task Save_WithExifDate_UsesTheDateTaken(SKEncodedImageFormat format, bool bigEndian)
    {
        await SaveAsync(TestImages.CreatePhoto(1, format, "2019:07:20 14:30:15", bigEndian));

        _infoMock.Verify(i => i.Save(It.Is<ImageEntity>(e => e.Inserted == new DateTime(2019, 7, 20, 14, 30, 15)), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>()));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("0000:00:00 00:00:00")]
    public async Task Save_WithoutValidExifDate_UsesNow(string? dateTaken)
    {
        await SaveAsync(TestImages.CreatePhoto(1, SKEncodedImageFormat.Jpeg, dateTaken));

        _infoMock.Verify(i => i.Save(It.Is<ImageEntity>(e => e.Inserted > DateTime.UtcNow.AddMinutes(-1)), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>()));
    }

    [Fact]
    public async Task Save_InvalidImage_ThrowsAndSavesNothing()
    {
        var truncatedPng = TestImages.CreateNoise(100, 100, SKEncodedImageFormat.Png)[..5000];

        foreach (byte[] content in new[] { [0], "not an image"u8.ToArray(), truncatedPng })
        {
            // An ArgumentException would become a 400 response.
            var exception = await Assert.ThrowsAnyAsync<Exception>(() => SaveAsync(content));
            Assert.IsNotAssignableFrom<ArgumentException>(exception);
        }

        await Assert.ThrowsAnyAsync<ArgumentException>(() => SaveAsync([]));
        _infoMock.Verify(i => i.Save(It.IsAny<ImageEntity>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task Save_SmallFileWithHugeImage_IsRejectedBeforeDecoding()
    {
        var exception = await Assert.ThrowsAsync<InvalidDataException>(() => SaveAsync(TestImages.CreatePngClaiming(20000, 20000)));

        Assert.Contains("too large", exception.Message);
    }

    [Theory]
    [InlineData(SKEncodedImageFormat.Jpeg)]
    [InlineData(SKEncodedImageFormat.Webp)]
    public async Task Save_TruncatedPhoto_IsAccepted(SKEncodedImageFormat format)
    {
        var photo = TestImages.CreateNoise(100, 60, format);

        await SaveAsync(photo[..(photo.Length / 2)]);

        _infoMock.Verify(i => i.Save(It.IsAny<ImageEntity>(), 20, 60, 100), Times.Once);
    }

    private async Task<byte[]> GetContentAsync(byte[] stored, int width, int height)
    {
        _infoMock.Setup(i => i.GetImage(1)).ReturnsAsync(new ImageEntity(1, "Test", "https://example.com/1"));
        _contentHttpMock.Setup(c => c.GetContent("https://example.com/1")).ReturnsAsync(stored);
        var interactor = new ImageInteractor(_infoMock.Object, new List<IImageContentDataAccess> { _contentHttpMock.Object }, _log.Object);

        var result = await interactor.GetContentAsync(1, width, height);

        Assert.NotNull(result?.Content);
        return result.Content;
    }

    private async Task<SKBitmap> GetResizedAsync(byte[] stored, int width, int height)
    {
        var content = await GetContentAsync(stored, width, height);
        Assert.NotSame(stored, content);
        Assert.Equal([0xFF, 0xD8], content[..2]); // JPEG
        return SKBitmap.Decode(content);
    }

    private static void AssertSize(byte[] content, int width, int height)
    {
        using var bitmap = SKBitmap.Decode(content);
        Assert.Equal((width, height), (bitmap.Width, bitmap.Height));
    }

    private async Task<Mock<IImageContentDataAccess>> SaveAsync(byte[] content)
    {
        var blobMock = new Mock<IImageContentDataAccess>();
        blobMock.Setup(c => c.Prefix).Returns("blob:/");
        _infoMock.Setup(i => i.Save(It.IsAny<ImageEntity>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>())).ReturnsAsync(42);
        var interactor = new ImageInteractor(_infoMock.Object, new List<IImageContentDataAccess> { blobMock.Object }, _log.Object);

        await interactor.SaveAsync(new ImageEntity(0, "Test", "") { Content = content, Container = ImageContainer.Album }, 7);

        return blobMock;
    }

    private static void AssertFourColors(SKBitmap image, int width, int height)
    {
        Assert.Equal((width, height), (image.Width, image.Height));
        AssertColor(SKColors.Red, image.GetPixel(width / 4, height / 4));
        AssertColor(SKColors.Lime, image.GetPixel(width * 3 / 4, height / 4));
        AssertColor(SKColors.Blue, image.GetPixel(width / 4, height * 3 / 4));
        AssertColor(SKColors.Yellow, image.GetPixel(width * 3 / 4, height * 3 / 4));
    }

    private static void AssertColor(SKColor expected, SKColor actual)
    {
        const int Tolerance = 20;
        Assert.True(
            Math.Abs(expected.Red - actual.Red) <= Tolerance
            && Math.Abs(expected.Green - actual.Green) <= Tolerance
            && Math.Abs(expected.Blue - actual.Blue) <= Tolerance,
            $"Expected {expected}, got {actual}");
    }
}
