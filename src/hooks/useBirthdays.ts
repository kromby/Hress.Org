import axios from "axios";
import config from "react-global-configuration";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/auth";
import { Birthday } from "../types/member";

// The widest row of photos.
const COUNT = 6;

/** The next birthdays in the given groups. Only for logged-in users. */
export const useBirthdays = (roles: string[]) => {
  const { authTokens } = useAuth();
  const token: string | null = authTokens?.token || null;

  return useQuery<Birthday[]>({
    queryKey: ["birthdays", { roles, token }],
    enabled: Boolean(token) && roles.length > 0,
    queryFn: async (): Promise<Birthday[]> => {
      const query = roles
        .map((role) => `role=${encodeURIComponent(role)}`)
        .join("&");
      const response = await axios.get<Birthday[]>(
        `${config.get("apiPath")}/api/users/birthdays?${query}&count=${COUNT}`,
        { headers: { "X-Custom-Authorization": `token ${token}` } }
      );
      return Array.isArray(response.data) ? response.data : [];
    },
    gcTime: 0,
    retry: false,
  });
};
