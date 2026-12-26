import { FormEvent, useRef, useState } from "react";
import config from "react-global-configuration";
import { ChatHistory, ChatState } from "../../hooks/useChat";
import { usePhotoUpload } from "../../hooks/usePhotoUpload";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { ChatMessage } from "../../types/chat";
import { isUnauthorized } from "../../utils/httpErrors";
import { resizeImage } from "../../utils/resizeImage";
import PhotoInput from "../photoInput";
import Post from "../post";
import ChatComposer, { MAX_MESSAGE_LENGTH } from "./chatComposer";
import { ChatPhotos } from "./chatPhotos";
import ChatScroll from "./chatScroll";
import "./chat.css";

interface ChatProps {
  chat: ChatState;
  // The logged-in user, who can edit and delete their own messages.
  userID?: number;
  photos: ChatPhotos;
  // Describes the box for a new message, e.g. "Skilaboð um bjórinn".
  composerLabel: string;
  composerPlaceholder: string;
  // Why messages can't be posted, edited or deleted. The chat is open without it.
  closedReason?: string;
  // For a chat that is fetched a part at a time. It's shown in a box that opens at
  // the newest message. Otherwise all messages are shown on the page.
  history?: ChatHistory;
  title?: string;
  // The number of messages, if they haven't all been fetched.
  count?: number;
}

const imageUrl = (imageID: number, width: number): string =>
  `${config.get("apiPath")}/api/images/${imageID}/content?width=${width}`;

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
      className="chat-avatar"
      src={imageUrl(message.authorImageID, AVATAR_WIDTH)}
      alt=""
      loading="lazy"
    />
  ) : (
    <span className="chat-avatar chat-avatar-none" aria-hidden="true">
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
    href={imageUrl(imageID, FULL_PHOTO_WIDTH)}
    target="_blank"
    rel="noopener noreferrer"
    className={`chat-photo${alone ? " chat-photo-alone" : ""}`}
  >
    <img
      src={imageUrl(imageID, PHOTO_WIDTH)}
      alt={`Mynd frá ${username}`}
      loading="lazy"
    />
  </a>
);

interface EditMessageFormProps {
  message: ChatMessage;
  photos: ChatPhotos;
  isPending: boolean;
  hasError: boolean;
  onSave: (text: string, imageID: number | null) => void;
  onCancel: () => void;
}

