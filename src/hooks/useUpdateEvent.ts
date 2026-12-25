import axios from "axios";
import config from "react-global-configuration";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
    },
  });
};
