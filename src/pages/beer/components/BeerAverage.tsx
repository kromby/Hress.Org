import { MIN_RATINGS_FOR_AVERAGE } from "../types";
import { describeRatings } from "./BeerCounts";
import { formatAverage } from "./BeerSidebar";

interface BeerAverageProps {
  average?: number;
  ratingCount: number;
}

const lineStyle = { paddingTop: "5px" };
// As tall as the stars beside it, so the lines under both stay level.
const valueStyle = {
  display: "inline-block",
  fontSize: "20px",
  fontWeight: 700,
  letterSpacing: 0,
  lineHeight: "20px",
  verticalAlign: "middle",
};

// Everyone's average for the beer and how many have rated it, for the post's
// footer stats beside my own rating. The API leaves the average out until
// enough members have rated, so one or two ratings don't give anyone away.
const BeerAverage = ({ average, ratingCount }: BeerAverageProps) => (
  <li data-testid="beer-average">
    <i className="icon solid fa-users fa-2x" aria-hidden="true" />
    <span
      style={valueStyle}
      data-testid="average-value"
      aria-label={
        average === undefined
          ? "Engin meðaleinkunn enn"
          : `Meðaleinkunn: ${formatAverage(average)} af 5`
      }
    >
      {average === undefined ? "–" : formatAverage(average)}
    </span>
    <div style={lineStyle}>Meðaleinkunn</div>
    <div style={lineStyle} data-testid="average-count">
      {average === undefined
        ? `${describeRatings(ratingCount)} · sést við ${MIN_RATINGS_FOR_AVERAGE}`
        : describeRatings(ratingCount)}
    </div>
  </li>
);

export default BeerAverage;
