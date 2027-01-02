import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import config from "react-global-configuration";
import { useAuth } from "../../../context/auth";
import { RatingsResponse } from "../../../types/ratings";

// Pass `initialRatings` when the parent already loaded them (e.g. from the hardhead list
// response) to avoid one ratings request per night.
export const useRatings = (
  id: number,
  initialRatings?: RatingsResponse | null,
  onRatingSaved?: (updated: RatingsResponse) => void
) => {
  const { authTokens } = useAuth();
  const [ratings, setRatings] = useState<RatingsResponse | undefined>(
    initialRatings ?? undefined
  );

  useEffect(() => {
    if (initialRatings !== undefined) {
      setRatings(initialRatings ?? undefined);
    }
  }, [initialRatings]);

  const getRatingData = useCallback(async () => {
    if (!authTokens) return undefined;
    const url = `${config.get("apiPath")}/api/hardhead/${id}/ratings`;
    const response = await axios.get<RatingsResponse>(url, {
      headers: { "X-Custom-Authorization": `token ${authTokens.token}` },
    });
    setRatings(response.data);
    return response.data;
  }, [id, authTokens]);

  const saveRating = async (rate: number, type: string) => {
    if (!authTokens) return;
    const url = `${config.get("apiPath")}/api/hardhead/${id}/ratings`;
    await axios.post(
      url,
      { type, rating: rate },
      { headers: { "X-Custom-Authorization": `token ${authTokens.token}` } }
    );
    const updated = await getRatingData();
    if (updated) {
      onRatingSaved?.(updated);
    }
  };

  useEffect(() => {
    if (initialRatings !== undefined) return;
    getRatingData().catch((e) => console.error(e));
  }, [getRatingData, initialRatings]);

  return { ratings, refreshRatings: getRatingData, saveRating };
};
