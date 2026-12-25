import Chat from "../../../components/chat/chat";
import { useChat } from "../../../hooks/useChat";
import { useAuth } from "../../../context/auth";
import { EventItem } from "../../../types/event";
import { useHressAuth, useHressPhotos } from "../../beer/hress";

/** The chat about an event. It stays open after the event. */
const EventChat = ({ event }: { event: EventItem }) => {
  const { authTokens } = useAuth();
  const { userID } = useHressAuth();
  const { uploadPhoto } = useHressPhotos();
  const chat = useChat({
    path: `events/${event.id}/messages`,
    // Under "events", so signing out clears it with the rest.
    queryKey: ["events", "messages", event.id, authTokens?.token || null],
  });

  return (
    <Chat
      chat={chat}
      userID={userID}
      photos={{ name: event.name, upload: uploadPhoto }}
      composerLabel="Skilaboð um viðburðinn"
      composerPlaceholder="Hvað viltu segja um viðburðinn?"
    />
  );
};

export default EventChat;
