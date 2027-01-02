import axios from "axios";
import config from "react-global-configuration";
import { useQuery } from "@tanstack/react-query";
import { HardheadNight } from "../../types/hardheadNight";

const HARDHEAD_REQUEST_TIMEOUT_MS = 30000;
const MAX_TRANSIENT_RETRIES = 2;

const TRANSIENT_ERROR_CODES = new Set([
  "ECONNABORTED",
  "ETIMEDOUT",
  "ERR_NETWORK",
]);

/** Returns true for timeouts, network drops, and 5xx responses that are safe to retry. */
export const isTransientNetworkError = (error: unknown): boolean => {
  if (!axios.isAxiosError(error)) return false;
  if (error.code && TRANSIENT_ERROR_CODES.has(error.code)) return true;
  if (!error.response) return true;
  return error.response.status >= 500;
};

export const useHardheadNightsByHref = (href?: string) => {
  const { data, isLoading, isError, error, refetch } = useQuery<
    HardheadNight[]
  >({
    queryKey: ["hardhead", "nights", href],
    enabled: Boolean(href),
    queryFn: async () => {
      const url = `${config.get("apiPath")}${href}`;
      const response = await axios.get<HardheadNight[]>(url, {
        timeout: HARDHEAD_REQUEST_TIMEOUT_MS,
      });
      return Array.isArray(response.data) ? response.data : [];
    },
    retry: (failureCount, err) =>
      failureCount < MAX_TRANSIENT_RETRIES && isTransientNetworkError(err),
    staleTime: 5 * 60 * 1000,
  });

  return {
    nights: data ?? [],
    isLoading,
    isError,
    error,
    refetch,
  };
};

export const useHardhead = () => {
  const fetchByHref = async (href: string) => {
    const url = `${config.get("apiPath")}${href}`;
    const response = await axios.get(url, {
      timeout: HARDHEAD_REQUEST_TIMEOUT_MS,
    });
    return response.data;
  };

  const fetchByUserId = async (userId: number) => {
    const url = `${config.get("apiPath")}/api/hardhead?userID=${userId}`;
    const response = await axios.get(url);
    return response.data;
  };

  const fetchNextHardhead = async () => {
    const url = `${config.get("apiPath")}/api/hardhead`;
    const response = await axios.get(url);
    return response.data;
  };

  return {
    fetchByHref,
    fetchByUserId,
    fetchNextHardhead,
  };
};
