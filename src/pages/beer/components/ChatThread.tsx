import { useEffect } from "react";
import { HressPost, hressImageUrl, useHressAuth } from "../hress";
import { isUnauthorized, useMessages } from "../hooks/useBeerApi";
import { ChatMessage } from "../types";
import ChatComposer from "./ChatComposer";

interface ChatThreadProps {
  seasonID: string;
  beerID: string;
  beerName: string;
  // Messages can only be posted while the season is open.
  isOpen: boolean;
}

const styles = {
  list: { listStyle: "none", padding: 0, margin: "0 0 1.5em" },
  message: {
    padding: "0.6em 0",
    borderBottom: "solid 1px rgba(160, 160, 160, 0.3)",
  },
  meta: { display: "flex", flexWrap: "wrap" as const, gap: "0 0.75em" },
  // Keep the author's line breaks and wrap long words and links.
  text: {
    margin: "0.25em 0 0",
    whiteSpace: "pre-wrap" as const,
    overflowWrap: "anywhere" as const,
  },
  photoLink: { display: "inline-block", marginTop: "0.5em", border: 0 },
  // Scaled to fit the column, and not taller than most phone screens.
  photo: {
    display: "block",
    maxWidth: "100%",
    maxHeight: "24em",
    borderRadius: "4px",
  },
};

// Shown in the chat at up to 800 px, opened at the size it was uploaded (1600 px).
const PHOTO_WIDTH = 800;
const FULL_PHOTO_WIDTH = 1600;

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("is-IS", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const Message = ({ message }: { message: ChatMessage }) => (
  <li data-testid="chat-message" style={styles.message}>
    <div style={styles.meta}>
      <strong>{message.username}</strong>
      <small>
        <time dateTime={message.created}>{formatTime(message.created)}</time>
      </small>
    </div>
    {/* Plain text from members: rendered as text, never as HTML. */}
    {message.text && <p style={styles.text}>{message.text}</p>}
    {message.imageID && (
      <a
        href={hressImageUrl(message.imageID, FULL_PHOTO_WIDTH)}
        target="_blank"
        rel="noopener noreferrer"
        style={styles.photoLink}
      >
        <img
          src={hressImageUrl(message.imageID, PHOTO_WIDTH)}
          alt={`Mynd frá ${message.username}`}
          loading="lazy"
          style={styles.photo}
        />
      </a>
    )}
  </li>
);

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
          <ol style={styles.list} aria-label="Skilaboð">
            {messages.map((message) => (
              <Message key={message.id} message={message} />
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
