import { useRef, useState } from "react";

// The photo picked in a form, and saving it to the hress.org image store.
// Remembers the steps that worked, so a retry after a failed save doesn't
// upload the photo again.
export const usePhotoUpload = (
  logContext: string,
  uploadPhoto: (file: File, name: string) => Promise<number>,
  // Best effort, e.g. adding the photo to an album.
  afterUpload?: (imageID: number) => Promise<void>
) => {
  const [photo, setPhoto] = useState<File | null>(null);
  const [uploadedImageID, setUploadedImageID] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  // Ignores an upload that finishes after another photo was picked or removed.
  const latestPhoto = useRef(0);

  const changePhoto = (file: File | null) => {
    latestPhoto.current++;
    setPhoto(file);
    setUploadedImageID(null);
    setFinished(false);
  };

  // Uploads the picked photo (once). Resolves to its image ID, or undefined
  // when no photo was picked.
  const savePhoto = async (name: string): Promise<number | undefined> => {
    if (!photo) return undefined;

    const current = latestPhoto.current;
    let imageID = uploadedImageID;
    if (imageID === null) {
      imageID = await uploadPhoto(photo, name);
      if (current === latestPhoto.current) setUploadedImageID(imageID);
    }
    if (afterUpload && !finished) {
      try {
        await afterUpload(imageID);
        if (current === latestPhoto.current) setFinished(true);
      } catch (error) {
        console.error(`[${logContext}] Could not add photo to album`, error);
      }
    }
    return imageID;
  };

  return { photo, changePhoto, savePhoto };
};
