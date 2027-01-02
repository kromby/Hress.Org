export interface NewsCommentAuthor {
  id: number;
  username?: string;
  name?: string;
  href?: string;
  profilePhoto?: {
    id: number;
    href: string;
  };
}

export interface NewsComment {
  id: number;
  newsId: number;
  content: string;
  author?: NewsCommentAuthor;
  inserted: string;
  insertedString?: string;
  insertedBy?: number;
  updated?: string;
  updatedBy?: number;
}
