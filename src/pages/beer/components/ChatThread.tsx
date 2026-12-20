import { FormEvent, useEffect, useRef, useState } from "react";
import { HressPost, hressImageUrl, useHressAuth } from "../hress";
import {
  isUnauthorized,
  useDeleteMessage,
  useEditMessage,
  useMessages,
} from "../hooks/useBeerApi";
import { useBeerPhoto } from "../hooks/useBeerPhoto";
import { resizeImage } from "../resizeImage";
import { ChatMessage } from "../types";
import BeerPhotoInput from "./BeerPhotoInput";
import ChatComposer, { MAX_MESSAGE_LENGTH } from "./ChatComposer";
import "./ChatThread.css";

interface ChatThreadProps {
  seasonID: string;
  beerID: string;
  beerName: string;
  // Messages can only be posted while the season is open.
  isOpen: boolean;
}

// Shown in the chat at up to 600 px (twice the bubble's width), opened at the
// size it was uploaded (1600 px). Avatars are fetched at twice their size.
const PHOTO_WIDTH = 600;
const FULL_PHOTO_WIDTH = 1600;
const AVATAR_WIDTH = 80;

// A member's next message within this many minutes joins their previous one,
// without repeating the avatar and name.
export const GROUP_MINUTES = 10;

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("is-IS", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

// Whether a message continues the one before it: same author, a few minutes apart.
export const continuesPrevious = (
  message: ChatMessage,
  previous?: ChatMessage
): boolean =>
  previous !== undefined &&
  previous.userID === message.userID &&
  new Date(message.created).getTime() - new Date(previous.created).getTime() <
    GROUP_MINUTES * 60 * 1000;

const Avatar = ({ message }: { message: ChatMessage }) =>
  message.authorImageID ? (
    <img
      className="beer-chat-avatar"
      src={hressImageUrl(message.authorImageID, AVATAR_WIDTH)}
      alt=""
      loading="lazy"
    />
  ) : (
    <span className="beer-chat-avatar beer-chat-avatar-none" aria-hidden="true">
      <span className="icon solid fa-user" />
    </span>
  );

// A photo with text sits in the bubble above the text; a photo alone takes
// the bubble's shape itself.
const Photo = ({
  imageID,
  username,
  alone,
}: {
  imageID: number;
  username: string;
  alone: boolean;
}) => (
  <a
    href={hressImageUrl(imageID, FULL_PHOTO_WIDTH)}
    target="_blank"
    rel="noopener noreferrer"
    className={`beer-chat-photo${alone ? " beer-chat-photo-alone" : ""}`}
  >
    <img
      src={hressImageUrl(imageID, PHOTO_WIDTH)}
      alt={`Mynd frá ${username}`}
      loading="lazy"
    />
  </a>
);

interface EditMessageFormProps {
  message: ChatMessage;
  beerName: string;
  isPending: boolean;
  hasError: boolean;
  onSave: (text: string, imageID: number | null) => void;
  onCancel: () => void;
}

const EditMessageForm = ({
  message,
  beerName,
  isPending,
  hasError,
  onSave,
  onCancel,
}: EditMessageFormProps) => {
  const { photo, changePhoto, savePhoto } = useBeerPhoto("ChatThread.edit");
  const [draft, setDraft] = useState(message.text);
  const [keepExistingPhoto, setKeepExistingPhoto] = useState(
    Boolean(message.imageID)
  );
  const [uploading, setUploading] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);
  const latestPick = useRef(0);

  const hasExistingPhoto =
    keepExistingPhoto && Boolean(message.imageID) && photo === null;
  const hasPhoto = photo !== null || hasExistingPhoto;
  const busy = uploading || isPending;
  const canSave = (draft.trim().length > 0 || hasPhoto) && !busy;

  const pickPhoto = async (file: File | null) => {
    const pick = ++latestPick.current;
    setUploadFailed(false);
    if (!file) {
      changePhoto(null);
      setKeepExistingPhoto(false);
      return;
    }
    const resized = await resizeImage(file);
    if (pick === latestPick.current) changePhoto(resized);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;

    let imageID: number | null;
    if (photo !== null) {
      setUploading(true);
      setUploadFailed(false);
      try {
        imageID = (await savePhoto(beerName)) ?? null;
      } catch (error) {
        console.error("[ChatThread.edit] Could not upload photo", error);
        setUploadFailed(true);
        return;
      } finally {
        setUploading(false);
      }
    } else {
      imageID = keepExistingPhoto ? (message.imageID ?? null) : null;
    }

    onSave(draft, imageID);
  };

  return (
    <form
      data-testid="chat-edit-form"
      className="beer-chat-edit-form"
      onSubmit={handleSubmit}
    >
      {hasExistingPhoto && message.imageID && (
        <div
          className="beer-chat-edit-photo"
          data-testid="chat-edit-current-photo"
        >
          <Photo imageID={message.imageID} username={message.username} alone />
          <button
            type="button"
            className="button small"
            disabled={busy}
            onClick={() => {
              setUploadFailed(false);
              setKeepExistingPhoto(false);
            }}
          >
            Fjarlægja mynd
          </button>
        </div>
      )}
      <BeerPhotoInput
        id={`chat-edit-photo-${message.id}`}
        label={hasExistingPhoto ? "Skipta um mynd" : "Bæta við mynd"}
        alt="Myndin sem fylgir skilaboðunum"
        camera={false}
        file={photo}
        onChange={pickPhoto}
      />
      <textarea
        aria-label="Breyta skilaboðum"
        rows={3}
        maxLength={MAX_MESSAGE_LENGTH}
        value={draft}
        disabled={busy}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="beer-chat-edit-actions">
        <button
          type="submit"
          className="button small primary"
          disabled={!canSave}
        >
          {uploading ? "Hleð upp mynd…" : isPending ? "Vista…" : "Vista"}
        </button>
        <button
          type="button"
          className="button small"
          disabled={busy}
          onClick={onCancel}
        >
          Hætta við
        </button>
        {uploadFailed && (
          <small data-testid="chat-edit-upload-error" role="alert">
            Ekki tókst að hlaða upp myndinni. Reyndu aftur.
          </small>
        )}
        {hasError && (
          <small data-testid="chat-edit-error" role="alert">
            Ekki tókst að vista breytinguna. Reyndu aftur.
          </small>
        )}
      </div>
    </form>
  );
};

