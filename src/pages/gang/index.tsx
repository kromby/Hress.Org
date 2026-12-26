import { useEffect } from "react";
import config from "react-global-configuration";
import { Post } from "../../components";
import PhotoGrid from "../../components/photoGrid/photoGrid";
import { useBirthdays } from "../../hooks/useBirthdays";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { useUsers } from "../../hooks/useUsers";
import { formatBirthday } from "./utils/birthday";
import { compareIcelandic } from "./utils/icelandicOrder";

const GROUP_TITLES: Record<string, string> = {
  US_L_HRESS: "Hressir",
  US_L_FRND: "Vinir",
  US_L_HEAD: "Harðhausar",
};

const countText = (count: number) =>
  `${count} ${count % 10 === 1 && count % 100 !== 11 ? "maður" : "manns"}`;

const Birthdays = ({ roles }: { roles: string[] }) => {
  const { data: birthdays, isLoading, error } = useBirthdays(roles);
  useSignOutOnUnauthorized(error);

  if (!isLoading && !error && !birthdays?.length) {
    return null;
  }

  return (
    <Post
      title="Næstu afmæli"
      body={
        birthdays ? (
          <PhotoGrid
            singleRow
            items={birthdays.map(({ user, date }) => ({
              id: user.id,
              alt: user.username ?? "",
              photoHref: user.profilePhoto?.href,
              title: user.username,
              text: formatBirthday(date),
              to: `/gang/${user.id}`,
            }))}
          />
        ) : (
          <p>{isLoading ? "Sæki gögn..." : "Ekki tókst að sækja afmælin."}</p>
        )
      }
    />
  );
};

const Group = ({ role }: { role: string }) => {
  const { users, loading } = useUsers(role);

  // A copy, because the array is shared with other pages.
  const sorted =
    users &&
    [...users].sort((a, b) => compareIcelandic(a.username, b.username));

  return (
    <Post
      title={GROUP_TITLES[role] ?? role}
      meta={sorted ? <span>{countText(sorted.length)}</span> : null}
      body={
        sorted ? (
          <PhotoGrid
            items={sorted.map((user) => ({
              id: user.id,
              alt: user.username,
              photoHref: user.profilePhoto?.href,
              title: user.username,
              // The API gives the username when there is no name.
              text: user.name === user.username ? undefined : user.name,
              to: `/gang/${user.id}`,
            }))}
          />
        ) : (
          <p>{loading ? "Sæki gögn..." : "Ekki tókst að sækja hópinn."}</p>
        )
      }
    />
  );
};

const Gang = () => {
  const roles: string[] = config.get("gangGroups");

  useEffect(() => {
    document.title = "Gengið | Hress.Org";
  }, []);

  return (
    <div id="main">
      <Birthdays roles={roles} />
      {roles.map((role) => (
        <Group key={role} role={role} />
      ))}
    </div>
  );
};

export default Gang;
