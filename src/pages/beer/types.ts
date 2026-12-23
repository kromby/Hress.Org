export interface Season {
  id: string;
  name: string;
  typeID?: number;
  // The type's name, e.g. "Jólabjór". Only on the current season, absent if it has no type.
  typeName?: string;
  startDate: string;
  endDate?: string;
  isOpen: boolean;
}

export interface Beer {
  id: string;
  name: string;
  producer: string;
  // The backend omits default values, so a 0% beer arrives without this.
  alcoholPercentage?: number;
  country: string;
  vinbudinUrl?: string;
  // e.g. "Lager"; absent if not entered.
  style?: string;
  description?: string;
  // The cover photo in the hress.org image store, absent if it has none.
  imageID?: number;
  registeredBy: number;
  registeredAt: string;
}

export interface BeerSummary {
  beer: Beer;
  // The current user's stars, absent if they haven't rated the beer.
  myRating?: number;
  // When the current user last rated the beer (ISO UTC), absent if unrated.
  myRatedAt?: string;
  // How many members have rated it and how many chat messages there are.
  // The backend omits zeros, so absent means 0.
  ratingCount?: number;
  messageCount?: number;
  // Everyone's average stars (one decimal), absent until the beer has
  // MIN_RATINGS_FOR_AVERAGE ratings.
  average?: number;
  // 1-based place on the season leaderboard (ties share a rank), absent when unranked.
  rank?: number;
}

// The number of ratings a beer needs before its average is shown, the same
// as RankingInteractor.MinRatings in the API.
export const MIN_RATINGS_FOR_AVERAGE = 3;

// A beer with its average stars (one decimal) and number of ratings in a season.
export interface RankedBeer {
  beer: Beer;
  average: number;
  ratingCount: number;
}

// The top beer of an earlier season.
export interface SeasonWinner {
  seasonID: string;
  seasonName: string;
  // The year the season started.
  year: number;
  winner: RankedBeer;
}

export interface Rating {
  seasonID: string;
  beerID: string;
  userID: number;
  stars: number;
  created: string;
  updated: string;
}

// A message in a beer's chat. The text is plain text: render it as text, never as HTML.
export interface ChatMessage {
  id: number;
  userID: number;
  username: string;
  // The author's profile photo, absent if they have none.
  authorImageID?: number;
  // Empty for a message that is only a photo.
  text: string;
  // A photo in the Hress image API, absent if the message has none.
  imageID?: number;
  created: string;
  // When the message was last edited, absent if never.
  edited?: string;
}

// The newest chat message in a season, with the beer it's about.
export interface LatestChatMessage {
  beer: Beer;
  message: ChatMessage;
}

// A catalog search hit. The backend omits false and null values.
export interface CatalogBeer {
  beer: Beer;
  latestSeasonID?: string;
  latestSeasonName?: string;
  inCurrentSeason?: boolean;
}

// What the register form sends to create a new catalog beer.
export interface NewBeerInput {
  name: string;
  producer: string;
  country: string;
  alcoholPercentage: number;
  vinbudinUrl?: string;
  style?: string;
  description?: string;
  imageID?: number;
}
