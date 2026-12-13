import { MAX_LENGTHS, NewBeerErrors, NewBeerValues } from "../newBeer";

// The beer's details apart from its name and photo, as typed.
export type BeerFieldValues = Omit<NewBeerValues, "name">;

export const emptyBeerFields: BeerFieldValues = {
  producer: "",
  country: "",
  alcohol: "",
  vinbudinUrl: "",
  style: "",
  description: "",
};

// The element ID of each field, in the order they're shown.
export const BEER_FIELD_IDS: [keyof NewBeerErrors, string][] = [
  ["producer", "beer-producer"],
  ["country", "beer-country"],
  ["alcohol", "beer-alcohol"],
  ["vinbudinUrl", "beer-vinbudin"],
  ["style", "beer-style"],
  ["description", "beer-description"],
];

export const FieldError = ({ message }: { message?: string }) =>
  message ? <small role="alert">{message}</small> : null;

interface BeerFieldsProps {
  values: BeerFieldValues;
  errors: NewBeerErrors;
  onChange: (field: keyof BeerFieldValues, value: string) => void;
}

// Brewery, country, strength, Vínbúðin link, style and description. Rendered
// as columns of the form's grid (a "row gtr-uniform"), so the gaps match the
// form's other fields.
const BeerFields = ({ values, errors, onChange }: BeerFieldsProps) => (
  <>
    <div className="col-12">
      <label htmlFor="beer-producer">Brugghús</label>
      <input
        id="beer-producer"
        type="text"
        value={values.producer}
        maxLength={MAX_LENGTHS.producer}
        onChange={(e) => onChange("producer", e.target.value)}
      />
      <FieldError message={errors.producer} />
    </div>
    <div className="col-6 col-12-small">
      <label htmlFor="beer-country">Land</label>
      <input
        id="beer-country"
        type="text"
        value={values.country}
        maxLength={MAX_LENGTHS.country}
        onChange={(e) => onChange("country", e.target.value)}
      />
      <FieldError message={errors.country} />
    </div>
    <div className="col-6 col-12-small">
      <label htmlFor="beer-alcohol">Styrkleiki %</label>
      <input
        id="beer-alcohol"
        type="text"
        inputMode="decimal"
        value={values.alcohol}
        onChange={(e) => onChange("alcohol", e.target.value)}
      />
      <FieldError message={errors.alcohol} />
    </div>
    <div className="col-12">
      <label htmlFor="beer-vinbudin">Vínbúðin (valfrjálst)</label>
      <input
        id="beer-vinbudin"
        // Text, not url: the theme only styles text inputs. inputMode still
        // brings up the URL keyboard on phones.
        type="text"
        inputMode="url"
        value={values.vinbudinUrl}
        maxLength={MAX_LENGTHS.vinbudinUrl}
        onChange={(e) => onChange("vinbudinUrl", e.target.value)}
      />
      <FieldError message={errors.vinbudinUrl} />
    </div>
    <div className="col-12">
      <label htmlFor="beer-style">Tegund (valfrjálst)</label>
      <input
        id="beer-style"
        type="text"
        value={values.style}
        maxLength={MAX_LENGTHS.style}
        onChange={(e) => onChange("style", e.target.value)}
      />
      <FieldError message={errors.style} />
    </div>
    <div className="col-12">
      <label htmlFor="beer-description">Lýsing (valfrjálst)</label>
      <textarea
        id="beer-description"
        rows={4}
        value={values.description}
        maxLength={MAX_LENGTHS.description}
        onChange={(e) => onChange("description", e.target.value)}
      />
      <FieldError message={errors.description} />
    </div>
  </>
);

export default BeerFields;
