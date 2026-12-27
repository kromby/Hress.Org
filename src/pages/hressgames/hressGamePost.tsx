import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Post } from "../../components";
import PhotoGrid from "../../components/photoGrid/photoGrid";
import { useAlbumImages } from "../../hooks/useAlbumImages";
import { useHressGame } from "../../hooks/useHressGames";
import { HressGame, HressGameAlbum } from "../../types/hressGame";
import HtmlText from "./htmlText";
import { isNotFound } from "./utils";
import "./hressgames.css";

// The most that fit in the first row.
const PREVIEW_COUNT = 6;

// The banners were made for the old site, and are still kept there.
const Banner = ({ year }: { year: number }) => {
  const [isMissing, setIsMissing] = useState(false);

  return isMissing ? null : (
    <img
      className="hressgame-banner"
      src={`https://hress.azurewebsites.net/Images/H${year}.jpg`}
      alt=""
      onError={() => setIsMissing(true)}
    />
  );
};

const Facts = ({ game }: { game: HressGame }) => {
  const facts = [
    { title: "Staðsetning", value: game.location },
    { title: "Fjöldi gesta", value: game.guestCount },
    { title: "Veðrið", value: game.weather },
  ].filter(({ value }) => value);

  return facts.length > 0 ? (
    <p>
      {facts.map(({ title, value }) => (
        <span key={title} className="hressgame-fact">
          <b>{title}:</b> <span>{value}</span>
        </span>
      ))}
    </p>
  ) : null;
};

const Album = ({ album: { id, name } }: { album: HressGameAlbum }) => {
  const { data: images } = useAlbumImages(id);
  const to = `/album/${id}`;

  return (
    <>
      <h4>
        <Link to={to}>{name}</Link>
      </h4>
      {images?.length ? (
        <PhotoGrid
          singleRow
          items={images.slice(0, PREVIEW_COUNT).map((image, index) => ({
            id: image.id,
            alt: `Mynd ${index + 1} úr ${name}`,
            photoHref: `/api/images/${image.id}/content`,
            to,
          }))}
        />
      ) : null}
    </>
  );
};

/** One year, without the parts that are empty. */
const HressGamePost = ({ id }: { id: number | undefined }) => {
  const { data: game, isLoading, error } = useHressGame(id);
  const title = game ? `Hressleikinn ${game.number}` : "Hressleikinn";

  useEffect(() => {
    document.title = `${title} | Hress.Org`;
  }, [title]);

  if (!game) {
    const failure =
      id === undefined || isNotFound(error)
        ? "Þessi Hressleikur fannst ekki."
        : "Ekki tókst að sækja síðuna.";
    return (
      <Post
        title={title}
        body={<p>{isLoading ? "Sæki gögn..." : failure}</p>}
      />
    );
  }

  return (
    <Post
      title={title}
      body={
        <>
          <Banner key={game.number} year={game.number} />
          <Facts game={game} />
          {game.description ? (
            <>
              <h3>Sagan</h3>
              <HtmlText html={game.description} />
            </>
          ) : null}
          {game.albums?.length ? (
            <>
              <h3>Myndir</h3>
              {game.albums.map((album) => (
                <Album key={album.id} album={album} />
              ))}
            </>
          ) : null}
        </>
      }
    />
  );
};

export default HressGamePost;
