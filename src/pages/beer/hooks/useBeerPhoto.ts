import { usePhotoUpload } from "../../../hooks/usePhotoUpload";
import { useHressPhotos } from "../hress";

// The photo picked in a beer form, saved to the hress.org image store and the
// beer album.
export const useBeerPhoto = (logContext: string) => {
  const { uploadPhoto, addToAlbum } = useHressPhotos();
  return usePhotoUpload(logContext, uploadPhoto, addToAlbum);
};
