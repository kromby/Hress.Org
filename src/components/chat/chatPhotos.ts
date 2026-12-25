// How a chat saves its photos.
export interface ChatPhotos {
  // Names the photo in the image store.
  name: string;
  // Resolves to the photo's image ID.
  upload: (file: File, name: string) => Promise<number>;
  // Best effort, e.g. adding the photo to an album.
  afterUpload?: (imageID: number) => Promise<void>;
}
