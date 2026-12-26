import { useState } from "react";
import { useConnectionOptions } from "../../../hooks/useEventConnections";
import { ConnectionType, EventConnection } from "../../../types/event";
import { ChosenConnection, connectionKey } from "../utils/eventConnection";

const GROUPS: { type: ConnectionType; label: string }[] = [
  { type: "hardhead", label: "Harðhausakvöld" },
  { type: "dinnerparty", label: "Matar- og rauðvínskvöld" },
];

/** Chooses the Hardhead night or dinner party that an event is connected to. */
const ConnectionField = ({
  eventId,
  value,
  onChange,
}: {
  eventId?: number;
  value: EventConnection | null;
  onChange: (chosen: ChosenConnection | null) => void;
}) => {
  const { data: options = [], isError } = useConnectionOptions(eventId);

  // The one the event had is always there, also while the list is loading or if it's too old to be in it.
  const [original] = useState(value);
  const unlisted =
    original &&
    !options.some((option) => connectionKey(option) === connectionKey(original))
      ? original
      : null;

  const findChosen = (key: string): ChosenConnection | null =>
    options.find((option) => connectionKey(option) === key) ??
    (unlisted && connectionKey(unlisted) === key ? unlisted : null);

  return (
    <div className="col-12">
      <label htmlFor="event-connection">Tengist (valfrjálst)</label>
      <select
        id="event-connection"
        value={value ? connectionKey(value) : ""}
        onChange={(e) => onChange(findChosen(e.target.value))}
      >
        <option value="">Engu</option>
        {unlisted ? (
          <option value={connectionKey(unlisted)}>{unlisted.name}</option>
        ) : null}
        {GROUPS.map(({ type, label }) => {
          const group = options.filter((option) => option.type === type);
          return group.length > 0 ? (
            <optgroup key={type} label={label}>
              {group.map((option) => (
                <option key={option.id} value={connectionKey(option)}>
                  {option.name} · {option.dateString}
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
      </select>
      {isError ? (
        <div className="error" role="alert">
          Ekki tókst að sækja kvöld til að tengja við.
        </div>
      ) : null}
    </div>
  );
};

export default ConnectionField;
