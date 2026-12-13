import { useState } from "react";
import { useHressPhotos } from "../hress";

// The photo picked in a beer form, and saving it to the hress.org image store
// and the beer album. Remembers the steps that worked, so a retry after a
// failed save doesn't upload the photo again.
export const useBeerPhoto = (logContext: string) => {
  const { uploadPhoto, addToAlbum } = useHressPhotos();
  const [photo, setPhoto] = useState<File | null>(null);
  const [uploadedImageID, setUploadedImageID] = useState<number | null>(null);
  const [addedToAlbum, setAddedToAlbum] = useState(false);

  const changePhoto = (file: File | null) => {
    setPhoto(file);
    setUploadedImageID(null);
    setAddedToAlbum(false);
  };

  // Uploads the picked photo (once) and adds it to the beer album. The album
  // is best effort. Resolves to the photo's image ID, or undefined when no
  // photo was picked.
  const savePhoto = async (name: string): Promise<number | undefined> => {
    let imageID = uploadedImageID;
    if (photo && imageID === null) {
      imageID = await uploadPhoto(photo, name);
      setUploadedImageID(imageID);
    }
    if (imageID !== null && !addedToAlbum) {
      try {
        await addToAlbum(imageID);
        setAddedToAlbum(true);
      } catch (error) {
        console.error(`[${logContext}] Could not add photo to album`, error);
      }
    }
    return imageID ?? undefined;
  };

  return { photo, changePhoto, savePhoto };
};
