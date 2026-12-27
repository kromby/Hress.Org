import { ReactNode } from "react";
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
  /** A page on this site. */
  to?: string;
  /** Any other address. Opens in a new tab, and is ignored when there is a page. */
  href?: string;
}

const ItemLink = ({
  item: { to, href },
  children,
}: {
  item: PhotoGridItem;
  children: ReactNode;
}): ReactNode => {
  if (to) {
    return <Link to={to}>{children}</Link>;
  }
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return children;
};

interface PhotoGridProps {
  items: PhotoGridItem[];
  /** Shows only the items that fit in the first row. */
  singleRow?: boolean;
}

const PhotoGrid = ({ items, singleRow = false }: PhotoGridProps) => (
  <ul className={`photo-grid${singleRow ? " photo-grid-single-row" : ""}`}>
    {items.map((item) => (
      <li key={item.id}>
        <ItemLink item={item}>
          <img
            src={photoUrl(item.photoHref, PHOTO_SIZE)}
            alt={item.alt}
            loading="lazy"
          />
          {item.title ? (
            <span className="photo-grid-title">{item.title}</span>
          ) : null}
          {item.text ? <span>{item.text}</span> : null}
        </ItemLink>
      </li>
    ))}
  </ul>
);

export default PhotoGrid;
