import { useConnectionOptions } from "../../../hooks/useEventConnections";
import {
  ConnectionOption,
  ConnectionType,
  EventConnection,
} from "../../../types/event";

const GROUPS: { type: ConnectionType; label: string }[] = [
  { type: "hardhead", label: "Harðhausakvöld" },
  { type: "dinnerparty", label: "Matar- og rauðvínskvöld" },
];

const toKey = ({ type, id }: EventConnection) => `${type}-${id}`;

/** Chooses the Hardhead night or dinner party that an event is connected to. */
const ConnectionField = ({
  eventId,
  value,
  onChange,
}: {
  eventId?: number;
  value: EventConnection | null;
  onChange: (chosen: ConnectionOption | null) => void;
}) => {
  const { data: options = [], isError } = useConnectionOptions(eventId);

  // The current one is always there, also while the list is loading or if it's too old to be in it.
  const isListed =
    !value || options.some((option) => toKey(option) === toKey(value));

  return (
    <div className="col-12">
      <label htmlFor="event-connection">Tengist (valfrjálst)</label>
      <select
        id="event-connection"
        value={value ? toKey(value) : ""}
        onChange={(e) =>
          onChange(
            options.find((option) => toKey(option) === e.target.value) ?? null
          )
        }
      >
        <option value="">Engu</option>
        {isListed ? null : <option value={toKey(value)}>{value.name}</option>}
        {GROUPS.map(({ type, label }) => {
          const group = options.filter((option) => option.type === type);
          return group.length > 0 ? (
            <optgroup key={type} label={label}>
              {group.map((option) => (
                <option key={option.id} value={toKey(option)}>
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
