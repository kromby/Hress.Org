import axios from "axios";
import config from "react-global-configuration";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { EventRsvp, RsvpAnswer } from "../types/event";

// Under "events", so signing out clears it with the rest.
export const eventRsvpsQueryKey = (eventId: number, token: string | null) =>
  ["events", "rsvps", eventId, token] as const;

export const useEventRsvps = (eventId: number) => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;

  return useQuery<EventRsvp[]>({
    queryKey: eventRsvpsQueryKey(eventId, token),
    queryFn: async (): Promise<EventRsvp[]> => {
      const url = `${config.get("apiPath")}/api/events/${eventId}/rsvps`;
      const response = await axios.get<EventRsvp[]>(url, {
        headers: { "X-Custom-Authorization": `token ${token}` },
      });
      return response.data;
    },
    enabled: Boolean(token),
    gcTime: 0,
    retry: false,
  });
};

/** Saves the logged-in user's own answer. The API returns everyone's answers after the save. */
export const useSaveRsvp = (eventId: number) => {
  const { authTokens } = useAuth();
  const queryClient = useQueryClient();
  const token: string | null = authTokens?.token || null;
  const queryKey = eventRsvpsQueryKey(eventId, token);

  return useMutation<EventRsvp[], unknown, RsvpAnswer>({
    mutationFn: async (answer: RsvpAnswer): Promise<EventRsvp[]> => {
      const url = `${config.get("apiPath")}/api/events/${eventId}/rsvp`;
      const response = await axios.put<EventRsvp[]>(
        url,
        { answer },
        { headers: { "X-Custom-Authorization": `token ${token}` } }
      );
      return response.data;
    },
    // A list still being fetched could be from before the save.
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    onSuccess: (rsvps) => {
      queryClient.setQueryData(queryKey, rsvps);
    },
  });
};
