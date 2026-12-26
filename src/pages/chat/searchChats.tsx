import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Post } from "../../components";
import { useChatThreads } from "../../hooks/useChatThreads";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { describeChats, readPage } from "./chatDisplay";
import ChatPosts from "./components/chatPosts";
import Pager from "./components/pager";

const PAGE_SIZE = 10;
// The shortest search the API accepts.
const MIN_LENGTH = 2;

/** The chats found by the search in the menu. */
const SearchChats = () => {
  const [params] = useSearchParams();
  const query = (params.get("query") ?? "").trim();
  const page = readPage(params.get("page"));
  const isValid = query.length >= MIN_LENGTH;

  const { data, error } = useChatThreads({
    query,
    page,
    pageSize: PAGE_SIZE,
    enabled: isValid,
  });
  useSignOutOnUnauthorized(error);

  useEffect(() => {
    document.title = "Leit í spjalli | Hress.Org";
  }, []);

  const notice = !isValid
    ? "Skrifaðu að minnsta kosti tvo stafi."
    : error
      ? "Ekki tókst að leita. Reyndu aftur."
      : !data
        ? "Leita…"
        : !data.total
          ? "Ekkert fannst."
          : undefined;

  return (
    <div id="main">
      <Post
        title={query ? `Leit: „${query}“` : "Leit"}
        description={data?.total ? describeChats(data.total) : undefined}
        body={notice ? <p>{notice}</p> : undefined}
      />
      <ChatPosts threads={data?.items ?? []} showCategory />
      {data ? (
        <Pager
          page={page}
          pageSize={PAGE_SIZE}
          total={data.total}
          href={(to) =>
            `/chat/search?query=${encodeURIComponent(query)}&page=${to}`
          }
        />
      ) : null}
    </div>
  );
};

export default SearchChats;
