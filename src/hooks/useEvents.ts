import axios from "axios";
import config from "react-global-configuration";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { EventItem } from "../types/event";

export interface UseEventsOptions {
  includeNotShown?: boolean;
}

export const eventsQueryKey = (
  includeNotShown: boolean,
  token: string | null
) => ["events", { includeNotShown, token }] as const;

export const clearEventsCache = (queryClient: QueryClient) =>
  queryClient.removeQueries({ queryKey: ["events"] });

/** Events are only for logged-in users, so nothing is fetched when logged out. */
export const useEvents = ({
  includeNotShown = false,
}: UseEventsOptions = {}) => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;

  return useQuery<EventItem[]>({
    queryKey: eventsQueryKey(includeNotShown, token),
    enabled: Boolean(token),
    queryFn: async (): Promise<EventItem[]> => {
      const baseUrl = `${config.get("apiPath")}/api/events`;
      const url = includeNotShown ? `${baseUrl}?includeNotShown=true` : baseUrl;
      const response = await axios.get<EventItem[]>(url, {
        headers: { "X-Custom-Authorization": `token ${token}` },
      });
      return Array.isArray(response.data) ? response.data : [];
    },
    gcTime: 0,
    retry: false,
  });
};
