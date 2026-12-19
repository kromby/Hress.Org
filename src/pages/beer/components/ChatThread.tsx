import { useEffect } from "react";
import { HressPost, hressImageUrl, useHressAuth } from "../hress";
import { isUnauthorized, useMessages } from "../hooks/useBeerApi";
import { ChatMessage } from "../types";
import ChatComposer from "./ChatComposer";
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

const Message = ({
  message,
  grouped,
}: {
  message: ChatMessage;
  grouped: boolean;
}) => {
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
        {message.imageID && !message.text ? (
          <Photo imageID={message.imageID} username={message.username} alone />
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
  const { signOut } = useHressAuth();
  const {
    data: messages,
    isLoading,
    isError,
    error,
  } = useMessages(seasonID, beerID);
  const unauthorized = isError && isUnauthorized(error);

  // The token expired after the beer loaded. Clearing it makes RequireLogin
  // send the user to the login page, as the page does for its other requests.
  useEffect(() => {
    if (unauthorized) signOut();
  }, [unauthorized]);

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
                grouped={continuesPrevious(message, messages[i - 1])}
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
