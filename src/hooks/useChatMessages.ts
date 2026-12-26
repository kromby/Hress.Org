import axios from "axios";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ChatMessage, ChatMessageInput } from "../types/chat";
import { ChatThread } from "../types/chatThread";
import { ChatHistory, ChatState } from "./useChat";
import { useChatApi } from "./useChatThreads";

interface ChatMessagePage {
  // Oldest first.
  messages: ChatMessage[];
  // Absent when there are no messages before these.
  hasOlder?: boolean;
}

/** A chat, without its messages. */
export const useChatThread = (threadID?: number) => {
  const { token, url, options } = useChatApi();

  return useQuery<ChatThread>({
    queryKey: ["chats", "thread", threadID, token],
    enabled: Boolean(token) && threadID !== undefined,
    queryFn: async () =>
      (await axios.get<ChatThread>(`${url}/${threadID}`, options)).data,
    retry: false,
  });
};

/** The messages of a chat, starting with the newest and fetching older ones when asked. */
export const useChatMessages = (
  threadID: number
): { chat: ChatState; history: ChatHistory } => {
  const { token, url: apiUrl, options } = useChatApi();
  const queryClient = useQueryClient();
  const url = `${apiUrl}/${threadID}/messages`;

  // The first page has the newest messages, and each one after it older ones.
  const pages = useInfiniteQuery({
    queryKey: ["chats", "messages", threadID, token],
    enabled: Boolean(token),
    initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam }) =>
      (
        await axios.get<ChatMessagePage>(
          pageParam === undefined ? url : `${url}?before=${pageParam}`,
          options
        )
      ).data,
    getNextPageParam: (lastPage) =>
      lastPage.hasOlder ? lastPage.messages[0]?.id : undefined,
    retry: false,
  });

  // Waits for the messages, so that a change is shown before its form closes.
  // The lists and the number of messages have changed too.
  const refresh = async () => {
    queryClient.invalidateQueries({
      queryKey: ["chats"],
      predicate: ({ queryKey }) => queryKey[1] !== "messages",
    });
    await queryClient.invalidateQueries({
      queryKey: ["chats", "messages", threadID],
    });
  };

  const postMessage = useMutation({
    mutationFn: async (input: ChatMessageInput): Promise<ChatMessage> =>
      (await axios.post<ChatMessage>(url, input, options)).data,
    onSuccess: refresh,
  });

  const editMessage = useMutation({
    mutationFn: async ({
      messageID,
      ...input
    }: ChatMessageInput & { messageID: number }): Promise<ChatMessage> =>
      (await axios.put<ChatMessage>(`${url}/${messageID}`, input, options))
        .data,
    onSuccess: refresh,
  });

  const deleteMessage = useMutation({
    mutationFn: async (messageID: number): Promise<void> => {
      await axios.delete(`${url}/${messageID}`, options);
    },
    onSuccess: refresh,
  });

  const data = pages.data?.pages
    .slice()
    .reverse()
    .flatMap((page) => page.messages);

  return {
    chat: {
      messages: {
        data,
        isLoading: pages.isLoading,
        // Messages that have been fetched are still shown if fetching more fails.
        isError: pages.isError && !data,
        error: pages.error,
      },
      postMessage,
      editMessage,
      deleteMessage,
    },
    history: {
      hasOlder: pages.hasNextPage,
      isLoadingOlder: pages.isFetchingNextPage,
      olderFailed: pages.isFetchNextPageError,
      loadOlder: () => {
        pages.fetchNextPage({ cancelRefetch: false });
      },
    },
  };
};
