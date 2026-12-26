import axios from "axios";
import config from "react-global-configuration";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/auth";
import { ElectionStatus } from "../../types/electionStatus";

/** Only logged-in users can vote, so nothing is fetched when logged out. */
export const useElectionStatus = () => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;

  return useQuery<ElectionStatus>({
    queryKey: ["electionStatus", { token }],
    enabled: Boolean(token),
    queryFn: async (): Promise<ElectionStatus> => {
      const url = `${config.get("apiPath")}/api/elections/49`;
      const response = await axios.get<ElectionStatus>(url, {
        headers: { "X-Custom-Authorization": `token ${token}` },
      });
      return response.data;
    },
    retry: false,
  });
};
