import { FormEvent, useRef, useState } from "react";
import { DuplicateBeerError, useUpdateBeer } from "../hooks/useBeerApi";
import { useBeerPhoto } from "../hooks/useBeerPhoto";
import { MAX_LENGTHS, NewBeerErrors, validateNewBeer } from "../newBeer";
import { Beer } from "../types";
import BeerCover from "./BeerCover";
import BeerFields, {
  BEER_FIELD_IDS,
  BeerFieldValues,
  FieldError,
} from "./BeerFields";
import BeerPhotoInput from "./BeerPhotoInput";

// The strength as an Icelander types it, with a decimal comma. The backend
// omits a 0% strength, which leaves the field empty to be filled in.
const formatAlcohol = (percentage?: number) =>
  percentage ? String(percentage).replace(".", ",") : "";

const toFields = (beer: Beer): BeerFieldValues => ({
  producer: beer.producer ?? "",
  country: beer.country ?? "",
  alcohol: formatAlcohol(beer.alcoholPercentage),
  vinbudinUrl: beer.vinbudinUrl ?? "",
  style: beer.style ?? "",
  description: beer.description ?? "",
});

// The element ID of each field, in the order they're shown.
const FIELD_IDS: [keyof NewBeerErrors, string][] = [
  ["name", "beer-name"],
  ...BEER_FIELD_IDS,
];

type Failure = "duplicate" | "failed" | null;

const FailureMessage = ({ failure }: { failure: Failure }) => {
  if (failure === "duplicate")
    return (
      <p role="alert">Annar bjór með þessu nafni og brugghúsi er þegar til.</p>
    );
  if (failure === "failed")
    return <p role="alert">Ekki tókst að vista bjórinn. Reyndu aftur.</p>;
  return null;
};

// "Vista" and "Hætta við", both disabled while saving.
const FormActions = ({
  saving,
  onCancel,
}: {
  saving: boolean;
  onCancel: () => void;
}) => (
  <ul className="actions">
    <li>
      <button type="submit" className="button primary" disabled={saving}>
        Vista
      </button>
    </li>
    <li>
      <button
        type="button"
        className="button"
        disabled={saving}
        onClick={onCancel}
      >
        Hætta við
      </button>
    </li>
  </ul>
);

interface EditBeerFormProps {
  beer: Beer;
  // Called with the saved beer once the season lists show it.
  onSaved: (beer: Beer) => void;
  onCancel: () => void;
}

// Changes a catalog beer's details and photo (admins only).
const EditBeerForm = ({ beer, onSaved, onCancel }: EditBeerFormProps) => {
  const formRef = useRef<HTMLFormElement>(null);
  const update = useUpdateBeer(beer.id);
  const { photo, changePhoto, savePhoto } = useBeerPhoto("EditBeerForm.submit");
  const [name, setName] = useState(beer.name);
  const [fields, setFields] = useState<BeerFieldValues>(() => toFields(beer));
  const [errors, setErrors] = useState<NewBeerErrors>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);

  const changeField = (field: keyof BeerFieldValues, value: string) =>
    setFields((current) => ({ ...current, [field]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFailure(null);

    const result = validateNewBeer({ name, ...fields });
    setErrors(result.errors);
    if (!result.input) {
      const first = FIELD_IDS.find(([key]) => result.errors[key]);
      if (first)
        formRef.current?.querySelector<HTMLElement>(`#${first[1]}`)?.focus();
      return;
    }

    setSaving(true);
    try {
      // Without a new photo imageID is left out, which keeps the current one.
      const imageID = await savePhoto(result.input.name);
      const saved = await update.mutateAsync({
        ...result.input,
        ...(imageID !== undefined ? { imageID } : {}),
      });
      onSaved(saved);
    } catch (error) {
      setFailure(error instanceof DuplicateBeerError ? "duplicate" : "failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      data-testid="edit-beer-form"
    >
      <h3>Breyta bjór</h3>
      {/* One grid for every field, so the gaps between them match. */}
      <div className="row gtr-uniform">
        <div className="col-12">
          <label htmlFor="beer-name">Nafn</label>
          <input
            id="beer-name"
            type="text"
            value={name}
            maxLength={MAX_LENGTHS.name}
            onChange={(e) => setName(e.target.value)}
          />
          <FieldError message={errors.name} />
        </div>
        <div className="col-12">
          {!photo && Boolean(beer.imageID) && (
            <div data-testid="edit-beer-current-photo">
              <BeerCover beer={beer} size="large" />
              <p>Veldu nýja mynd til að skipta um.</p>
            </div>
          )}
          <BeerPhotoInput file={photo} onChange={changePhoto} />
        </div>
        <BeerFields values={fields} errors={errors} onChange={changeField} />
        <div className="col-12">
          <FailureMessage failure={failure} />
          <FormActions saving={saving} onCancel={onCancel} />
        </div>
      </div>
    </form>
  );
};

export default EditBeerForm;
