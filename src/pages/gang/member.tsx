import { ReactNode, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Post } from "../../components";
import PhotoGrid, { photoUrl } from "../../components/photoGrid/photoGrid";
import { useMemberProfile } from "../../hooks/useMemberProfile";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { Contact, MemberProfile } from "../../types/member";
import { ageOn, formatBirthday } from "./utils/birthday";
import "./member.css";

const NOT_FOUND = "Þessi hresslingur fannst ekki.";

const Fact = ({ label, children }: { label: string; children?: ReactNode }) =>
  children ? (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  ) : null;

const ContactValue = ({ value }: { value: string }): ReactNode => {
  // Web addresses first, because they can contain an @.
  if (/^https?:\/\//i.test(value)) {
    return (
      <a href={value} target="_blank" rel="noopener noreferrer">
        {value}
      </a>
    );
  }
  if (/^[^\s@:]+@[^\s@:]+$/.test(value)) {
    return <a href={`mailto:${value}`}>{value}</a>;
  }
  return value;
};

const Details = ({ member, now }: { member: MemberProfile; now: Date }) => (
  <div className="member-details">
    <img
      src={photoUrl(member.user.profilePhoto?.href, 360)}
      alt={member.user.username}
    />
    <dl className="member-facts">
      <Fact label="Nafn">{member.fullName}</Fact>
      <Fact label="Afmæli">
        {member.birthday
          ? `${formatBirthday(member.birthday)} · ${ageOn(member.birthday, now)} ára`
          : null}
      </Fact>
      <Fact label="Borg/bær">{member.town}</Fact>
      <Fact label="Mottó">{member.motto}</Fact>
      <Fact label="Um mig">{member.aboutMe}</Fact>
      <Fact label="Áhugamál">{member.interests}</Fact>
    </dl>
  </div>
);

const Contacts = ({ contacts }: { contacts: Contact[] }) => (
  <Post
    title="Samskipti"
    body={
      <dl className="member-facts member-contacts">
        {contacts.map(({ type, value }) => (
          <Fact key={`${type} ${value}`} label={type}>
            <ContactValue value={value} />
          </Fact>
        ))}
      </dl>
    }
  />
);

const Member = ({ now = new Date() }: { now?: Date }) => {
  const { id: rawId = "" } = useParams();
  const id = /^\d+$/.test(rawId) ? Number(rawId) : NaN;
  const { data: member, isLoading, error } = useMemberProfile(id);
  useSignOutOnUnauthorized(error);
  const username = member?.user.username;

  useEffect(() => {
    document.title = `${username ?? "Gengið"} | Hress.Org`;
  }, [username]);

  if (!member) {
    const status = (error as { response?: { status?: number } } | null)
      ?.response?.status;
    const failure =
      error && status !== 404 ? "Ekki tókst að sækja síðuna." : NOT_FOUND;
    return (
      <div id="main">
        <Post
          title="Gengið"
          body={<p>{isLoading ? "Sæki gögn..." : failure}</p>}
        />
      </div>
    );
  }

  return (
    <div id="main">
      <Post
        title={username}
        body={<Details member={member} now={now} />}
        actions={
          member.isHardhead ? (
            <ul className="actions">
              <li>
                <Link to={`/hardhead/users/${id}`} className="button">
                  Harðhausasíðan
                </Link>
              </li>
            </ul>
          ) : null
        }
      />
      {member.contacts.length > 0 ? (
        <Contacts contacts={member.contacts} />
      ) : null}
      {member.photos.length > 0 ? (
        <Post
          title="Myndir"
          body={
            <PhotoGrid
              items={member.photos.map((photo) => ({
                id: photo.id ?? 0,
                alt: `Mynd af ${username}`,
                photoHref: photo.href,
              }))}
            />
          }
        />
      ) : null}
    </div>
  );
};

export default Member;
