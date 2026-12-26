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

// The shortest search the API accepts.
const MIN_SEARCH_LENGTH = 2;

/**
 * The most recently used chats, with ?category= all chats in a category, or
 * with ?query= (from the search in the menu) the chats found.
 */
const Chats = () => {
  const [params] = useSearchParams();
  const query = (params.get("query") ?? "").trim();
  const isSearch = query !== "";
  const category = isSearch ? null : params.get("category");
  const isCategory = category !== null;
  const isValidCategory = !isCategory || /^\d{1,9}$/.test(category);
  const isValidSearch = !isSearch || query.length >= MIN_SEARCH_LENGTH;
  const isPaged = isSearch || isCategory;
  const page = isPaged ? readPage(params.get("page")) : 1;
  const pageSize = isPaged ? PAGE_SIZE : RECENT_CHATS;

  const { data, isLoading, error } = useChatThreads({
    categoryID: isCategory ? Number(category) : undefined,
    query: isSearch ? query : undefined,
    page,
    pageSize,
    enabled: isValidCategory && isValidSearch,
  });
  useSignOutOnUnauthorized(error);

  useEffect(() => {
    document.title = "Spjall | Hress.Org";
  }, []);

  if (!isValidCategory || (isCategory && isNotFound(error))) {
    return (
      <div id="main">
        <ChatNotice text="Flokkurinn fannst ekki." />
      </div>
    );
  }

  const threads = data?.items ?? [];
  const filter = isSearch
    ? `query=${encodeURIComponent(query)}`
    : `category=${category}`;

  return (
    <div id="main" className={isPaged ? undefined : "recent-chats"}>
      {!isValidSearch ? (
        <ChatNotice text="Skrifaðu að minnsta kosti tvo stafi." />
      ) : null}
      {isLoading ? <ChatNotice text="Sæki spjallið…" /> : null}
      {error ? <ChatNotice text="Ekki tókst að sækja spjallið." /> : null}
      {data && !data.total ? (
        <ChatNotice text={isSearch ? "Ekkert fannst." : "Engin spjöll enn."} />
      ) : null}
      <ChatPosts threads={threads} showCategory={!isCategory} />
      {data && isPaged ? (
        <Pager
          page={page}
          pageSize={pageSize}
          total={data.total}
          href={(to) => `/chat?${filter}&page=${to}`}
        />
      ) : null}
    </div>
  );
};

export default Chats;