interface MessageProps {
  message: ChatMessage;
  beerName: string;
  grouped: boolean;
  canManage: boolean;
  isEditing: boolean;
  isDeleting: boolean;
  isSavingEdit: boolean;
  editFailed: boolean;
  isConfirmingDelete: boolean;
  deleteFailed: boolean;
  onStartEdit: () => void;
  onSaveEdit: (text: string, imageID: number | null) => void;
  onCancelEdit: () => void;
  onStartDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}

const Message = ({
  message,
  beerName,
  grouped,
  canManage,
  isEditing,
  isDeleting,
  isSavingEdit,
  editFailed,
  isConfirmingDelete,
  deleteFailed,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onStartDelete,
  onConfirmDelete,
  onCancelDelete,
}: MessageProps) => {
  const time = (
    <time dateTime={message.created}>{formatTime(message.created)}</time>
  );
  const edited = message.edited && (
    <span className="beer-chat-edited"> (breytt)</span>
  );
  // Plain text from members: rendered as text, never as HTML.
  const text = message.text && (
    <p className="beer-chat-text">
      {message.text}
      {edited}
    </p>
  );

  return (
    <li
      data-testid="chat-message"
      className={`beer-chat-message${grouped ? " beer-chat-grouped" : ""}`}
    >
      {grouped ? (
        <span className="beer-chat-avatar-space" />
      ) : (
        <Avatar message={message} />
      )}
      <div className="beer-chat-body">
        {grouped ? (
          <span className="beer-chat-hidden">
            {message.username}, {time}
          </span>
        ) : (
          <div className="beer-chat-meta">
            <strong className="beer-chat-name">{message.username}</strong>
            <small>{time}</small>
          </div>
        )}
        {isEditing ? (
          <EditMessageForm
            message={message}
            beerName={beerName}
            isPending={isSavingEdit}
            hasError={editFailed}
            onSave={onSaveEdit}
            onCancel={onCancelEdit}
          />
        ) : (
          <>
            {message.imageID && !message.text ? (
              <>
                <Photo
                  imageID={message.imageID}
                  username={message.username}
                  alone
                />
                {message.edited && (
                  <div className="beer-chat-edited">(breytt)</div>
                )}
              </>
            ) : message.imageID ? (
              <div className="beer-chat-bubble beer-chat-bubble-photo">
                <Photo
                  imageID={message.imageID}
                  username={message.username}
                  alone={false}
                />
                {text}
              </div>
            ) : (
              <div className="beer-chat-bubble">{text}</div>
            )}
            {canManage && isDeleting ? (
              <div
                className="beer-chat-actions"
                data-testid="chat-delete-confirm"
              >
                <span className="beer-chat-confirm-prompt">
                  Eyða skilaboðum?
                </span>
                <button
                  type="button"
                  className="beer-chat-action beer-chat-action-danger"
                  disabled={isConfirmingDelete}
                  onClick={onConfirmDelete}
                >
                  {isConfirmingDelete ? "Eyði…" : "Eyða"}
                </button>
                <button
                  type="button"
                  className="beer-chat-action"
                  disabled={isConfirmingDelete}
                  onClick={onCancelDelete}
                >
                  Hætta við
                </button>
                {deleteFailed && (
                  <small data-testid="chat-delete-error" role="alert">
                    Ekki tókst að eyða skilaboðunum. Reyndu aftur.
                  </small>
                )}
              </div>
            ) : (
              canManage && (
                <div className="beer-chat-actions">
                  <button
                    type="button"
                    className="beer-chat-action"
                    onClick={onStartEdit}
                  >
                    Breyta
                  </button>
                  <button
                    type="button"
                    className="beer-chat-action"
                    onClick={onStartDelete}
                  >
                    Eyða
                  </button>
                </div>
              )
            )}
          </>
        )}
      </div>
    </li>
  );
};

