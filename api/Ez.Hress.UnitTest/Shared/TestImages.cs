using System.Buffers.Binary;
using System.IO.Hashing;
using System.Text;
using SkiaSharp;

namespace Ez.Hress.UnitTest.Shared;

// Image files for tests.
internal static class TestImages
{
    public static byte[] Create(int width, int height, SKEncodedImageFormat format, Action<SKCanvas> draw, int quality = 95)
    {
        using var bitmap = new SKBitmap(width, height);
        using (var canvas = new SKCanvas(bitmap))
        {
            draw(canvas);
        }

        using var data = bitmap.Encode(format, quality);
        return data.ToArray();
    }

    // Random pixels, which make a file that is large enough to cut short.
    public static byte[] CreateNoise(int width, int height, SKEncodedImageFormat format)
    {
        var random = new Random(1);
        return Create(width, height, format, canvas =>
        {
            for (int y = 0; y < height; y++)
            {
                for (int x = 0; x < width; x++)
                    canvas.DrawPoint(x, y, new SKColor((uint)random.Next() | 0xFF000000));
            }
        });
    }

    // A photo that is 80x40 when shown upright: red and green above blue and yellow.
    // The pixels are stored the way a camera held in the given EXIF orientation does.
    public static byte[] CreatePhoto(int orientation, SKEncodedImageFormat format = SKEncodedImageFormat.Jpeg, string? dateTaken = null, bool bigEndian = false)
    {
        // Where the first stored row and column are in the upright image, according to the EXIF standard.
        var (rowsFrom, columnsFrom) = orientation switch
        {
            1 => ("top", "left"),
            2 => ("top", "right"),
            3 => ("bottom", "right"),
            4 => ("bottom", "left"),
            5 => ("left", "top"),
            6 => ("right", "top"),
            7 => ("right", "bottom"),
            8 => ("left", "bottom"),
            _ => throw new ArgumentOutOfRangeException(nameof(orientation)),
        };
        bool sideways = orientation >= 5;
        int width = sideways ? 40 : 80;
        int height = sideways ? 80 : 40;

        var image = Create(width, height, format, canvas =>
        {
            foreach (bool firstRows in new[] { true, false })
            {
                foreach (bool firstColumns in new[] { true, false })
                {
                    string[] sides = [firstRows ? rowsFrom : Opposite(rowsFrom), firstColumns ? columnsFrom : Opposite(columnsFrom)];
                    var color = (sides.Contains("top"), sides.Contains("left")) switch
                    {
                        (true, true) => SKColors.Red,
                        (true, false) => SKColors.Lime,
                        (false, true) => SKColors.Blue,
                        (false, false) => SKColors.Yellow,
                    };
                    canvas.DrawRect(firstColumns ? 0 : width / 2, firstRows ? 0 : height / 2, width / 2, height / 2, new SKPaint { Color = color });
                }
            }
        }, 100);

        return AddExif(image, format, width, height, CreateExif(orientation, dateTaken, bigEndian));
    }

    // The first quantization table of a JPEG, which decides the quality.
    public static byte[] QuantizationTable(byte[] jpeg)
    {
        int marker = jpeg.AsSpan().IndexOf((ReadOnlySpan<byte>)[0xFF, 0xDB]);
        return jpeg[(marker + 5)..(marker + 69)];
    }

    public static byte[] CreateJpeg(SKJpegEncoderDownsample downsample)
    {
        using var bitmap = new SKBitmap(80, 80);
        bitmap.Erase(SKColors.Teal);
        using var pixmap = bitmap.PeekPixels();
        using var data = pixmap.Encode(new SKJpegEncoderOptions(90, downsample, SKJpegEncoderAlphaOption.Ignore));
        return data.ToArray();
    }

    // The sampling factors of the first (luma) component of a baseline JPEG, e.g. 0x22 for 4:2:0.
    public static byte Sampling(byte[] jpeg)
    {
        int marker = jpeg.AsSpan().IndexOf((ReadOnlySpan<byte>)[0xFF, 0xC0]);
        return jpeg[marker + 11];
    }

