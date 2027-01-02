import { FormEvent, useState } from "react";
import config from "react-global-configuration";
import { Link, useLocation } from "react-router-dom";
import Post from "../../../components/post";
import "../../../components/chat/chat.css";
import { useAuth } from "../../../context/auth";
import {
  useAddNewsComment,
  useDeleteNewsComment,
  useNewsComments,
  useUpdateNewsComment,
} from "../../../hooks/useNewsComments";
import { useSignOutOnUnauthorized } from "../../../hooks/useSignOutOnUnauthorized";
import { NewsComment } from "../../../types/newsComment";
import { isUnauthorized } from "../../../utils/httpErrors";
import { formatCommentCount } from "./newsCommentCount";
import "./newsComments.css";

export const MAX_COMMENT_LENGTH = 2000;
const AVATAR_WIDTH = 80;

const formatTime = (iso: string): string =>
  new Date(iso).toLocaleString("is-IS", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const getCurrentUserId = (): number | undefined => {
  const stored = localStorage.getItem("userID");
  if (!stored) return undefined;
  const parsed = Number(stored);
  return Number.isNaN(parsed) ? undefined : parsed;
};

const CommentAvatar = ({ comment }: { comment: NewsComment }) => {
  const photoHref = comment.author?.profilePhoto?.href;
  if (photoHref) {
    return (
      <img
        className="chat-avatar"
        src={`${config.get("apiPath")}${photoHref}?width=${AVATAR_WIDTH}`}
        alt=""
        loading="lazy"
      />
    );
  }

  return (
    <span className="chat-avatar chat-avatar-none" aria-hidden="true">
      <span className="icon solid fa-user" />
    </span>
  );
};

interface EditCommentFormProps {
  comment: NewsComment;
  isPending: boolean;
  hasError: boolean;
  onSave: (content: string) => void;
  onCancel: () => void;
}

const EditCommentForm = ({
  comment,
  isPending,
  hasError,
  onSave,
  onCancel,
}: EditCommentFormProps) => {
  const [draft, setDraft] = useState(comment.content);
  const canSave = draft.trim().length > 0 && !isPending;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    onSave(draft);
  };

  return (
    <form
      data-testid="news-comment-edit-form"
      className="chat-edit-form"
      onSubmit={handleSubmit}
    >
      <textarea
        aria-label="Breyta athugasemd"
        rows={3}
        maxLength={MAX_COMMENT_LENGTH}
        value={draft}
        disabled={isPending}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="chat-edit-actions">
        <button
          type="submit"
          className="button small primary"
          disabled={!canSave}
        >
          {isPending ? "Vista…" : "Vista"}
        </button>
        <button
          type="button"
          className="button small"
          disabled={isPending}
          onClick={onCancel}
        >
          Hætta við
        </button>
        {hasError && (
          <small data-testid="news-comment-edit-error" role="alert">
            Ekki tókst að vista breytinguna. Reyndu aftur.
          </small>
        )}
      </div>
    </form>
  );
};

interface NewsCommentsProps {
  newsId: number;
  commentCount?: number;
}

