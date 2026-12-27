import StarRating from "../../components/StarRating";

const STARS = 10;

// StarRating requires a handler even when read-only.
const ignoreRatingChange = () => undefined;

const MissionRating = ({ rating }: { rating?: number }) =>
  rating ? (
    <span
      className="mission-rating"
      role="img"
      aria-label={`Einkunn: ${rating} af ${STARS}`}
    >
      <StarRating
        rating={rating}
        starRatedColor="gold"
        starHoverColor="orange"
        starEmptyColor="rgb(226, 226, 226)"
        changeRating={ignoreRatingChange}
        numberOfStars={STARS}
        starDimension="14px"
        starSpacing="1px"
        readonly
      />
    </span>
  ) : null;

export default MissionRating;
