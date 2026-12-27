import { UserBasicEntity } from "./userBasicEntity";

// The API leaves out values that are empty.
export interface HressGameSummary {
  id: number;
  /** The year. */
  number: number;
}

export interface HressGameAlbum {
  id: number;
  name: string;
}

export interface HressGame extends HressGameSummary {
  location?: string;
  weather?: string;
  /** HTML. */
  description?: string;
  guestCount?: number;
  albums?: HressGameAlbum[];
}

export interface HressGameChallengeSummary {
  id: number;
  name?: string;
}

export interface HressGameWinner {
  id: number;
  year: number;
  position?: number;
  user: UserBasicEntity;
  /** Such as "12,50 sek.". */
  result?: string;
}

export interface HressGameChallenge extends HressGameChallengeSummary {
  /** HTML. */
  description?: string;
  /** HTML. */
  rules?: string;
  winners?: HressGameWinner[];
}
