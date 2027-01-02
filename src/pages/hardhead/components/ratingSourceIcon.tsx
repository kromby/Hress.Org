export type RatingSourceKey =
  | "imdb"
  | "rotten-tomatoes"
  | "metacritic"
  | "other";

export const normalizeRatingSource = (source: string): RatingSourceKey => {
  const normalized = source.trim().toLowerCase();

  if (normalized === "internet movie database" || normalized === "imdb") {
    return "imdb";
  }
  if (normalized === "rotten tomatoes") {
    return "rotten-tomatoes";
  }
  if (normalized === "metacritic") {
    return "metacritic";
  }

  return "other";
};

export const getRatingSourceLabel = (source: string): string => {
  const key = normalizeRatingSource(source);

  if (key === "imdb") {
    return "IMDb";
  }
  if (key === "rotten-tomatoes") {
    return "Rotten Tomatoes";
  }
  if (key === "metacritic") {
    return "Metacritic";
  }

  return source;
};

interface RatingSourceIconProps {
  source: string;
}

export const RatingSourceIcon = ({ source }: RatingSourceIconProps) => {
  const sourceKey = normalizeRatingSource(source);

  if (sourceKey === "imdb") {
    return (
      <svg
        className="movie-info-rating-icon movie-info-rating-icon--imdb"
        viewBox="0 0 36 20"
        aria-hidden="true"
        focusable="false"
        data-testid="rating-icon-imdb"
      >
        <rect width="36" height="20" rx="3" fill="#F5C518" />
        <text
          x="18"
          y="14.2"
          textAnchor="middle"
          fill="#121212"
          fontFamily="Arial, Helvetica, sans-serif"
          fontSize="11.5"
          fontWeight="900"
          letterSpacing="-0.3"
        >
          IMDb
        </text>
      </svg>
    );
  }

  if (sourceKey === "rotten-tomatoes") {
    return (
      <svg
        className="movie-info-rating-icon movie-info-rating-icon--rotten-tomatoes"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        data-testid="rating-icon-rotten-tomatoes"
      >
        <ellipse cx="12" cy="14" rx="8.5" ry="7.5" fill="#FA320A" />
        <ellipse
          cx="9.2"
          cy="11.5"
          rx="2.3"
          ry="1.3"
          transform="rotate(-24 9.2 11.5)"
          fill="#FF785A"
        />
        <path
          d="M12 7.5C11.7 5.2 10.6 3.7 8.5 3.1C9.8 4.6 10.4 6 10.8 7.6C9.3 6.5 7.4 6.1 5.6 6.7C7.6 7.5 9.1 8.3 10.4 9.4C11.4 8.5 12.6 8.5 13.6 9.4C14.9 8.3 16.4 7.5 18.4 6.7C16.6 6.1 14.7 6.5 13.2 7.6C13.6 5.9 14.2 4.5 15.6 3.1C13.5 3.7 12.4 5.2 12 7.5Z"
          fill="#0AC855"
        />
      </svg>
    );
  }

  if (sourceKey === "metacritic") {
    return (
      <svg
        className="movie-info-rating-icon movie-info-rating-icon--metacritic"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        data-testid="rating-icon-metacritic"
      >
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="#111827"
          stroke="#FFCC34"
          strokeWidth="2.2"
        />
        <text
          x="12"
          y="16.2"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Arial, Helvetica, sans-serif"
          fontSize="12"
          fontWeight="900"
          transform="rotate(-12 12 12)"
        >
          M
        </text>
      </svg>
    );
  }

  return (
    <svg
      className="movie-info-rating-icon movie-info-rating-icon--other"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      data-testid="rating-icon-other"
    >
      <path
        d="M12 2.5L14.9 8.4L21.4 9.3L16.7 13.9L17.8 20.4L12 17.3L6.2 20.4L7.3 13.9L2.6 9.3L9.1 8.4L12 2.5Z"
        fill="#73716E"
      />
    </svg>
  );
};
