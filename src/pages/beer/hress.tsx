// The only file in src/pages/beer that depends on the rest of hress.org
// (login, current user, API base URL, page layout). Extracting BeerRater means swapping this file.
import { ReactNode } from "react";
import config from "react-global-configuration";
import { Link } from "react-router-dom";
import { Intro, Post } from "../../components";
// The mini-post styles; Post brings in the rest of the card styles.
import "../../components/post.css";
import { useAuth } from "../../context/auth";
import { useAlbums } from "../../hooks/useAlbums";
import { useImages } from "../../hooks/useImages";
import { ImageContainer } from "../../types/image";

export interface HressAuth {
  isLoggedIn: boolean;
  userID?: number;
  headers: Record<string, string>;
  // Clears the stored Hress login, e.g. after the API rejects the token.
  signOut: () => void;
}

export const useHressAuth = (): HressAuth => {
  const { authTokens, setAuthTokens } = useAuth();
  const token: string | undefined = authTokens?.token;
  const signOut = () => setAuthTokens();

  if (!token) {
    return { isLoggedIn: false, headers: {}, signOut };
  }

  const storedUserID = localStorage.getItem("userID");
  const userID = storedUserID !== null ? Number(storedUserID) : undefined;

  return {
    isLoggedIn: true,
    userID: userID !== undefined && !Number.isNaN(userID) ? userID : undefined,
    headers: { "X-Custom-Authorization": `token ${token}` },
    signOut,
  };
};

export const hressApiUrl = (path: string): string =>
  `${config.get("apiPath")}/api/${path}`;

// An image in the hress.org image store, scaled to the given width.
export const hressImageUrl = (imageID: number, width: number): string =>
  hressApiUrl(`images/${imageID}/content?width=${width}`);

// The hress.org album that collects the beer photos.
export const BEER_ALBUM_ID = 46153;

// Saves beer photos in the hress.org image store and album.
export const useHressPhotos = () => {
  const { uploadImage } = useImages();
  const { addImage } = useAlbums();

  const uploadPhoto = async (file: File, name: string): Promise<number> => {
    const image = await uploadImage({
      file,
      name,
      container: ImageContainer.Album,
    });
    if (!image?.id) {
      throw new Error("The photo could not be uploaded.");
    }
    return image.id;
  };

  const addToAlbum = async (imageID: number): Promise<void> => {
    await addImage(BEER_ALBUM_ID, imageID);
  };

  return { uploadPhoto, addToAlbum };
};

interface HressPostProps {
  title: string;
  // Makes the title a link.
  href?: string;
  description?: ReactNode;
  // The right-hand column of the header (on phones, under the title).
  meta?: ReactNode;
  // A small image beside the title (on phones, above it).
  thumbnail?: ReactNode;
  // The post's footer, e.g. a <ul className="stats"> with a rating.
  stats?: ReactNode;
  children?: ReactNode;
}

// A post card in the hress.org layout, the same one every hress.org page uses.
export const HressPost = ({
  title,
  href,
  description,
  meta,
  thumbnail,
  stats,
  children,
}: HressPostProps) => (
  <Post
    title={title}
    href={href}
    description={description}
    meta={meta}
    thumbnail={thumbnail}
    // An empty actions list fills the footer and pushes the stats to the
    // right, as on the Hardhead pages.
    actions={stats ? <ul className="actions" /> : undefined}
    stats={stats}
    body={children}
  />
);

interface HressPageProps {
  title: string;
  description?: string;
  thumbnail?: ReactNode;
  stats?: ReactNode;
  children?: ReactNode;
  // Rendered under the post card (e.g. more posts).
  below?: ReactNode;
}

// The main column of the hress.org layout.
export const HressMain = ({ children }: { children?: ReactNode }) => (
  <div id="main">{children}</div>
);

// Renders a page in the hress.org layout: the main column with a post card.
export const HressPage = ({
  title,
  description,
  thumbnail,
  stats,
  children,
  below,
}: HressPageProps) => (
  <HressMain>
    <HressPost
      title={title}
      description={description}
      thumbnail={thumbnail}
      stats={stats}
    >
      {children}
    </HressPost>
    {below}
  </HressMain>
);

interface HressSidebarProps {
  title: string;
  description?: string;
  children?: ReactNode;
}

// The sidebar's column of small white cards, as on the Hardhead page. On
// screens 1280px and narrower the theme lays them out two to a row.
export const HressMiniPosts = ({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) => (
  <section>
    <div className={className ? `mini-posts ${className}` : "mini-posts"}>
      {children}
    </div>
  </section>
);

interface HressMiniPostProps {
  title: string;
  // Makes the title a link within the app.
  href?: string;
  description?: ReactNode;
  className?: string;
  testId?: string;
  // A round photo in the top right corner, e.g. of the author.
  author?: { name: string; photoUrl: string };
  // A picture above the title, e.g. a <Link className="image"><img /></Link>.
  image?: ReactNode;
  // Shown under the title and description.
  children?: ReactNode;
}

// A small white card in the sidebar, the same one the Hardhead page uses.
export const HressMiniPost = ({
  title,
  href,
  description,
  className,
  testId,
  author,
  image,
  children,
}: HressMiniPostProps) => (
  <article
    className={className ? `mini-post ${className}` : "mini-post"}
    data-testid={testId}
  >
    <header>
      <h3>{href ? <Link to={href}>{title}</Link> : title}</h3>
      {description ? <span className="published">{description}</span> : null}
      {children}
      {author ? (
        <span className="author">
          <img src={author.photoUrl} alt={author.name} />
        </span>
      ) : null}
    </header>
    {/* The theme lays a mini-post out bottom up, so this shows above the title. */}
    {image}
  </article>
);

// The hress.org sidebar: the logo with a title, then the given sections.
// On screens 1280px and narrower the theme moves it below the main column.
export const HressSidebar = ({
  title,
  description = "",
  children,
}: HressSidebarProps) => (
  <section id="sidebar">
    <Intro logo="/logo.png" title={title} description={description} />
    {children}
  </section>
);
