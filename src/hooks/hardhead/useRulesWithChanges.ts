import axios, { AxiosError } from "axios";
import config from "react-global-configuration";
import { useQuery } from "@tanstack/react-query";
import { RuleWithChanges } from "../../types/hardhead/ruleWithChanges";

interface UseRulesWithChangesResult {
  rules: RuleWithChanges[] | undefined;
  loading: boolean;
  error: AxiosError | null;
}

/** Loads every rule that has proposed changes, with its changes, in one call. */
export const useRulesWithChanges = (): UseRulesWithChangesResult => {
  const { data, isLoading, error } = useQuery({
    queryKey: ["hardhead", "rules", "withchanges"],
    queryFn: async () => {
      const url = `${config.get("apiPath")}/api/hardhead/rules/withchanges`;
      const response = await axios.get<RuleWithChanges[]>(url);
      return response.data ?? [];
    },
  });

  return { rules: data, loading: isLoading, error: error as AxiosError | null };
};
