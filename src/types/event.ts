export interface EventItem {
  id: number;
  name: string;
  description?: string | null;
  location?: string | null;
  link?: string | null;
  date: string;
  startTimeString?: string | null;
  isPublic?: boolean;
}

export interface EventDetail extends EventItem {
  shownFrom?: string;
  insertedBy?: number;
}

export interface SaveEventRequest {
  name: string;
  description: string;
  location: string;
  link: string;
  date: string;
  daysShownBefore: number;
  isPublic: boolean;
}
