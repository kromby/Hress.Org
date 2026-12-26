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

export type ConnectionType = "hardhead" | "dinnerparty";

/** The Hardhead night or dinner party an event is connected to. */
export interface EventConnection {
  type: ConnectionType;
  id: number;
  name: string;
  href: string;
}

export interface ConnectionOption extends EventConnection {
  // Missing when only the month is known.
  date?: string | null;
  dateString: string;
  location?: string | null;
}

export interface EventDetail extends EventItem {
  shownFrom?: string;
  insertedBy?: number;
  connectedTo?: EventConnection | null;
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
  connectedTo: Pick<EventConnection, "type" | "id"> | null;
}
