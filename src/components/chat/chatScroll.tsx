import { ReactNode, UIEvent, useLayoutEffect, useRef } from "react";
import { ChatHistory } from "../../hooks/useChat";
import { ChatMessage } from "../../types/chat";

// How close to an edge counts as being there, in pixels.
const NEAR_EDGE = 100;

interface ChatScrollProps {
  messages: ChatMessage[];
  history: ChatHistory;
  // The logged-in user, who is taken to their own new messages.
  userID?: number;
  children: ReactNode;
}

/** A box with the newest messages at the bottom, that fetches older ones when scrolled up. */
const ChatScroll = ({
  messages,
  history,
  userID,
  children,
}: ChatScrollProps) => {
  const { hasOlder, isLoadingOlder, olderFailed, loadOlder } = history;
  const box = useRef<HTMLDivElement>(null);
  const isAtBottom = useRef(true);
  const shown = useRef<{ firstID?: number; lastID?: number; height: number }>({
    height: 0,
  });

  const firstID = messages[0]?.id;
  const last = messages[messages.length - 1];

  const scrollToBottom = () => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  };

  useLayoutEffect(() => {
    if (!box.current) return;

    const { firstID: shownFirstID, lastID, height } = shown.current;
    const isNewLast = last?.id !== lastID;
    const isOlderAdded =
      !isNewLast &&
      firstID !== shownFirstID &&
      messages.some(({ id }) => id === shownFirstID);

    if (
      (isAtBottom.current && !isOlderAdded) ||
      (isNewLast && last?.userID === userID)
    ) {
      scrollToBottom();
      isAtBottom.current = true;
    } else if (firstID !== shownFirstID) {
      // Older messages were added above: keep the ones being read in place.
      box.current.scrollTop += box.current.scrollHeight - height;
    }

    shown.current = {
      firstID,
      lastID: last?.id,
      height: box.current.scrollHeight,
    };
  }, [messages, firstID, last?.id, last?.userID, userID]);

  const handleScroll = ({ currentTarget }: UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = currentTarget;
    isAtBottom.current = scrollHeight - scrollTop - clientHeight < NEAR_EDGE;
    shown.current.height = scrollHeight;

    // After a failure it's up to the member to try again, with the button.
    if (scrollTop < NEAR_EDGE && hasOlder && !isLoadingOlder && !olderFailed) {
      loadOlder();
    }
  };

  // Photos get their height when they have been fetched.
  const handleLoad = () => {
    if (isAtBottom.current) scrollToBottom();
    if (box.current) shown.current.height = box.current.scrollHeight;
  };

  return (
    <div
      ref={box}
      className="chat-scroll"
      role="region"
      aria-label="Spjallið"
      // Lets the keyboard scroll it.
      tabIndex={0}
      onScroll={handleScroll}
      onLoadCapture={handleLoad}
    >
      {hasOlder ? (
        <div className="chat-older">
          {olderFailed ? (
            <small role="alert">Ekki tókst að sækja eldri skilaboð.</small>
          ) : null}
          <button
            type="button"
            className="button small"
            disabled={isLoadingOlder}
            onClick={loadOlder}
          >
            {isLoadingOlder ? "Sæki eldri skilaboð…" : "Sýna eldri skilaboð"}
          </button>
        </div>
      ) : null}
      {children}
    </div>
  );
};

export default ChatScroll;
