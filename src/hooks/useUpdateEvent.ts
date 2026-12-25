import axios from "axios";
import config from "react-global-configuration";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { eventDetailQueryKey } from "./useEvent";
import { EventDetail, SaveEventRequest } from "../types/event";

export const useUpdateEvent = (id: number | undefined) => {
  const { authTokens } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<EventDetail, unknown, SaveEventRequest>({
    mutationFn: async (request: SaveEventRequest): Promise<EventDetail> => {
      const url = `${config.get("apiPath")}/api/events/${id}`;
      const response = await axios.put<EventDetail>(url, request, {
        headers: { "X-Custom-Authorization": `token ${authTokens?.token}` },
      });
      return response.data;
    },
    onSuccess: (saved) => {
      // Opening the event again right away must not show it as it was before.
      // saved.id, because id is another event's if the page has moved on during the save.
      queryClient.setQueryData(
        eventDetailQueryKey(saved.id, authTokens?.token || null),
        saved
      );
      queryClient.invalidateQueries({ queryKey: ["events"] });
    },
  });
};
