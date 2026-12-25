using System.Buffers.Binary;
using System.Globalization;
using System.Text;

namespace Ez.Hress.Shared.UseCases;

// What SkiaSharp doesn't tell us about an image file. The defaults apply to
// everything that isn't found, so unreadable metadata never fails an image.
internal sealed class ImageMetadata
{
    // EXIF orientation, 1-8. 1 is upright.
    public int Orientation { get; set; } = 1;

    public DateTime? DateTaken { get; set; }

    // Estimated JPEG quality and the luma sampling factors. Null if the image isn't a JPEG.
    public int? JpegQuality { get; set; }
    public (int Horizontal, int Vertical)? JpegSampling { get; set; }
}

// Reads EXIF from JPEG, PNG and WebP, and the compression settings from JPEG.
internal static class ImageMetadataReader
{
    private const int OrientationTag = 0x0112;
    private const int ExifIfdTag = 0x8769;
    private const int DateTimeOriginalTag = 0x9003;

    // The example luminance and chrominance tables in the JPEG standard (annex K), in zigzag order.
    private static readonly byte[] StandardLuminance =
    [
        16, 11, 12, 14, 12, 10, 16, 14, 13, 14, 18, 17, 16, 19, 24, 40,
        26, 24, 22, 22, 24, 49, 35, 37, 29, 40, 58, 51, 61, 60, 57, 51,
        56, 55, 64, 72, 92, 78, 64, 68, 87, 69, 55, 56, 80, 109, 81, 87,
        95, 98, 103, 104, 103, 62, 77, 113, 121, 112, 100, 120, 92, 101, 103, 99
    ];

    private static readonly byte[] StandardChrominance =
    [
        17, 18, 18, 24, 21, 24, 47, 26, 26, 47, 99, 66, 56, 66, 99, 99,
        99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99,
        99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99,
        99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99
    ];

