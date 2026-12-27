import axios from "axios";
import config from "react-global-configuration";
import { useQuery } from "@tanstack/react-query";
import {
  HressGame,
  HressGameChallenge,
  HressGameChallengeSummary,
  HressGameSummary,
} from "../types/hressGame";

const get = async <T>(path: string): Promise<T> => {
  const response = await axios.get<T>(
    `${config.get("apiPath")}/api/hressgames${path}`
  );
  return response.data;
};

/** All years, newest first. */
export const useHressGames = () =>
  useQuery<HressGameSummary[]>({
    queryKey: ["hressgames"],
    queryFn: () => get<HressGameSummary[]>(""),
    retry: false,
  });

/** One year in full. Asks for nothing without a valid ID. */
export const useHressGame = (id: number | undefined) =>
  useQuery<HressGame>({
    queryKey: ["hressgames", id],
    enabled: id !== undefined,
    queryFn: () => get<HressGame>(`/${id}`),
    retry: false,
  });

/** All challenges, by name. */
export const useHressGameChallenges = () =>
  useQuery<HressGameChallengeSummary[]>({
    queryKey: ["hressgames", "challenges"],
    queryFn: () => get<HressGameChallengeSummary[]>("/challenges"),
    retry: false,
  });

/** One challenge with its winners. Asks for nothing without a valid ID. */
export const useHressGameChallenge = (id: number | undefined) =>
  useQuery<HressGameChallenge>({
    queryKey: ["hressgames", "challenges", id],
    enabled: id !== undefined,
    queryFn: () => get<HressGameChallenge>(`/challenges/${id}`),
    retry: false,
  });
