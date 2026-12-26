import axios from "axios";
import config from "react-global-configuration";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { ConnectionOption, EventItem } from "../types/event";

/** What an event can be connected to. Give the event's id when changing one. */
export const useConnectionOptions = (eventId?: number) => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;

  return useQuery<ConnectionOption[]>({
    queryKey: ["events", "connections", eventId, token],
    queryFn: async (): Promise<ConnectionOption[]> => {
      const url = `${config.get("apiPath")}/api/events/connections`;
      const response = await axios.get<ConnectionOption[]>(
        eventId === undefined ? url : `${url}?eventId=${eventId}`,
        { headers: { "X-Custom-Authorization": `token ${token}` } }
      );
      return Array.isArray(response.data) ? response.data : [];
    },
    enabled: Boolean(token),
    gcTime: 0,
    retry: false,
    // The form and its field both use this. Without it, the field would start a failed request again
    // when it's shown, and the form would hide the field while waiting, over and over.
    retryOnMount: false,
  });
};

/** The event connected to a Hardhead night or dinner party, or null. Only for logged-in users. */
export const useConnectedEvent = (connectedId: number) => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;

  return useQuery<EventItem | null>({
    queryKey: ["events", "connected", connectedId, token],
    queryFn: async (): Promise<EventItem | null> => {
      const url = `${config.get("apiPath")}/api/events/connected/${connectedId}`;
      const response = await axios.get<EventItem | "">(url, {
        headers: { "X-Custom-Authorization": `token ${token}` },
      });
      // Empty when there is none.
      return response.data || null;
    },
    enabled: Boolean(token),
    gcTime: 0,
    retry: false,
  });
};
