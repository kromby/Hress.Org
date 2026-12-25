import { Post } from "../../../components";
import UserImage from "../../../components/users/userimage";
import { useEventRsvps, useSaveRsvp } from "../../../hooks/useEventRsvps";
import { useSignOutOnUnauthorized } from "../../../hooks/useSignOutOnUnauthorized";
import { EventItem, EventRsvp, RsvpAnswer } from "../../../types/event";
import { useHressAuth } from "../../beer/hress";
import { isEventOver } from "../utils/eventDisplay";
import { getEventErrorMessage } from "../utils/eventForm";
import "./eventRsvps.css";

const ANSWERS: { answer: RsvpAnswer; label: string }[] = [
  { answer: "yes", label: "Mæti" },
  { answer: "maybe", label: "Kannski" },
  { answer: "no", label: "Kemst ekki" },
];

const RsvpButtons = ({
  current,
  isSaving,
  onAnswer,
}: {
  current?: RsvpAnswer;
  isSaving: boolean;
  onAnswer: (answer: RsvpAnswer) => void;
}) => (
  <div className="event-rsvp-buttons" role="group" aria-label="Svarið þitt">
    {ANSWERS.map(({ answer, label }) => (
      <button
        key={answer}
        type="button"
        className="button"
        aria-pressed={answer === current}
        disabled={isSaving}
        onClick={() => onAnswer(answer)}
      >
        {label}
      </button>
    ))}
  </div>
);

const RsvpPhotos = ({
  title,
  rsvps,
}: {
  title: string;
  rsvps: EventRsvp[];
}) => {
  if (rsvps.length === 0) {
    return null;
  }
  return (
    <section>
      <h3>
        {title} ({rsvps.length})
      </h3>
      <ul className="event-rsvp-people">
        {rsvps.map(({ user }) => (
          <li key={user.id}>
            <UserImage
              id={user.id}
              username={user.username}
              profilePhoto={user.profilePhoto?.href}
              text={null}
            />
          </li>
        ))}
      </ul>
    </section>
  );
};

const RsvpList = ({
  rsvps,
  isOver,
}: {
  rsvps: EventRsvp[];
  isOver: boolean;
}) => {
  const withAnswer = (answer: RsvpAnswer) =>
    rsvps.filter((rsvp) => rsvp.answer === answer);
  const notComing = withAnswer("no");

  if (rsvps.length === 0) {
    return <p>{isOver ? "Enginn svaraði." : "Enginn hefur svarað ennþá."}</p>;
  }
  return (
    <>
      <RsvpPhotos title="Mæta" rsvps={withAnswer("yes")} />
      <RsvpPhotos title="Mæta kannski" rsvps={withAnswer("maybe")} />
      {notComing.length > 0 ? (
        <section>
          <h3>Komast ekki ({notComing.length})</h3>
          <p>{notComing.map(({ user }) => user.username).join(", ")}</p>
        </section>
      ) : null}
    </>
  );
};

/** Who is coming to an event, and the logged-in user's own answer. */
const EventRsvps = ({ event, now }: { event: EventItem; now?: Date }) => {
  const { userID } = useHressAuth();
  const { data: rsvps, isLoading, error } = useEventRsvps(event.id);
  const save = useSaveRsvp(event.id);
  useSignOutOnUnauthorized(error);
  useSignOutOnUnauthorized(save.error);

  const isOver = isEventOver(event, now);

  const renderBody = () => {
    if (isLoading) {
      return <p>Sæki svör...</p>;
    }
    if (!rsvps) {
      return <p role="alert">Ekki tókst að sækja svörin.</p>;
    }
    return (
      <>
        {isOver ? null : (
          <RsvpButtons
            current={rsvps.find(({ user }) => user.id === userID)?.answer}
            isSaving={save.isPending}
            onAnswer={(answer) => save.mutate(answer)}
          />
        )}
        {save.error ? (
          <p className="event-rsvp-error" role="alert">
            Ekki tókst að vista svarið: {getEventErrorMessage(save.error)}
          </p>
        ) : null}
        <RsvpList rsvps={rsvps} isOver={isOver} />
      </>
    );
  };

  return <Post title={isOver ? "Svör" : "Mætir þú?"} body={renderBody()} />;
};

export default EventRsvps;
