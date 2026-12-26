import config from "react-global-configuration";
import { Link } from "react-router-dom";
import "./photoGrid.css";

const DEFAULT_PHOTO = "/api/images/278634/content";
const PHOTO_SIZE = 200;

export const photoUrl = (href: string | undefined, size: number): string =>
  `${config.get("apiPath")}${href || DEFAULT_PHOTO}?width=${size}&height=${size}`;

export interface PhotoGridItem {
  id: number;
  alt: string;
  photoHref?: string;
  title?: string;
  text?: string;
  to?: string;
}

interface PhotoGridProps {
  items: PhotoGridItem[];
  /** Shows only the items that fit in the first row. */
  singleRow?: boolean;
}

const PhotoGrid = ({ items, singleRow = false }: PhotoGridProps) => (
  <ul className={`photo-grid${singleRow ? " photo-grid-single-row" : ""}`}>
    {items.map((item) => {
      const content = (
        <>
          <img
            src={photoUrl(item.photoHref, PHOTO_SIZE)}
            alt={item.alt}
            loading="lazy"
          />
          {item.title ? (
            <span className="photo-grid-title">{item.title}</span>
          ) : null}
          {item.text ? <span>{item.text}</span> : null}
        </>
      );
      return (
        <li key={item.id}>
          {item.to ? <Link to={item.to}>{content}</Link> : content}
        </li>
      );
    })}
  </ul>
);

export default PhotoGrid;
