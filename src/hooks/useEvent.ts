import axios from "axios";
import config from "react-global-configuration";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { EventDetail } from "../types/event";

export const eventDetailQueryKey = (
  id: number | undefined,
  token: string | null
) => ["events", "detail", id, token] as const;

export const useEvent = (id: number | undefined) => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;
  const isValidId = id !== undefined && Number.isInteger(id) && id > 0;

  return useQuery<EventDetail>({
    queryKey: eventDetailQueryKey(id, token),
    queryFn: async (): Promise<EventDetail> => {
      const url = `${config.get("apiPath")}/api/events/${id}`;
      const response = await axios.get<EventDetail>(url, {
        headers: { "X-Custom-Authorization": `token ${token}` },
      });
      return response.data;
    },
    enabled: isValidId && Boolean(token),
    gcTime: 0,
    retry: false,
  });
};