// "skilaboð" is the same in the singular and the plural. With no messages the
// body says so, so the header leaves the count out.
const describeCount = (count: number) =>
  count > 0 ? `${count} skilaboð` : undefined;

// The beer's chat, oldest first, as its own post under the beer. Everyone sees
// it, rated or not, also after the season has ended.
const ChatThread = ({
  seasonID,
  beerID,
  beerName,
  isOpen,
}: ChatThreadProps) => {
  const { userID, signOut } = useHressAuth();
  const {
    data: messages,
    isLoading,
    isError,
    error,
  } = useMessages(seasonID, beerID);
  const editMessage = useEditMessage(seasonID, beerID);
  const deleteMessage = useDeleteMessage(seasonID, beerID);
  const [editingID, setEditingID] = useState<number | null>(null);
  const [deletingID, setDeletingID] = useState<number | null>(null);

  const unauthorized =
    (isError && isUnauthorized(error)) ||
    (editMessage.isError && isUnauthorized(editMessage.error)) ||
    (deleteMessage.isError && isUnauthorized(deleteMessage.error));

  // The token expired after the beer loaded. Clearing it makes RequireLogin
  // send the user to the login page, as the page does for its other requests.
  useEffect(() => {
    if (unauthorized) signOut();
  }, [unauthorized]);

  useEffect(() => {
    setEditingID(null);
    setDeletingID(null);
  }, [seasonID, beerID]);

  const startEdit = (messageID: number) => {
    editMessage.reset();
    deleteMessage.reset();
    setDeletingID(null);
    setEditingID(messageID);
  };

  const cancelEdit = () => {
    editMessage.reset();
    setEditingID(null);
  };

  const saveEdit = (
    messageID: number,
    text: string,
    imageID: number | null
  ) => {
    editMessage.mutate(
      { messageID, text, imageID },
      {
        onSuccess: () => setEditingID(null),
      }
    );
  };

  const startDelete = (messageID: number) => {
    editMessage.reset();
    deleteMessage.reset();
    setEditingID(null);
    setDeletingID(messageID);
  };

  const cancelDelete = () => {
    deleteMessage.reset();
    setDeletingID(null);
  };

  const confirmDelete = (messageID: number) => {
    deleteMessage.mutate(messageID, {
      onSuccess: () => setDeletingID(null),
    });
  };

  return (
    <HressPost
      title="Spjall"
      description={describeCount(messages?.length ?? 0)}
    >
      <div data-testid="chat">
        {isLoading ? (
          <p data-testid="chat-loading">Sæki spjall…</p>
        ) : isError ? (
          <p data-testid="chat-error">Ekki tókst að sækja spjallið.</p>
        ) : messages && messages.length > 0 ? (
          <ol className="beer-chat-list" aria-label="Skilaboð">
            {messages.map((message, i) => (
              <Message
                key={message.id}
                message={message}
                beerName={beerName}
                grouped={continuesPrevious(message, messages[i - 1])}
                canManage={
                  isOpen && userID !== undefined && message.userID === userID
                }
                isEditing={editingID === message.id}
                isDeleting={deletingID === message.id}
                isSavingEdit={editingID === message.id && editMessage.isPending}
                editFailed={
                  editingID === message.id &&
                  editMessage.isError &&
                  !isUnauthorized(editMessage.error)
                }
                isConfirmingDelete={
                  deletingID === message.id && deleteMessage.isPending
                }
                deleteFailed={
                  deletingID === message.id &&
                  deleteMessage.isError &&
                  !isUnauthorized(deleteMessage.error)
                }
                onStartEdit={() => startEdit(message.id)}
                onSaveEdit={(text, imageID) =>
                  saveEdit(message.id, text, imageID)
                }
                onCancelEdit={cancelEdit}
                onStartDelete={() => startDelete(message.id)}
                onConfirmDelete={() => confirmDelete(message.id)}
                onCancelDelete={cancelDelete}
              />
            ))}
          </ol>
        ) : (
          <p data-testid="chat-empty">Engin skilaboð enn.</p>
        )}
        {isOpen ? (
          <ChatComposer
            seasonID={seasonID}
            beerID={beerID}
            beerName={beerName}
          />
        ) : (
          <small data-testid="chat-closed">
            Tímabilið er búið og ekki hægt að senda skilaboð.
          </small>
        )}
      </div>
    </HressPost>
  );
};

export default ChatThread;
