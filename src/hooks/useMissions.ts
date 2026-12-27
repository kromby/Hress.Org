import axios from "axios";
import config from "react-global-configuration";
import { useQuery } from "@tanstack/react-query";
import { Mission, MissionDetails } from "../types/mission";

/** All visits, highest number first, without their descriptions. */
export const useMissions = () =>
  useQuery<Mission[]>({
    queryKey: ["missions"],
    queryFn: async (): Promise<Mission[]> => {
      const response = await axios.get<Mission[]>(
        `${config.get("apiPath")}/api/missions`
      );
      return response.data;
    },
    retry: false,
  });

/** One visit in full. Asks for nothing without a valid ID. */
export const useMission = (id: number | undefined) =>
  useQuery<MissionDetails>({
    queryKey: ["missions", id],
    enabled: Number.isInteger(id),
    queryFn: async (): Promise<MissionDetails> => {
      const response = await axios.get<MissionDetails>(
        `${config.get("apiPath")}/api/missions/${id}`
      );
      return response.data;
    },
    retry: false,
  });
