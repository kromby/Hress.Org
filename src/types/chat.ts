// A message in a chat. The text is plain text: render it as text, never as HTML.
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

// A new or changed message.
export interface ChatMessageInput {
  // May be empty when the message has a photo.
  text: string;
  // A photo already saved to the Hress image API. Null or undefined for none.
  imageID?: number | null;
}
