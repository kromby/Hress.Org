import axios from "axios";
import config from "react-global-configuration";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { MemberProfile } from "../types/member";

/** A member's profile. Only for logged-in users, and only for a valid ID. */
export const useMemberProfile = (id: number) => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;

  return useQuery<MemberProfile>({
    queryKey: ["memberProfile", { id, token }],
    enabled: Boolean(token) && Number.isInteger(id),
    queryFn: async (): Promise<MemberProfile> => {
      const response = await axios.get<MemberProfile>(
        `${config.get("apiPath")}/api/users/${id}/profile`,
        { headers: { "X-Custom-Authorization": `token ${token}` } }
      );
      return response.data;
    },
    gcTime: 0,
    retry: false,
  });
};
