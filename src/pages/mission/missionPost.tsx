import { Fragment } from "react";
import config from "react-global-configuration";
import { Link } from "react-router-dom";
import { Post } from "../../components";
import PhotoGrid from "../../components/photoGrid/photoGrid";
import { Mission, MissionComment, MissionDetails } from "../../types/mission";
import { UserBasicEntity } from "../../types/userBasicEntity";
import MissionRating from "./missionRating";
import "./mission.css";

export const missionTitle = ({ number, location }: Mission): string =>
  location ? `${number}. ${location}` : `${number}.`;

// Line breaks are the only markup in the old texts. Anything else is shown as it is.
const Text = ({ children }: { children: string }) => (
  <p className="mission-text">
    {children.replace(/<br\s*\/?>(\r?\n)?/gi, "\n")}
  </p>
);

const UserLink = ({ user }: { user: UserBasicEntity }) => (
  <Link to={`/gang/${user.id}`}>{user.username}</Link>
);

const Attendees = ({ users }: { users: UserBasicEntity[] }) => (
  <>
    <h3>Mættir</h3>
    <p>
      {users.map((user, index) => (
        <Fragment key={user.id}>
          {index > 0 ? ", " : null}
          <UserLink user={user} />
        </Fragment>
      ))}
    </p>
  </>
);

const Comments = ({ comments }: { comments: MissionComment[] }) => (
  <>
    <h3>Athugasemdir</h3>
    <ul className="mission-comments">
      {comments.map(({ id, user, text, dateString, rating }) => (
        <li key={id}>
          <div className="mission-comment-header">
            <UserLink user={user} />
            <span>{dateString}</span>
            <MissionRating rating={rating} />
          </div>
          <Text>{text}</Text>
        </li>
      ))}
    </ul>
  </>
);

interface MissionPostProps {
  details: MissionDetails;
  /** Shown under the title. */
  label?: string;
  /** Makes the title a link. */
  href?: string;
}

/** A visit in full, without the parts that are empty. */
const MissionPost = ({ details, label, href }: MissionPostProps) => {
  const { mission, attendees, photos, comments } = details;
  const title = missionTitle(mission);

  return (
    <Post
      title={title}
      href={href}
      description={label}
      meta={
        <>
          <time className="published" dateTime={mission.date}>
            {mission.dateString}
          </time>
          <MissionRating rating={mission.averageRating} />
        </>
      }
      body={
        <>
          {mission.description ? <Text>{mission.description}</Text> : null}
          {attendees.length > 0 ? <Attendees users={attendees} /> : null}
          {photos.length > 0 ? (
            <>
              <h3>Myndir</h3>
              <PhotoGrid
                items={photos.map((photo, index) => ({
                  id: photo.id ?? index,
                  alt: `Mynd ${index + 1} úr ${title}`,
                  photoHref: photo.href,
                  href: `${config.get("apiPath")}${photo.href}`,
                }))}
              />
            </>
          ) : null}
          {comments.length > 0 ? <Comments comments={comments} /> : null}
        </>
      }
    />
  );
};

export default MissionPost;
