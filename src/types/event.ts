import { UserBasicEntity } from "./userBasicEntity";

export interface EventItem {
  id: number;
  name: string;
  description?: string | null;
  location?: string | null;
  link?: string | null;
  date: string;
  startTimeString?: string | null;
}

export interface EventDetail extends EventItem {
  shownFrom?: string;
  insertedBy?: number;
}

export type RsvpAnswer = "yes" | "maybe" | "no";

export interface EventRsvp {
  user: UserBasicEntity;
  answer: RsvpAnswer;
}

export interface SaveEventRequest {
  name: string;
  description: string;
  location: string;
  link: string;
  date: string;
  daysShownBefore: number;
}
