import { FormEvent, useRef, useState } from "react";
import { ChatState } from "../../hooks/useChat";
import { usePhotoUpload } from "../../hooks/usePhotoUpload";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { isUnauthorized } from "../../utils/httpErrors";
import { resizeImage } from "../../utils/resizeImage";
import PhotoInput from "../photoInput";
import { ChatPhotos } from "./chatPhotos";

// The API allows up to 2000 characters after trimming.
export const MAX_MESSAGE_LENGTH = 2000;

interface ChatComposerProps {
  postMessage: ChatState["postMessage"];
  photos: ChatPhotos;
  // Describes the text box, e.g. "Skilaboð um bjórinn".
  label: string;
  placeholder: string;
}

const styles = {
  form: { marginTop: "1em" },
  photo: { marginTop: "0.5em" },
  actions: {
    display: "flex",
    alignItems: "center",
    gap: "0.75em",
    marginTop: "0.5em",
  },
};

const ChatComposer = ({
  postMessage,
  photos,
  label,
  placeholder,
}: ChatComposerProps) => {
  const { photo, changePhoto, savePhoto } = usePhotoUpload(
    "ChatComposer.submit",
    photos.upload,
    photos.afterUpload
  );
  const [text, setText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<unknown>(null);
  const uploadFailed = uploadError !== null && !isUnauthorized(uploadError);
  useSignOutOnUnauthorized(uploadError);
  // Ignores a resize that finishes after another photo was picked or removed.
  const latestPick = useRef(0);

  const busy = uploading || postMessage.isPending;
  const canSend = (text.trim().length > 0 || photo !== null) && !busy;
  const unauthorized = postMessage.isError && isUnauthorized(postMessage.error);

  // The token expired. Clearing it makes RequireLogin send the user to the login page.
  useSignOutOnUnauthorized(postMessage.error);

  // PhotoInput has already rejected non-images and files over 10MB, so
  // only valid photos are resized.
  const pickPhoto = async (file: File | null) => {
    const pick = ++latestPick.current;
    setUploadError(null);
    if (!file) {
      changePhoto(null);
      return;
    }
    const resized = await resizeImage(file);
    if (pick === latestPick.current) changePhoto(resized);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSend) return;

    // Uploads the photo once: after a failed post, a retry reuses the saved photo.
    let imageID: number | undefined;
    setUploading(true);
    setUploadError(null);
    try {
      imageID = await savePhoto(photos.name);
    } catch (error) {
      console.error("[ChatComposer.submit] Could not upload photo", error);
      setUploadError(error);
      return;
    } finally {
      setUploading(false);
    }

    postMessage.mutate(
      { text, imageID },
      {
        // A failed post keeps the text and photo so they can be sent again.
        onSuccess: () => {
          setText("");
          latestPick.current++;
          changePhoto(null);
        },
      }
    );
  };

  return (
    <form
      data-testid="chat-composer"
      style={styles.form}
      onSubmit={handleSubmit}
    >
      <textarea
        aria-label={label}
        placeholder={placeholder}
        rows={3}
        maxLength={MAX_MESSAGE_LENGTH}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div style={styles.photo}>
        <PhotoInput
          id="chat-photo"
          label="Bæta við mynd"
          alt="Myndin sem fylgir skilaboðunum"
          file={photo}
          onChange={pickPhoto}
        />
      </div>
      <div style={styles.actions}>
        <button type="submit" className="button" disabled={!canSend}>
          {uploading
            ? "Hleð upp mynd…"
            : postMessage.isPending
              ? "Sendi…"
              : "Senda"}
        </button>
        {uploadFailed && (
          <small data-testid="chat-upload-error" role="alert">
            Ekki tókst að hlaða upp myndinni. Reyndu aftur.
          </small>
        )}
        {postMessage.isError && !unauthorized && (
          <small data-testid="chat-post-error" role="alert">
            Ekki tókst að senda skilaboðin. Reyndu aftur.
          </small>
        )}
      </div>
    </form>
  );
};

export default ChatComposer;