const EditMessageForm = ({
  message,
  photos,
  isPending,
  hasError,
  onSave,
  onCancel,
}: EditMessageFormProps) => {
  const { photo, changePhoto, savePhoto } = usePhotoUpload(
    "Chat.edit",
    photos.upload,
    photos.afterUpload
  );
  const [draft, setDraft] = useState(message.text);
  const [keepExistingPhoto, setKeepExistingPhoto] = useState(
    Boolean(message.imageID)
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<unknown>(null);
  const uploadFailed = uploadError !== null && !isUnauthorized(uploadError);
  useSignOutOnUnauthorized(uploadError);
  const latestPick = useRef(0);

  const hasExistingPhoto =
    keepExistingPhoto && Boolean(message.imageID) && photo === null;
  const hasPhoto = photo !== null || hasExistingPhoto;
  const busy = uploading || isPending;
  const canSave = (draft.trim().length > 0 || hasPhoto) && !busy;

  const pickPhoto = async (file: File | null) => {
    const pick = ++latestPick.current;
    setUploadError(null);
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
      setUploadError(null);
      try {
        imageID = (await savePhoto(photos.name)) ?? null;
      } catch (error) {
        console.error("[Chat.edit] Could not upload photo", error);
        setUploadError(error);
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
      className="chat-edit-form"
      onSubmit={handleSubmit}
    >
      {hasExistingPhoto && message.imageID && (
        <div className="chat-edit-photo" data-testid="chat-edit-current-photo">
          <Photo imageID={message.imageID} username={message.username} alone />
          <button
            type="button"
            className="button small"
            disabled={busy}
            onClick={() => {
              setUploadError(null);
              setKeepExistingPhoto(false);
            }}
          >
            Fjarlægja mynd
          </button>
        </div>
      )}
      <PhotoInput
        id={`chat-edit-photo-${message.id}`}
        label={hasExistingPhoto ? "Skipta um mynd" : "Bæta við mynd"}
        alt="Myndin sem fylgir skilaboðunum"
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
      <div className="chat-edit-actions">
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
  photos: ChatPhotos;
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
  photos,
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
    <span className="chat-edited"> (breytt)</span>
  );
  // Plain text from members: rendered as text, never as HTML.
  const text = message.text && (
    <p className="chat-text">
      {message.text}
      {edited}
    </p>
  );

  return (
    <li
      data-testid="chat-message"
      className={`chat-message${grouped ? " chat-grouped" : ""}`}
    >
      {grouped ? (
        <span className="chat-avatar-space" />
      ) : (
        <Avatar message={message} />
      )}
      <div className="chat-body">
        {grouped ? (
          <span className="chat-hidden">
            {message.username}, {time}
          </span>
        ) : (
          <div className="chat-meta">
            <strong className="chat-name">{message.username}</strong>
            <small>{time}</small>
          </div>
        )}
        {isEditing ? (
          <EditMessageForm
            message={message}
            photos={photos}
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
                {message.edited && <div className="chat-edited">(breytt)</div>}
              </>
            ) : message.imageID ? (
              <div className="chat-bubble chat-bubble-photo">
                <Photo
                  imageID={message.imageID}
                  username={message.username}
                  alone={false}
                />
                {text}
              </div>
            ) : (
              <div className="chat-bubble">{text}</div>
            )}
            {canManage && isDeleting ? (
              <div className="chat-actions" data-testid="chat-delete-confirm">
                <span className="chat-confirm-prompt">Eyða skilaboðum?</span>
                <button
                  type="button"
                  className="chat-action chat-action-danger"
                  disabled={isConfirmingDelete}
                  onClick={onConfirmDelete}
                >
                  {isConfirmingDelete ? "Eyði…" : "Eyða"}
                </button>
                <button
                  type="button"
                  className="chat-action"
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
                <div className="chat-actions">
                  <button
                    type="button"
                    className="chat-action"
                    onClick={onStartEdit}
                  >
                    Breyta
                  </button>
                  <button
                    type="button"
                    className="chat-action"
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

// A chat, oldest message first, as its own post. Give it a key when the page can
// go from one chat to another, so that nothing half-written follows along.
const Chat = ({
  chat,
  userID,
  photos,
  composerLabel,
  composerPlaceholder,
  closedReason,
  history,
  title = "Spjall",
  count,
}: ChatProps) => {
  const { postMessage, editMessage, deleteMessage } = chat;
  const { data: messages, isLoading, isError, error } = chat.messages;
  const [editingID, setEditingID] = useState<number | null>(null);
  const [deletingID, setDeletingID] = useState<number | null>(null);
  const isOpen = !closedReason;

  // The token expired after the page loaded. Clearing it makes RequireLogin
  // send the user to the login page, as the page does for its other requests.
  useSignOutOnUnauthorized(error);
  useSignOutOnUnauthorized(editMessage.error);
  useSignOutOnUnauthorized(deleteMessage.error);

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

  const list = messages && (
    <ol className="chat-list" aria-label="Skilaboð">
      {messages.map((message, i) => (
        <Message
          key={message.id}
          message={message}
          photos={photos}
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
          onSaveEdit={(text, imageID) => saveEdit(message.id, text, imageID)}
          onCancelEdit={cancelEdit}
          onStartDelete={() => startDelete(message.id)}
          onConfirmDelete={() => confirmDelete(message.id)}
          onCancelDelete={cancelDelete}
        />
      ))}
    </ol>
  );

  return (
    <Post
      title={title}
      description={describeCount(count ?? messages?.length ?? 0)}
      body={
        <div data-testid="chat">
          {isLoading ? (
            <p data-testid="chat-loading">Sæki spjall…</p>
          ) : isError ? (
            <p data-testid="chat-error">Ekki tókst að sækja spjallið.</p>
          ) : messages && messages.length > 0 ? (
            history ? (
              <ChatScroll messages={messages} history={history} userID={userID}>
                {list}
              </ChatScroll>
            ) : (
              list
            )
          ) : (
            <p data-testid="chat-empty">Engin skilaboð enn.</p>
          )}
          {isOpen ? (
            <ChatComposer
              postMessage={postMessage}
              photos={photos}
              label={composerLabel}
              placeholder={composerPlaceholder}
            />
          ) : (
            <small data-testid="chat-closed">{closedReason}</small>
          )}
        </div>
      }
    />
  );
};

export default Chat;
