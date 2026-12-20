import { MIN_RATINGS_FOR_AVERAGE } from "../types";
import { describeRatings } from "./BeerCounts";
import { formatAverage } from "./BeerSidebar";

interface BeerAverageProps {
  average?: number;
  ratingCount: number;
}

const lineStyle = { paddingTop: "5px" };
// A 20px box sitting on the baseline like the stars beside it, so the two
// stats are the same height and their label lines stay level. overflow:
// hidden puts the box's bottom, not the text's, on the baseline, as with the
// stars.
const valueStyle = {
  display: "inline-block",
  fontSize: "20px",
  fontWeight: 700,
  height: "20px",
  letterSpacing: 0,
  lineHeight: "20px",
  overflow: "hidden",
};

// Everyone's average for the beer and how many have rated it, for the post's
// footer stats beside my own rating, laid out like it: an icon and the value,
// then one label line. The API leaves the average out until enough members
// have rated, so one or two ratings don't give anyone away.
const BeerAverage = ({ average, ratingCount }: BeerAverageProps) => {
  const description =
    average === undefined
      ? `Meðaltal sést við ${MIN_RATINGS_FOR_AVERAGE} einkunnir`
      : `Meðaltal: ${formatAverage(average)} af 5`;

  return (
    <li data-testid="beer-average">
      <i className="icon solid fa-users fa-2x" aria-hidden="true" />
      <span
        style={valueStyle}
        data-testid="average-value"
        title={description}
        aria-label={description}
      >
        {average === undefined ? "–" : formatAverage(average)}
      </span>
      <div style={lineStyle} data-testid="average-label">
        Meðaltal · {describeRatings(ratingCount)}
      </div>
    </li>
  );
};

export default BeerAverage;
