import axios from "axios";
import config from "react-global-configuration";
import {
  QueryKey,
  UseMutationResult,
  UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { ChatMessage, ChatMessageInput } from "../types/chat";

interface ChatOptions {
  // The messages' address under /api/, e.g. "events/7/messages".
  path: string;
  queryKey: QueryKey;
  // Called after a message is posted, edited or deleted.
  onChanged?: (change: "posted" | "edited" | "deleted") => void;
}

/** A chat's messages and how to change them. */
export interface ChatState {
  messages: Pick<
    UseQueryResult<ChatMessage[]>,
    "data" | "isLoading" | "isError" | "error"
  >;
  postMessage: UseMutationResult<ChatMessage, Error, ChatMessageInput>;
  editMessage: UseMutationResult<
    ChatMessage,
    Error,
    ChatMessageInput & { messageID: number }
  >;
  deleteMessage: UseMutationResult<void, Error, number>;
}

/** For a chat that is fetched a part at a time, the newest messages first. */
export interface ChatHistory {
  hasOlder: boolean;
  isLoadingOlder: boolean;
  olderFailed: boolean;
  loadOlder: () => void;
}

/** Reads a chat, and posts, edits and deletes the logged-in user's messages in it. */
export const useChat = ({
  path,
  queryKey,
  onChanged,
}: ChatOptions): ChatState => {
  const { authTokens } = useAuth();
  const queryClient = useQueryClient();
  const token: string | null = authTokens?.token || null;
  const url = `${config.get("apiPath")}/api/${path}`;
  const options = { headers: { "X-Custom-Authorization": `token ${token}` } };

  // Shows the change right away, then refetches to pick up others' messages.
  const update = async (
    change: (messages?: ChatMessage[]) => ChatMessage[] | undefined
  ) => {
    // A list still being fetched could be from before the change.
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData<ChatMessage[]>(queryKey, change);
    queryClient.invalidateQueries({ queryKey });
  };

  // Oldest first. Empty until someone posts.
  const messages = useQuery<ChatMessage[]>({
    queryKey,
    enabled: Boolean(token),
    queryFn: async () => (await axios.get<ChatMessage[]>(url, options)).data,
  });

  const postMessage = useMutation({
    mutationFn: async (input: ChatMessageInput): Promise<ChatMessage> =>
      (await axios.post<ChatMessage>(url, input, options)).data,
    onSuccess: async (message) => {
      // A refetch can already have brought the new message.
      await update((current) =>
        current?.some((m) => m.id === message.id)
          ? current
          : [...(current ?? []), message]
      );
      onChanged?.("posted");
    },
  });

  const editMessage = useMutation({
    mutationFn: async ({
      messageID,
      ...input
    }: ChatMessageInput & { messageID: number }): Promise<ChatMessage> =>
      (await axios.put<ChatMessage>(`${url}/${messageID}`, input, options))
        .data,
    onSuccess: async (updated) => {
      await update((current) =>
        current?.map((m) => (m.id === updated.id ? updated : m))
      );
      onChanged?.("edited");
    },
  });

  const deleteMessage = useMutation({
    mutationFn: async (messageID: number): Promise<void> => {
      await axios.delete(`${url}/${messageID}`, options);
    },
    onSuccess: async (_, messageID) => {
      await update((current) => current?.filter((m) => m.id !== messageID));
      onChanged?.("deleted");
    },
  });

  return { messages, postMessage, editMessage, deleteMessage };
};
