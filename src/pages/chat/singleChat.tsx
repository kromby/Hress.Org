import { useEffect } from "react";
import { Navigate, useParams } from "react-router-dom";
import Chat from "../../components/chat/chat";
import { useChatMessages, useChatThread } from "../../hooks/useChatMessages";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { ChatThread } from "../../types/chatThread";
import { isNotFound } from "../../utils/httpErrors";
import { useHressAuth, useHressPhotos } from "../beer/hress";
import ChatNotice from "./components/chatNotice";

const Messages = ({ thread }: { thread: ChatThread }) => {
  const { userID } = useHressAuth();
  const { uploadPhoto } = useHressPhotos();
  const { chat, history } = useChatMessages(thread.id);

  return (
    <Chat
      chat={chat}
      history={history}
      title={thread.name}
      count={thread.messageCount ?? 0}
      userID={userID}
      // Not the name of the chat, which can be private: anyone can open a photo.
      photos={{ name: "Spjall", upload: uploadPhoto }}
      composerLabel="Ný skilaboð"
      composerPlaceholder="Hvað viltu segja?"
      closedReason={
        thread.canPost
          ? undefined
          : "Það er ekki hægt að skrifa í þetta spjall hér."
      }
    />
  );
};

/** One chat. The ones about beers and events are on their own pages, if they have one. */
const SingleChat = () => {
  const { id } = useParams();
  const threadID = /^\d{1,9}$/.test(id ?? "") ? Number(id) : undefined;
  const { data: thread, error } = useChatThread(threadID);
  useSignOutOnUnauthorized(error);

  const name = thread?.name;
  useEffect(() => {
    document.title = `${name ?? "Spjall"} | Hress.Org`;
  }, [name]);

  if (thread && thread.href !== `/chat/${thread.id}`) {
    return <Navigate to={thread.href} replace />;
  }

  return (
    <div id="main">
      {thread ? (
        // A new key for each chat, so that nothing half-written follows along.
        <Messages key={thread.id} thread={thread} />
      ) : (
        <ChatNotice
          text={
            threadID === undefined || isNotFound(error)
              ? "Spjallið fannst ekki."
              : error
                ? "Ekki tókst að sækja spjallið."
                : "Sæki spjallið…"
          }
        />
      )}
    </div>
  );
};

export default SingleChat;
