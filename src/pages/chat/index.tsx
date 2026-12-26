import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useChatThreads } from "../../hooks/useChatThreads";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { isNotFound } from "../../utils/httpErrors";
import { readPage } from "./chatDisplay";
import ChatNotice from "./components/chatNotice";
import ChatPosts from "./components/chatPosts";
import Pager from "./components/pager";
import "./chat.css";

const RECENT_CHATS = 8;
const PAGE_SIZE = 10;

/** The most recently used chats, or with ?category= all chats in a category. */
const Chats = () => {
  const [params] = useSearchParams();
  const category = params.get("category");
  const isCategory = category !== null;
  const isValid = !isCategory || /^\d{1,9}$/.test(category);
  const page = isCategory ? readPage(params.get("page")) : 1;
  const pageSize = isCategory ? PAGE_SIZE : RECENT_CHATS;

  const { data, isLoading, error } = useChatThreads({
    categoryID: isCategory ? Number(category) : undefined,
    page,
    pageSize,
    enabled: isValid,
  });
  useSignOutOnUnauthorized(error);

  useEffect(() => {
    document.title = "Spjall | Hress.Org";
  }, []);

  if (!isValid || isNotFound(error)) {
    return (
      <div id="main">
        <ChatNotice text="Flokkurinn fannst ekki." />
      </div>
    );
  }

  const threads = data?.items ?? [];

  return (
    <div id="main" className={isCategory ? undefined : "recent-chats"}>
      {isLoading ? <ChatNotice text="Sæki spjallið…" /> : null}
      {error ? <ChatNotice text="Ekki tókst að sækja spjallið." /> : null}
      {data && !data.total ? <ChatNotice text="Engin spjöll enn." /> : null}
      <ChatPosts threads={threads} showCategory={!isCategory} />
      {data && isCategory ? (
        <Pager
          page={page}
          pageSize={pageSize}
          total={data.total}
          href={(to) => `/chat?category=${category}&page=${to}`}
        />
      ) : null}
    </div>
  );
};

export default Chats;