const NewsComments = ({ newsId, commentCount = 0 }: NewsCommentsProps) => {
  const { authTokens } = useAuth();
  const location = useLocation();
  const isLoggedIn = Boolean(authTokens?.token);
  const currentUserId = isLoggedIn ? getCurrentUserId() : undefined;

  const {
    data: comments,
    isLoading,
    isError,
    error,
  } = useNewsComments(newsId);
  const addComment = useAddNewsComment(newsId);
  const updateComment = useUpdateNewsComment(newsId);
  const deleteComment = useDeleteNewsComment(newsId);

  const [content, setContent] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useSignOutOnUnauthorized(error);
  useSignOutOnUnauthorized(addComment.error);
  useSignOutOnUnauthorized(updateComment.error);
  useSignOutOnUnauthorized(deleteComment.error);

  if (!isLoggedIn) {
    return (
      <Post
        title="Athugasemdir"
        description={formatCommentCount(commentCount)}
        body={
          <p className="news-comments-login" data-testid="news-comments-login">
            <Link to="/login" state={{ from: location.pathname }}>
              Skráðu þig inn til að lesa athugasemdir
            </Link>
          </p>
        }
      />
    );
  }

  const canSend = content.trim().length > 0 && !addComment.isPending;
  const addFailed = addComment.isError && !isUnauthorized(addComment.error);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSend) return;

    addComment.mutate(content, {
      onSuccess: () => {
        setContent("");
      },
    });
  };

  const startEdit = (commentId: number) => {
    updateComment.reset();
    deleteComment.reset();
    setDeletingId(null);
    setEditingId(commentId);
  };

  const cancelEdit = () => {
    updateComment.reset();
    setEditingId(null);
  };

  const saveEdit = (commentId: number, nextContent: string) => {
    updateComment.mutate(
      { commentId, content: nextContent },
      {
        onSuccess: () => setEditingId(null),
      }
    );
  };

  const startDelete = (commentId: number) => {
    updateComment.reset();
    deleteComment.reset();
    setEditingId(null);
    setDeletingId(commentId);
  };

  const cancelDelete = () => {
    deleteComment.reset();
    setDeletingId(null);
  };

  const confirmDelete = (commentId: number) => {
    deleteComment.mutate(commentId, {
      onSuccess: () => setDeletingId(null),
    });
  };

  const headerCount =
    comments && comments.length > 0
      ? formatCommentCount(comments.length)
      : undefined;

  return (
    <Post
      title="Athugasemdir"
      description={headerCount}
      body={
        <div className="news-comments" data-testid="news-comments">
          {isLoading ? (
            <p data-testid="news-comments-loading">Sæki athugasemdir…</p>
          ) : isError ? (
            <p data-testid="news-comments-error">
              Ekki tókst að sækja athugasemdir.
            </p>
          ) : comments && comments.length > 0 ? (
            <ol className="chat-list" aria-label="Athugasemdir">
              {comments.map((comment) => {
                const authorId = comment.insertedBy ?? comment.author?.id;
                const authorName =
                  comment.author?.username || comment.author?.name || "";
                const isOwn =
                  currentUserId !== undefined && authorId === currentUserId;
                const isEditing = editingId === comment.id;
                const isDeleting = deletingId === comment.id;

                return (
                  <li
                    key={comment.id}
                    data-testid="news-comment"
                    className="chat-message"
                  >
                    <CommentAvatar comment={comment} />
                    <div className="chat-body">
                      <div className="chat-meta">
                        <strong className="chat-name">{authorName}</strong>
                        <small>
                          <time dateTime={comment.inserted}>
                            {formatTime(comment.inserted)}
                          </time>
                          {comment.updated && (
                            <span className="chat-edited"> (breytt)</span>
                          )}
                        </small>
                      </div>
                      {isEditing ? (
                        <EditCommentForm
                          comment={comment}
                          isPending={updateComment.isPending}
                          hasError={
                            updateComment.isError &&
                            !isUnauthorized(updateComment.error)
                          }
                          onSave={(nextContent) =>
                            saveEdit(comment.id, nextContent)
                          }
                          onCancel={cancelEdit}
                        />
                      ) : (
                        <>
                          {/* Plain text only: never render comment content as HTML. */}
                          <div className="chat-bubble">
                            <p className="chat-text">{comment.content}</p>
                          </div>
                          {isOwn && isDeleting ? (
                            <div
                              className="chat-actions"
                              data-testid="news-comment-delete-confirm"
                            >
                              <span className="chat-confirm-prompt">
                                Eyða athugasemd?
                              </span>
                              <button
                                type="button"
                                className="chat-action chat-action-danger"
                                disabled={deleteComment.isPending}
                                onClick={() => confirmDelete(comment.id)}
                              >
                                {deleteComment.isPending ? "Eyði…" : "Eyða"}
                              </button>
                              <button
                                type="button"
                                className="chat-action"
                                disabled={deleteComment.isPending}
                                onClick={cancelDelete}
                              >
                                Hætta við
                              </button>
                              {deleteComment.isError &&
                                !isUnauthorized(deleteComment.error) && (
                                  <small
                                    data-testid="news-comment-delete-error"
                                    role="alert"
                                  >
                                    Ekki tókst að eyða athugasemdinni. Reyndu
                                    aftur.
                                  </small>
                                )}
                            </div>
                          ) : (
                            isOwn && (
                              <div className="chat-actions">
                                <button
                                  type="button"
                                  className="chat-action"
                                  onClick={() => startEdit(comment.id)}
                                >
                                  Breyta
                                </button>
                                <button
                                  type="button"
                                  className="chat-action"
                                  onClick={() => startDelete(comment.id)}
                                >
                                  Eyða
                                </button>
                              </div>
                            )
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p data-testid="news-comments-empty">Engar athugasemdir enn.</p>
          )}

          <form
            data-testid="news-comment-composer"
            className="news-comment-composer"
            onSubmit={handleSubmit}
          >
            <label htmlFor={`news-comment-input-${newsId}`}>
              Skrifa athugasemd
            </label>
            <textarea
              id={`news-comment-input-${newsId}`}
              rows={3}
              maxLength={MAX_COMMENT_LENGTH}
              placeholder="Skrifaðu athugasemd..."
              value={content}
              disabled={addComment.isPending}
              onChange={(e) => setContent(e.target.value)}
            />
            <div className="news-comment-composer-actions">
              <button type="submit" className="button" disabled={!canSend}>
                {addComment.isPending ? "Sendi…" : "Senda"}
              </button>
              {addFailed && (
                <small data-testid="news-comment-post-error" role="alert">
                  Ekki tókst að senda athugasemdina. Reyndu aftur.
                </small>
              )}
            </div>
          </form>
        </div>
      }
    />
  );
};

export default NewsComments;
