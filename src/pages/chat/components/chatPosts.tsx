import { Post } from "../../../components";
import { ChatThread } from "../../../types/chatThread";
import { describeAnswers, formatDate } from "../chatDisplay";

interface ChatPostsProps {
  threads: ChatThread[];
  // Left out where all the chats are in the same category.
  showCategory?: boolean;
}

/** One post for each chat, with only a header: the title opens the chat. */
const ChatPosts = ({ threads, showCategory = false }: ChatPostsProps) => (
  <>
    {threads.map(
      ({
        id,
        name,
        href,
        categoryName,
        messageCount,
        lastActivity,
        lastUser,
      }) => (
        <Post
          key={id}
          href={href}
          title={name}
          description={
            showCategory
              ? `${categoryName} · ${describeAnswers(messageCount)}`
              : describeAnswers(messageCount)
          }
          date={lastActivity}
          dateFormatted={formatDate(lastActivity)}
          author={
            lastUser && {
              id: lastUser.id,
              username: lastUser.username,
              profilePhoto: lastUser.imageID
                ? { href: `/api/images/${lastUser.imageID}/content` }
                : undefined,
            }
          }
        />
      )
    )}
  </>
);

export default ChatPosts;
