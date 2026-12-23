import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { hressApiUrl, useHressAuth } from "../hress";
import {
  Beer,
  BeerSummary,
  CatalogBeer,
  ChatMessage,
  LatestChatMessage,
  NewBeerInput,
  RankedBeer,
  Rating,
  Season,
  SeasonWinner,
} from "../types";

// The backend omits default and null values, so a closed season arrives
// without `isOpen` and an open season without `endDate`.
const normalizeSeason = (raw: Partial<Season>): Season => ({
  ...(raw as Season),
  isOpen: raw.isOpen ?? false,
});

const isNotFound = (error: unknown): boolean =>
  (error as { response?: { status?: number } } | null)?.response?.status ===
  404;

export const isUnauthorized = (error: unknown): boolean =>
  (error as { response?: { status?: number } } | null)?.response?.status ===
  401;

// A 409 with a plain-text body means the season closed in the meantime.
// (A duplicate is a 409 with an object body.)
export const isSeasonClosed = (error: unknown): boolean => {
  const response = (
    error as { response?: { status?: number; data?: unknown } } | null
  )?.response;
  return response?.status === 409 && typeof response.data === "string";
};

export interface LiveQueryOptions {
  refetchOnWindowFocus?: boolean;
  refetchInterval?: number | false;
}

export const useCurrentSeason = (options?: LiveQueryOptions) => {
  const { isLoggedIn, headers } = useHressAuth();

  return useQuery<Season | null>({
    queryKey: ["beer", "season", "current"],
    enabled: isLoggedIn,
    refetchOnWindowFocus: options?.refetchOnWindowFocus,
    refetchInterval: options?.refetchInterval
      ? (query) => (query.state.data?.isOpen ? options.refetchInterval : false)
      : options?.refetchInterval,
    queryFn: async () => {
      try {
        const response = await axios.get<Partial<Season>>(
          hressApiUrl("beer/seasons/current"),
          { headers }
        );
        return normalizeSeason(response.data);
      } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
      }
    },
  });
};

export const seasonBeersKey = (seasonID?: string) => [
  "beer",
  "season",
  seasonID,
  "beers",
];

export const useSeasonBeers = (
  seasonID?: string,
  options?: LiveQueryOptions
) => {
  const { isLoggedIn, headers } = useHressAuth();

  return useQuery<BeerSummary[]>({
    queryKey: seasonBeersKey(seasonID),
    enabled: isLoggedIn && Boolean(seasonID),
    refetchOnWindowFocus: options?.refetchOnWindowFocus,
    refetchInterval: options?.refetchInterval,
    queryFn: async () => {
      const response = await axios.get<BeerSummary[]>(
        hressApiUrl(`beer/seasons/${encodeURIComponent(seasonID ?? "")}/beers`),
        { headers }
      );
      return response.data;
    },
  });
};

export const topBeerKey = (seasonID?: string) => [
  "beer",
  "season",
  seasonID,
  "top",
];

// The season's top beer, or null until enough beers have enough ratings (204).
export const useTopBeer = (seasonID?: string) => {
  const { isLoggedIn, headers } = useHressAuth();

  return useQuery<RankedBeer | null>({
    queryKey: topBeerKey(seasonID),
    enabled: isLoggedIn && Boolean(seasonID),
    queryFn: async () => {
      const response = await axios.get<RankedBeer | "">(
        hressApiUrl(`beer/seasons/${encodeURIComponent(seasonID ?? "")}/top`),
        { headers }
      );
      return response.status === 204 || !response.data ? null : response.data;
    },
  });
};

// The winners of the earlier seasons of the same type, newest first.
export const useSeasonWinners = (seasonID?: string) => {
  const { isLoggedIn, headers } = useHressAuth();

  return useQuery<SeasonWinner[]>({
    queryKey: ["beer", "season", seasonID, "winners"],
    enabled: isLoggedIn && Boolean(seasonID),
    queryFn: async () => {
      const response = await axios.get<SeasonWinner[]>(
        hressApiUrl(
          `beer/seasons/${encodeURIComponent(seasonID ?? "")}/winners`
        ),
        { headers }
      );
      return response.data;
    },
  });
};

export const latestMessageKey = (seasonID?: string) => [
  "beer",
  "season",
  seasonID,
  "latestMessage",
];

// The newest chat message in the season, or null until someone posts (204).
export const useLatestMessage = (seasonID?: string) => {
  const { isLoggedIn, headers } = useHressAuth();

  return useQuery<LatestChatMessage | null>({
    queryKey: latestMessageKey(seasonID),
    enabled: isLoggedIn && Boolean(seasonID),
    queryFn: async () => {
      const response = await axios.get<LatestChatMessage | "">(
        hressApiUrl(
          `beer/seasons/${encodeURIComponent(seasonID ?? "")}/messages/latest`
        ),
        { headers }
      );
      return response.status === 204 || !response.data ? null : response.data;
    },
  });
};

