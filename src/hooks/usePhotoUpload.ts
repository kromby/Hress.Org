import { useState } from "react";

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

  const changePhoto = (file: File | null) => {
    setPhoto(file);
    setUploadedImageID(null);
    setFinished(false);
  };

  // Uploads the picked photo (once). Resolves to its image ID, or undefined
  // when no photo was picked.
  const savePhoto = async (name: string): Promise<number | undefined> => {
    let imageID = uploadedImageID;
    if (photo && imageID === null) {
      imageID = await uploadPhoto(photo, name);
      setUploadedImageID(imageID);
    }
    if (imageID !== null && afterUpload && !finished) {
      try {
        await afterUpload(imageID);
        setFinished(true);
      } catch (error) {
        console.error(`[${logContext}] Could not add photo to album`, error);
      }
    }
    return imageID ?? undefined;
  };

  return { photo, changePhoto, savePhoto };
};
