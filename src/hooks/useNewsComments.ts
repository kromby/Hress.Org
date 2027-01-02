import axios from "axios";
import config from "react-global-configuration";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { NewsComment } from "../types/newsComment";

export const newsCommentsKey = (newsId: number | undefined) =>
  ["news", newsId, "comments"] as const;

export const useNewsComments = (newsId: number | undefined) => {
  const { authTokens } = useAuth();
  const isLoggedIn = Boolean(authTokens?.token);

  return useQuery<NewsComment[]>({
    queryKey: newsCommentsKey(newsId),
    queryFn: async (): Promise<NewsComment[]> => {
      const url = `${config.get("apiPath")}/api/news/${newsId}/comments`;
      const response = await axios.get<NewsComment[]>(url);
      return Array.isArray(response.data) ? response.data : [];
    },
    enabled: isLoggedIn && newsId !== undefined && newsId > 0,
    retry: false,
  });
};

export const useAddNewsComment = (newsId: number) => {
  const queryClient = useQueryClient();
  const commentsKey = newsCommentsKey(newsId);

  return useMutation({
    mutationFn: async (content: string): Promise<NewsComment> => {
      const url = `${config.get("apiPath")}/api/news/${newsId}/comments`;
      const response = await axios.post<NewsComment>(url, { content });
      return response.data;
    },
    onSuccess: async (created) => {
      await queryClient.cancelQueries({ queryKey: commentsKey });
      queryClient.setQueryData<NewsComment[]>(commentsKey, (current) =>
        current?.some((c) => c.id === created.id)
          ? current
          : [...(current ?? []), created]
      );
      // Prefix match invalidates both ["news", newsId] (commentCount) and ["news", newsId, "comments"].
      await queryClient.invalidateQueries({ queryKey: ["news", newsId] });
    },
  });
};

export const useUpdateNewsComment = (newsId: number) => {
  const queryClient = useQueryClient();
  const commentsKey = newsCommentsKey(newsId);

  return useMutation({
    mutationFn: async ({
      commentId,
      content,
    }: {
      commentId: number;
      content: string;
    }): Promise<NewsComment> => {
      const url = `${config.get("apiPath")}/api/news/${newsId}/comments/${commentId}`;
      const response = await axios.put<NewsComment>(url, { content });
      return response.data;
    },
    onSuccess: async (updated) => {
      await queryClient.cancelQueries({ queryKey: commentsKey });
      queryClient.setQueryData<NewsComment[]>(commentsKey, (current) =>
        current?.map((c) => (c.id === updated.id ? updated : c))
      );
      await queryClient.invalidateQueries({
        queryKey: commentsKey,
        exact: true,
      });
    },
  });
};

export const useDeleteNewsComment = (newsId: number) => {
  const queryClient = useQueryClient();
  const commentsKey = newsCommentsKey(newsId);

  return useMutation({
    mutationFn: async (commentId: number): Promise<void> => {
      const url = `${config.get("apiPath")}/api/news/${newsId}/comments/${commentId}`;
      await axios.delete(url);
    },
    onSuccess: async (_, commentId) => {
      await queryClient.cancelQueries({ queryKey: commentsKey });
      queryClient.setQueryData<NewsComment[]>(commentsKey, (current) =>
        current?.filter((c) => c.id !== commentId)
      );
      // Prefix match invalidates both ["news", newsId] (commentCount) and ["news", newsId, "comments"].
      await queryClient.invalidateQueries({ queryKey: ["news", newsId] });
    },
  });
};