// Saves the current user's stars for a beer. Rating again replaces the earlier rating.
export const useSaveRating = (seasonID: string, beerID: string) => {
  const { headers } = useHressAuth();
  const queryClient = useQueryClient();

  return useMutation({
    // Saves for the same beer run one at a time, in the order they were made,
    // so the last tap is the rating that's kept.
    scope: { id: `beer-rating:${seasonID}:${beerID}` },
    mutationFn: async (stars: number): Promise<Rating> => {
      const response = await axios.put<Rating>(
        hressApiUrl(
          `beer/seasons/${encodeURIComponent(seasonID)}/beers/${encodeURIComponent(beerID)}/rating`
        ),
        { stars },
        { headers }
      );
      return response.data;
    },
    onSuccess: (rating) => {
      queryClient.setQueryData<BeerSummary[]>(
        seasonBeersKey(seasonID),
        (summaries) =>
          summaries?.map((s) =>
            s.beer.id === beerID
              ? { ...s, myRating: rating.stars, myRatedAt: rating.updated }
              : s
          )
      );
      queryClient.invalidateQueries({ queryKey: seasonBeersKey(seasonID) });
      queryClient.invalidateQueries({ queryKey: topBeerKey(seasonID) });
    },
  });
};

// Not under seasonBeersKey, so saving a rating doesn't refetch the chat.
export const messagesKey = (seasonID: string, beerID: string) => [
  "beer",
  "season",
  seasonID,
  "messages",
  beerID,
];

// The beer's chat, oldest first. Empty until someone posts.
export const useMessages = (seasonID: string, beerID: string) => {
  const { isLoggedIn, headers } = useHressAuth();

  return useQuery<ChatMessage[]>({
    queryKey: messagesKey(seasonID, beerID),
    enabled: isLoggedIn,
    queryFn: async () => {
      const response = await axios.get<ChatMessage[]>(
        hressApiUrl(
          `beer/seasons/${encodeURIComponent(seasonID)}/beers/${encodeURIComponent(beerID)}/messages`
        ),
        { headers }
      );
      return response.data;
    },
  });
};

export interface NewChatMessage {
  // May be empty when the message has a photo.
  text: string;
  // A photo already saved to the Hress image API.
  imageID?: number;
}

// Posts a message (text, a photo, or both) to the beer's chat. The first
// message also creates the beer's chat thread.
export const usePostMessage = (seasonID: string, beerID: string) => {
  const { headers } = useHressAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      text,
      imageID,
    }: NewChatMessage): Promise<ChatMessage> => {
      const response = await axios.post<ChatMessage>(
        hressApiUrl(
          `beer/seasons/${encodeURIComponent(seasonID)}/beers/${encodeURIComponent(beerID)}/messages`
        ),
        imageID === undefined ? { text } : { text, imageID },
        { headers }
      );
      return response.data;
    },
    onSuccess: (message) => {
      // Show the new message right away, then refetch to pick up others' messages.
      queryClient.setQueryData<ChatMessage[]>(
        messagesKey(seasonID, beerID),
        (messages) => [...(messages ?? []), message]
      );
      queryClient.invalidateQueries({
        queryKey: messagesKey(seasonID, beerID),
      });
      queryClient.invalidateQueries({ queryKey: latestMessageKey(seasonID) });
      queryClient.invalidateQueries({ queryKey: seasonBeersKey(seasonID) });
    },
  });
};

export interface EditChatMessage {
  messageID: number;
  // May be empty when the message has a photo.
  text: string;
  // The photo to keep or attach, or null/undefined to remove it.
  imageID?: number | null;
}

// Edits the current user's own chat message (text, photo, or both).
export const useEditMessage = (seasonID: string, beerID: string) => {
  const { headers } = useHressAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      messageID,
      text,
      imageID,
    }: EditChatMessage): Promise<ChatMessage> => {
      const response = await axios.put<ChatMessage>(
        hressApiUrl(
          `beer/seasons/${encodeURIComponent(seasonID)}/beers/${encodeURIComponent(beerID)}/messages/${messageID}`
        ),
        imageID === undefined ? { text } : { text, imageID },
        { headers }
      );
      return response.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<ChatMessage[]>(
        messagesKey(seasonID, beerID),
        (messages) => messages?.map((m) => (m.id === updated.id ? updated : m))
      );
      queryClient.invalidateQueries({
        queryKey: messagesKey(seasonID, beerID),
      });
      queryClient.invalidateQueries({ queryKey: latestMessageKey(seasonID) });
    },
  });
};

// Deletes the current user's own chat message.
export const useDeleteMessage = (seasonID: string, beerID: string) => {
  const { headers } = useHressAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (messageID: number): Promise<void> => {
      await axios.delete(
        hressApiUrl(
          `beer/seasons/${encodeURIComponent(seasonID)}/beers/${encodeURIComponent(beerID)}/messages/${messageID}`
        ),
        { headers }
      );
    },
    onSuccess: (_, messageID) => {
      queryClient.setQueryData<ChatMessage[]>(
        messagesKey(seasonID, beerID),
        (messages) => messages?.filter((m) => m.id !== messageID)
      );
      queryClient.invalidateQueries({
        queryKey: messagesKey(seasonID, beerID),
      });
      queryClient.invalidateQueries({ queryKey: latestMessageKey(seasonID) });
      queryClient.invalidateQueries({ queryKey: seasonBeersKey(seasonID) });
    },
  });
};

