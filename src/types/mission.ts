import { HrefEntity } from "./hrefEntity";
import { UserBasicEntity } from "./userBasicEntity";

// The API leaves out values that are empty or 0.
export interface Mission {
  id: number;
  number: number;
  location?: string;
  description?: string;
  date: string;
  dateString: string;
  commentCount?: number;
  averageRating?: number;
}

export interface MissionComment {
  id: number;
  user: UserBasicEntity;
  text: string;
  dateString: string;
  rating?: number;
}

export interface MissionDetails {
  mission: Mission;
  attendees: UserBasicEntity[];
  photos: HrefEntity[];
  comments: MissionComment[];
}
