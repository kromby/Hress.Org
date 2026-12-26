import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Intro } from "../../components";
import { useChatCategories } from "../../hooks/useChatThreads";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { ChatCategory } from "../../types/chatThread";
import { describeChats, formatDate } from "./chatDisplay";
import "./chat.css";

const CategoryHeader = ({
  category: { id, name, chatCount, lastActivity },
  isChosen,
}: {
  category: ChatCategory;
  isChosen: boolean;
}) => (
  <>
    <h3>
      <Link
        to={`/chat?category=${id}`}
        aria-current={isChosen ? "page" : undefined}
      >
        {name}
      </Link>
    </h3>
    <time className="published" dateTime={lastActivity}>
      {lastActivity
        ? `${describeChats(chatCount)} · ${formatDate(lastActivity)}`
        : describeChats(chatCount)}
    </time>
  </>
);

/** The chat categories, with the chosen one marked. */
const ChatSidebar = () => {
  const { data: categories, error } = useChatCategories();
  useSignOutOnUnauthorized(error);
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const chosen = /^\/chat\/?$/i.test(pathname) ? params.get("category") : null;

  return (
    <section id="sidebar">
      <Intro
        logo="/logo.png"
        title="Hress.Org"
        description="þar sem hressleikinn býr"
      />
      <section>
        <ul className="posts chat-categories">
          {categories?.map((category) => (
            <li key={category.id}>
              <article>
                <header>
                  <CategoryHeader
                    category={category}
                    isChosen={chosen === String(category.id)}
                  />
                </header>
              </article>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
};

export default ChatSidebar;
