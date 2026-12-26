// The API leaves out values that are zero, false or empty, so those are optional.

export interface ChatThread {
  id: number;
  name: string;
  categoryID: number;
  categoryName: string;
  messageCount?: number;
  // When the latest message was written, or the chat was created if it has none.
  lastActivity: string;
  // Who wrote the latest message, or created the chat if it has none.
  lastUser?: { id: number; username: string; imageID?: number };
  // The page the chat is read on, e.g. "/chat/7" or the page of its beer.
  href: string;
  canPost?: boolean;
}

export interface ChatThreadPage {
  items: ChatThread[];
  total?: number;
  page: number;
  pageSize: number;
}

export interface ChatCategory {
  id: number;
  name: string;
  chatCount?: number;
  // Absent if it has no chats.
  lastActivity?: string;
  // Whether members can create chats in it.
  canCreate?: boolean;
}