// Searches the beer catalog by name. Waits for at least two characters.
export const useCatalogSearch = (query: string) => {
  const { headers } = useHressAuth();
  const trimmed = query.trim();

  return useQuery<CatalogBeer[]>({
    queryKey: ["beer", "catalog", trimmed],
    enabled: trimmed.length >= 2,
    queryFn: async () => {
      const response = await axios.get<CatalogBeer[]>(
        hressApiUrl(`beer/beers?query=${encodeURIComponent(trimmed)}`),
        { headers }
      );
      return response.data;
    },
  });
};

// Adds a catalog beer to the season. The variable is the beer ID.
export const useAddBeerToSeason = (seasonID: string) => {
  const { headers } = useHressAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (beerID: string): Promise<Beer> => {
      const response = await axios.post<Beer>(
        hressApiUrl(`beer/seasons/${encodeURIComponent(seasonID)}/beers`),
        { beerID },
        { headers }
      );
      return response.data;
    },
    // Returned so the mutation resolves after the season list has been
    // refetched; the beer's page reads the beer from that list.
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: seasonBeersKey(seasonID),
        refetchType: "all",
      }),
  });
};

// Thrown when the beer is already in the catalog (same name and producer).
export class DuplicateBeerError extends Error {
  constructor(public existing: Beer) {
    super(`The beer '${existing.name}' already exists.`);
    Object.setPrototypeOf(this, DuplicateBeerError.prototype);
    this.name = "DuplicateBeerError";
  }
}

// A 409 with the existing beer in the body means another catalog beer has
// the same name and producer.
const toDuplicateBeerError = (error: unknown): DuplicateBeerError | null => {
  const response = (
    error as {
      response?: { status?: number; data?: { duplicate?: Beer } };
    } | null
  )?.response;
  return response?.status === 409 && response.data?.duplicate
    ? new DuplicateBeerError(response.data.duplicate)
    : null;
};

// Creates a new beer in the catalog and adds it to the season.
export const useCreateBeer = (seasonID: string) => {
  const { headers } = useHressAuth();
  const queryClient = useQueryClient();

  return useMutation<Beer, unknown, NewBeerInput>({
    mutationFn: async (input) => {
      try {
        const response = await axios.post<Beer>(
          hressApiUrl(`beer/seasons/${encodeURIComponent(seasonID)}/beers`),
          { beer: input },
          { headers }
        );
        return response.data;
      } catch (error) {
        throw toDuplicateBeerError(error) ?? error;
      }
    },
    // Returned so the mutation resolves after the season list has been
    // refetched; the beer's page reads the beer from that list.
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: seasonBeersKey(seasonID),
        refetchType: "all",
      }),
  });
};

export interface BeerPermissions {
  canEditBeers: boolean;
}

// What the current user may do with the beers. Any error (not logged in,
// API down) means no extra permissions; the page works the same without them.
export const useBeerPermissions = () => {
  const { isLoggedIn, userID, headers } = useHressAuth();

  return useQuery<BeerPermissions>({
    queryKey: ["beer", "permissions", userID],
    enabled: isLoggedIn,
    queryFn: async () => {
      try {
        const response = await axios.get<Partial<BeerPermissions>>(
          hressApiUrl("beer/permissions"),
          { headers }
        );
        return { canEditBeers: response.data?.canEditBeers === true };
      } catch {
        return { canEditBeers: false };
      }
    },
  });
};

// Every season's beer list: ["beer", "season", seasonID, "beers"].
const isSeasonBeersKey = (queryKey: readonly unknown[]): boolean =>
  queryKey.length === 4 &&
  queryKey[0] === "beer" &&
  queryKey[1] === "season" &&
  queryKey[3] === "beers";

// Changes a catalog beer (admins only). Leaving out imageID keeps its photo.
export const useUpdateBeer = (beerID: string) => {
  const { headers } = useHressAuth();
  const queryClient = useQueryClient();

  return useMutation<Beer, unknown, NewBeerInput>({
    mutationFn: async (input) => {
      try {
        const response = await axios.put<Beer>(
          hressApiUrl(`beer/beers/${encodeURIComponent(beerID)}`),
          input,
          { headers }
        );
        return response.data;
      } catch (error) {
        throw toDuplicateBeerError(error) ?? error;
      }
    },
    onSuccess: (beer) => {
      // Show the new values right away in every season list that has the
      // beer, then refetch the lists and the catalog search.
      queryClient.setQueriesData<BeerSummary[]>(
        { predicate: (query) => isSeasonBeersKey(query.queryKey) },
        (summaries) =>
          summaries?.map((s) => (s.beer.id === beerID ? { ...s, beer } : s))
      );
      queryClient.invalidateQueries({ queryKey: ["beer", "catalog"] });
      // Returned so the mutation resolves after the lists have been refetched.
      return queryClient.invalidateQueries({
        predicate: (query) => isSeasonBeersKey(query.queryKey),
      });
    },
  });
};
