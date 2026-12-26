import axios from "axios";
import config from "react-global-configuration";
import {
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { ChatCategory, ChatThread, ChatThreadPage } from "../types/chatThread";

interface ChatThreadsOptions {
  // Only the chats in this category.
  categoryID?: number;
  // Only the chats with these words in the name or a message.
  query?: string;
  page: number;
  pageSize: number;
  enabled?: boolean;
}

/** Everything about the chat pages is kept under "chats", so signing out clears it. */
export const clearChatsCache = (queryClient: QueryClient) =>
  queryClient.removeQueries({ queryKey: ["chats"] });

/** The address of the chat API and the headers for the logged-in user. */
export const useChatApi = () => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;

  return {
    token,
    url: `${config.get("apiPath")}/api/chats`,
    options: { headers: { "X-Custom-Authorization": `token ${token}` } },
  };
};

/** A page of the chats the member can see, the most recently used first. */
export const useChatThreads = ({
  categoryID,
  query,
  page,
  pageSize,
  enabled = true,
}: ChatThreadsOptions) => {
  const { token, url, options } = useChatApi();
  const filter =
    query !== undefined
      ? `query=${encodeURIComponent(query)}&`
      : categoryID !== undefined
        ? `categoryID=${categoryID}&`
        : "";

  return useQuery<ChatThreadPage>({
    queryKey: ["chats", "list", { categoryID, query, page, pageSize, token }],
    enabled: enabled && Boolean(token),
    queryFn: async () =>
      (
        await axios.get<ChatThreadPage>(
          `${url}?${filter}page=${page}&pageSize=${pageSize}`,
          options
        )
      ).data,
    retry: false,
  });
};

/** All categories, the most recently used first. */
export const useChatCategories = () => {
  const { token, url, options } = useChatApi();

  return useQuery<ChatCategory[]>({
    queryKey: ["chats", "categories", token],
    enabled: Boolean(token),
    queryFn: async () =>
      (await axios.get<ChatCategory[]>(`${url}/categories`, options)).data,
    retry: false,
  });
};

/** Creates a chat that's open to all members. */
export const useCreateChat = () => {
  const { url, options } = useChatApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      name: string;
      categoryID: number;
    }): Promise<ChatThread> =>
      (await axios.post<ChatThread>(url, input, options)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chats"] });
    },
  });
};
