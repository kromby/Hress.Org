import axios from "axios";
import config from "react-global-configuration";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { EventItem } from "../types/event";

export interface UseEventsOptions {
  includeNotShown?: boolean;
  enabled?: boolean;
}

export const eventsQueryKey = (
  includeNotShown: boolean,
  token: string | null
) => ["events", { includeNotShown, token }] as const;

export const clearEventsCache = (queryClient: QueryClient) =>
  queryClient.removeQueries({ queryKey: ["events"] });

export const useEvents = ({
  includeNotShown = false,
  enabled = true,
}: UseEventsOptions = {}) => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;

  return useQuery<EventItem[]>({
    queryKey: eventsQueryKey(includeNotShown, token),
    enabled,
    queryFn: async (): Promise<EventItem[]> => {
      const baseUrl = `${config.get("apiPath")}/api/events`;
      const url = includeNotShown ? `${baseUrl}?includeNotShown=true` : baseUrl;
      const response = token
        ? await axios.get<EventItem[]>(url, {
            headers: { "X-Custom-Authorization": `token ${token}` },
          })
        : await axios.get<EventItem[]>(url);
      return Array.isArray(response.data) ? response.data : [];
    },
    gcTime: 0,
    retry: false,
  });
};