    public static ImageMetadata Read(ReadOnlySpan<byte> file)
    {
        var metadata = new ImageMetadata();

        if (file.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8]))
            ReadJpeg(file, metadata);
        else if (file.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))
            ReadPng(file, metadata);
        else if (file.Length >= 12 && file.StartsWith("RIFF"u8) && file[8..].StartsWith("WEBP"u8))
            ReadWebp(file, metadata);

        return metadata;
    }

    private static void ReadJpeg(ReadOnlySpan<byte> file, ImageMetadata metadata)
    {
        int position = 2;
        while (position + 4 <= file.Length && file[position] == 0xFF)
        {
            byte marker = file[position + 1];
            if (marker == 0xFF) // Padding before a marker
            {
                position++;
                continue;
            }

            if (marker is 0x01 or (>= 0xD0 and <= 0xD8)) // Markers without a length
            {
                position += 2;
                continue;
            }

            // The image data starts after SOS; everything needed comes before it.
            if (marker is 0xDA or 0xD9)
                return;

            int length = BinaryPrimitives.ReadUInt16BigEndian(file[(position + 2)..]);
            if (length < 2 || length > file.Length - position - 2)
                return;

            var segment = file.Slice(position + 4, length - 2);
            if (marker == 0xE1 && segment.StartsWith("Exif\0\0"u8))
                ReadExif(segment[6..], metadata);
            else if (marker == 0xDB)
                ReadQuantizationTables(segment, metadata);
            else if (marker is >= 0xC0 and <= 0xC2 && segment.Length >= 8)
                metadata.JpegSampling = (segment[7] >> 4, segment[7] & 0xF);

            position += 2 + length;
        }
    }

    private static void ReadQuantizationTables(ReadOnlySpan<byte> segment, ImageMetadata metadata)
    {
        while (segment.Length > 0)
        {
            int valueSize = segment[0] >> 4 == 0 ? 1 : 2;
            int tableID = segment[0] & 0xF;
            int tableLength = 1 + 64 * valueSize;
            if (segment.Length < tableLength)
                return;

            if (tableID <= 1)
            {
                int quality = EstimateQuality(segment[1..tableLength], valueSize, tableID == 0 ? StandardLuminance : StandardChrominance);
                metadata.JpegQuality = Math.Max(metadata.JpegQuality ?? 1, quality);
            }

            segment = segment[tableLength..];
        }
    }

    // Encoders scale the standard table by a percentage that follows from the quality
    // setting. This finds the average percentage and turns it back into a quality.
    private static int EstimateQuality(ReadOnlySpan<byte> table, int valueSize, byte[] standard)
    {
        double percent = 0;
        bool onlyOnes = true;
        for (int i = 0; i < 64; i++)
        {
            int value = valueSize == 1 ? table[i] : BinaryPrimitives.ReadUInt16BigEndian(table[(2 * i)..]);
            onlyOnes &= value == 1;
            percent += 100.0 * value / standard[i] / 64;
        }

        if (onlyOnes)
            return 100;

        double quality = percent <= 100 ? (200 - percent) / 2 : 5000 / percent;
        return Math.Clamp((int)Math.Round(quality), 1, 100);
    }

    private static void ReadPng(ReadOnlySpan<byte> file, ImageMetadata metadata)
    {
        // Each chunk is length, type, data and checksum.
        int position = 8;
        while (position + 12 <= file.Length)
        {
            uint length = BinaryPrimitives.ReadUInt32BigEndian(file[position..]);
            if (length > file.Length - position - 12)
                return;

            if (file[(position + 4)..].StartsWith("eXIf"u8))
            {
                ReadExif(file.Slice(position + 8, (int)length), metadata);
                return;
            }

            position += 12 + (int)length;
        }
    }

    private static void ReadWebp(ReadOnlySpan<byte> file, ImageMetadata metadata)
    {
        // Each chunk is type, length and data, padded to an even length.
        int position = 12;
        while (position + 8 <= file.Length)
        {
            uint length = BinaryPrimitives.ReadUInt32LittleEndian(file[(position + 4)..]);
            if (length > file.Length - position - 8)
                return;

            if (file[position..].StartsWith("EXIF"u8))
            {
                var exif = file.Slice(position + 8, (int)length);
                ReadExif(exif.StartsWith("Exif\0\0"u8) ? exif[6..] : exif, metadata);
                return;
            }

            position += 8 + (int)length + (int)(length & 1);
        }
    }

    private static void ReadExif(ReadOnlySpan<byte> tiff, ImageMetadata metadata)
    {
        if (tiff.Length < 8)
            return;

        bool littleEndian = tiff.StartsWith("II"u8);
        if (!littleEndian && !tiff.StartsWith("MM"u8))
            return;

        uint mainDirectory = ReadUInt32(tiff[4..], littleEndian);

        var orientation = FindEntry(tiff, mainDirectory, OrientationTag, littleEndian);
        if (!orientation.IsEmpty)
        {
            int value = ReadUInt16(orientation[8..], littleEndian);
            metadata.Orientation = value is >= 1 and <= 8 ? value : 1;
        }

        var exifPointer = FindEntry(tiff, mainDirectory, ExifIfdTag, littleEndian);
        if (exifPointer.IsEmpty)
            return;

        var dateTaken = FindEntry(tiff, ReadUInt32(exifPointer[8..], littleEndian), DateTimeOriginalTag, littleEndian);
        if (dateTaken.IsEmpty)
            return;

        const int DateLength = 19;
        uint offset = ReadUInt32(dateTaken[8..], littleEndian);
        if (ReadUInt32(dateTaken[4..], littleEndian) < DateLength || offset > tiff.Length - DateLength)
            return;

        string text = Encoding.ASCII.GetString(tiff.Slice((int)offset, DateLength));
        if (DateTime.TryParseExact(text, "yyyy:MM:dd HH:mm:ss", CultureInfo.InvariantCulture, DateTimeStyles.None, out DateTime photoTaken))
            metadata.DateTaken = photoTaken;
    }

    // The 12 bytes of a directory entry: tag, type, count and value (or the offset of the value). Empty if not found.
    private static ReadOnlySpan<byte> FindEntry(ReadOnlySpan<byte> tiff, uint directory, int tag, bool littleEndian)
    {
        if (directory > tiff.Length - 2)
            return [];

        int count = ReadUInt16(tiff[(int)directory..], littleEndian);
        var entries = tiff[((int)directory + 2)..];
        for (int i = 0; i < count && entries.Length >= 12; i++)
        {
            if (ReadUInt16(entries, littleEndian) == tag)
                return entries[..12];

            entries = entries[12..];
        }

        return [];
    }

    private static ushort ReadUInt16(ReadOnlySpan<byte> data, bool littleEndian) =>
        littleEndian ? BinaryPrimitives.ReadUInt16LittleEndian(data) : BinaryPrimitives.ReadUInt16BigEndian(data);

    private static uint ReadUInt32(ReadOnlySpan<byte> data, bool littleEndian) =>
        littleEndian ? BinaryPrimitives.ReadUInt32LittleEndian(data) : BinaryPrimitives.ReadUInt32BigEndian(data);
}
