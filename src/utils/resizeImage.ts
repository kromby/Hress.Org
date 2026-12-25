// Phone photos are often 4000 px or more. Shrinking them in the browser keeps
// uploads quick on mobile data, and 1600 px is plenty for the chat.
export const MAX_PHOTO_SIZE = 1600;
const JPEG_QUALITY = 0.8;

export interface Size {
  width: number;
  height: number;
}

// The size that fits within max on the long side, keeping the aspect ratio.
// A photo that already fits keeps its size.
export const fitWithin = (width: number, height: number, max: number): Size => {
  const longSide = Math.max(width, height);
  if (longSide <= max) return { width, height };

  const scale = max / longSide;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
};

const toJpegName = (name: string) => `${name.replace(/\.[^.]*$/, "")}.jpg`;

// Shrinks a photo to at most `max` px on the long side, as a JPEG. Returns the
// original file when it already fits, or when the browser can't decode it (it's
// still a valid upload, just a bigger one).
export const resizeImage = async (
  file: File,
  max = MAX_PHOTO_SIZE
): Promise<File> => {
  if (typeof createImageBitmap !== "function") return file;

  try {
    // Applies the EXIF rotation, which drawing to a canvas would otherwise lose.
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const size = fitWithin(bitmap.width, bitmap.height, max);
    if (size.width === bitmap.width && size.height === bitmap.height) {
      bitmap.close();
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY)
    );
    if (!blob) return file;

    return new File([blob], toJpegName(file.name), {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } catch (error) {
    console.error("[resizeImage] Could not resize photo", error);
    return file;
  }
};
