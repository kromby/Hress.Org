using SkiaSharp;

namespace Ez.Hress.Shared.UseCases;

// An image decoded into native memory, which is freed on dispose.
internal sealed class DecodedImage : IDisposable
{
    private const int DefaultJpegQuality = 75;

    // Each pixel takes 4 bytes of memory, also when the file itself is tiny. The API has about
    // 1.5 GB, and running out of native memory stops the whole process.
    private const long MaxPixels = 100_000_000;
    private const long MaxResizedPixels = 50_000_000;

    private readonly SKBitmap _pixels;
    private readonly ImageMetadata _metadata;

    private DecodedImage(SKBitmap pixels, ImageMetadata metadata)
    {
        _pixels = pixels;
        _metadata = metadata;
    }

    // The width as stored in the file, before the EXIF orientation is applied.
    public int StoredWidth => _pixels.Width;

    // The size when the image is shown upright.
    public int Width => IsSideways ? _pixels.Height : _pixels.Width;
    public int Height => IsSideways ? _pixels.Width : _pixels.Height;

    public DateTime? DateTaken => _metadata.DateTaken;

    private bool IsSideways => _metadata.Orientation >= 5;

    // Throws InvalidDataException if the content isn't an image that can be read.
    public static DecodedImage Load(byte[] content)
    {
        if (content.Length == 0)
            throw new ArgumentException("Can not be empty.", nameof(content));

        using var data = SKData.CreateCopy(content);
        using var codec = SKCodec.Create(data)
            ?? throw new InvalidDataException("The content is not an image in a supported format.");

        if (codec.EncodedFormat is not (SKEncodedImageFormat.Jpeg or SKEncodedImageFormat.Png or SKEncodedImageFormat.Gif or SKEncodedImageFormat.Webp or SKEncodedImageFormat.Bmp))
            throw new InvalidDataException($"The image format {codec.EncodedFormat} is not supported.");

        var stored = codec.Info;
        using var storedColorSpace = stored.ColorSpace;
        if ((long)stored.Width * stored.Height > MaxPixels)
            throw new InvalidDataException($"The image is too large: {stored.Width}x{stored.Height}.");

        using var sRgb = SKColorSpace.CreateSrgb();
        var info = new SKImageInfo(stored.Width, stored.Height, SKColorType.Rgba8888, SKAlphaType.Premul, storedColorSpace ?? sRgb);

        var pixels = new SKBitmap();
        try
        {
            if (!pixels.TryAllocPixels(info))
                throw new InvalidDataException($"Could not allocate memory for a {info.Width}x{info.Height} image.");

            // A JPEG, GIF or WebP that was cut short still shows the part that is there.
            var result = codec.GetPixels(info, pixels.GetPixels());
            bool isPartial = result == SKCodecResult.IncompleteInput && codec.EncodedFormat is SKEncodedImageFormat.Jpeg or SKEncodedImageFormat.Gif or SKEncodedImageFormat.Webp;
            if (result != SKCodecResult.Success && !isPartial)
                throw new InvalidDataException($"The image content is invalid: {result}.");

            pixels.SetImmutable();
            return new DecodedImage(pixels, ImageMetadataReader.Read(content));
        }
        catch
        {
            pixels.Dispose();
            throw;
        }
    }

    // Scales the upright image to cover the size, crops what falls outside around the
    // center, and puts it on a white background. A height of 0 keeps the proportions.
    public byte[] ResizeToJpeg(int width, int height)
    {
        if (height == 0)
            height = (int)MathF.Max(1, MathF.Round((float)Height * width / Width));
        height = Math.Max(1, height);
        if ((long)width * height > MaxResizedPixels)
            throw new InvalidOperationException($"The requested size is too large: {width}x{height}.");

        using var colorSpace = _pixels.ColorSpace;
        var info = new SKImageInfo(width, height, SKColorType.Rgba8888, SKAlphaType.Premul, colorSpace);
        using var surface = SKSurface.Create(info)
            ?? throw new InvalidOperationException($"Could not create a {width}x{height} image.");

        Draw(surface.Canvas, width, height);

        using var pixmap = surface.PeekPixels()
            ?? throw new InvalidOperationException($"Could not read the pixels of a {width}x{height} image.");
        // A color profile is only needed in the file when the colors aren't sRGB.
        using var output = colorSpace.IsSrgb ? pixmap.WithColorSpace(null!) : pixmap.WithColorSpace(colorSpace);
        using var jpeg = output.Encode(new SKJpegEncoderOptions(_metadata.JpegQuality ?? DefaultJpegQuality, Downsampling, SKJpegEncoderAlphaOption.Ignore))
            ?? throw new InvalidOperationException($"Could not encode a {width}x{height} image as JPEG.");
        return jpeg.ToArray();
    }

    public void Dispose() => _pixels.Dispose();

    private SKJpegEncoderDownsample Downsampling => _metadata.JpegSampling switch
    {
        (1, 1) => SKJpegEncoderDownsample.Downsample444,
        (2, 1) => SKJpegEncoderDownsample.Downsample422,
        _ => SKJpegEncoderDownsample.Downsample420,
    };

    private void Draw(SKCanvas canvas, int width, int height)
    {
        // The scaled image covers the target exactly in one direction and is centered in the other.
        float widthScale = width / (float)Width;
        float heightScale = height / (float)Height;
        float scaledWidth = widthScale >= heightScale ? width : MathF.Ceiling(Width * heightScale);
        float scaledHeight = heightScale >= widthScale ? height : MathF.Ceiling(Height * widthScale);

        // JPEG has no transparency: without a background, transparent
        // areas (e.g. a PNG cut-out of a beer can) come out black.
        canvas.Clear(SKColors.White);
        canvas.Translate(MathF.Truncate((width - scaledWidth) / 2), MathF.Truncate((height - scaledHeight) / 2));
        canvas.Scale(scaledWidth / Width, scaledHeight / Height);
        canvas.Concat(UprightMatrix());

        // Mipmaps average all the pixels when scaling down; cubic is sharper when scaling up.
        var sampling = scaledWidth < Width || scaledHeight < Height
            ? new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear)
            : new SKSamplingOptions(SKCubicResampler.CatmullRom);
        using var image = SKImage.FromBitmap(_pixels);
        canvas.DrawImage(image, 0, 0, sampling);
    }

    // Maps the stored pixels to the upright image, for each EXIF orientation.
    private SKMatrix UprightMatrix()
    {
        float w = _pixels.Width;
        float h = _pixels.Height;
        return _metadata.Orientation switch
        {
            2 => new SKMatrix(-1, 0, w, 0, 1, 0, 0, 0, 1),
            3 => new SKMatrix(-1, 0, w, 0, -1, h, 0, 0, 1),
            4 => new SKMatrix(1, 0, 0, 0, -1, h, 0, 0, 1),
            5 => new SKMatrix(0, 1, 0, 1, 0, 0, 0, 0, 1),
            6 => new SKMatrix(0, -1, h, 1, 0, 0, 0, 0, 1),
            7 => new SKMatrix(0, -1, h, -1, 0, w, 0, 0, 1),
            8 => new SKMatrix(0, 1, 0, -1, 0, w, 0, 0, 1),
            _ => SKMatrix.Identity,
        };
    }
}