    // A tiny PNG whose header says that it has the given size.
    public static byte[] CreatePngClaiming(int width, int height)
    {
        var png = Create(1, 1, SKEncodedImageFormat.Png, canvas => canvas.Clear(SKColors.Teal));
        BinaryPrimitives.WriteInt32BigEndian(png.AsSpan(16), width);
        BinaryPrimitives.WriteInt32BigEndian(png.AsSpan(20), height);
        BinaryPrimitives.WriteUInt32BigEndian(png.AsSpan(29), Crc32.HashToUInt32(png.AsSpan(12, 17)));
        return png;
    }

    private static string Opposite(string side) => side switch
    {
        "top" => "bottom",
        "bottom" => "top",
        "left" => "right",
        _ => "left",
    };

    private static byte[] CreateExif(int orientation, string? dateTaken, bool bigEndian)
    {
        using var stream = new MemoryStream();
        using var writer = new BinaryWriter(stream);
        writer.Write(bigEndian ? "MM"u8 : "II"u8);
        WriteShort(42);
        WriteInt(8); // Offset of the main directory

        WriteShort(2);
        WriteEntry(0x0112, 3, 1, orientation);
        WriteEntry(0x8769, 4, 1, 38); // Offset of the EXIF directory
        writer.Write(0);

        WriteShort(dateTaken == null ? 0 : 1);
        if (dateTaken != null)
            WriteEntry(0x9003, 2, 20, 56);
        writer.Write(0);
        writer.Write(Encoding.ASCII.GetBytes($"{dateTaken}\0"));
        return stream.ToArray();

        void WriteEntry(ushort tag, ushort type, int count, int value)
        {
            WriteShort(tag);
            WriteShort(type);
            WriteInt(count);
            if (type == 3) // A short takes the first half of the value
            {
                WriteShort(value);
                WriteShort(0);
            }
            else
            {
                WriteInt(value);
            }
        }

        void WriteShort(int value) => writer.Write(bigEndian ? BinaryPrimitives.ReverseEndianness((ushort)value) : (ushort)value);
        void WriteInt(int value) => writer.Write(bigEndian ? BinaryPrimitives.ReverseEndianness(value) : value);
    }

    private static byte[] AddExif(byte[] image, SKEncodedImageFormat format, int width, int height, byte[] exif)
    {
        switch (format)
        {
            case SKEncodedImageFormat.Jpeg:
                var length = new byte[2];
                BinaryPrimitives.WriteUInt16BigEndian(length, (ushort)(exif.Length + 8));
                return [.. image[..2], 0xFF, 0xE1, .. length, .. "Exif\0\0"u8, .. exif, .. image[2..]];

            case SKEncodedImageFormat.Png:
                // After the signature (8 bytes) and the header chunk (25 bytes).
                byte[] chunk = [.. "eXIf"u8, .. exif];
                return [.. image[..33], .. BigEndian((uint)exif.Length), .. chunk, .. BigEndian(Crc32.HashToUInt32(chunk)), .. image[33..]];

            case SKEncodedImageFormat.Webp:
                // The extended format: a header chunk that announces EXIF, the image chunk and the EXIF chunk.
                if (exif.Length % 2 == 1)
                    exif = [.. exif, 0];
                var body = image.AsSpan().IndexOf("VP8X"u8) == 12 ? image[30..] : image[12..];
                byte[] header = [.. "VP8X"u8, .. BitConverter.GetBytes(10), 0x08, 0, 0, 0, .. BitConverter.GetBytes(width - 1)[..3], .. BitConverter.GetBytes(height - 1)[..3]];
                byte[] content = [.. "WEBP"u8, .. header, .. body, .. "EXIF"u8, .. BitConverter.GetBytes(exif.Length), .. exif];
                return [.. "RIFF"u8, .. BitConverter.GetBytes(content.Length), .. content];

            default:
                throw new ArgumentOutOfRangeException(nameof(format));
        }
    }

    private static byte[] BigEndian(uint value)
    {
        var bytes = new byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(bytes, value);
        return bytes;
    }
}
