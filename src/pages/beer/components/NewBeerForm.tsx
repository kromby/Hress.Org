import { FormEvent, useRef, useState } from "react";
import {
  DuplicateBeerError,
  isSeasonClosed,
  useCreateBeer,
} from "../hooks/useBeerApi";
import { useBeerPhoto } from "../hooks/useBeerPhoto";
import { NewBeerErrors, validateNewBeer } from "../newBeer";
import { Beer } from "../types";
import BeerFields, {
  BEER_FIELD_IDS,
  BeerFieldValues,
  emptyBeerFields,
} from "./BeerFields";
import BeerPhotoInput from "./BeerPhotoInput";

interface NewBeerFormProps {
  seasonID: string;
  // The page's "Nafn" field is the new beer's name.
  name: string;
  // Reports a validation error for the name, shown under that field.
  onNameError: (error: string | null) => void;
  onSaved: (beer: Beer) => void;
  onDuplicate: (beer: Beer) => void;
  // Called when a submit starts, so the page can drop stale feedback.
  onSubmitStart: () => void;
  // Focuses the page's "Nafn" field.
  focusName: () => void;
}

// Registers a beer that isn't in the catalog yet, with a photo of the can.
const NewBeerForm = ({
  seasonID,
  name,
  onNameError,
  onSaved,
  onDuplicate,
  onSubmitStart,
  focusName,
}: NewBeerFormProps) => {
  const formRef = useRef<HTMLFormElement>(null);
  const create = useCreateBeer(seasonID);
  const { photo, changePhoto, savePhoto } = useBeerPhoto("NewBeerForm.submit");
  const [fields, setFields] = useState<BeerFieldValues>(emptyBeerFields);
  const [errors, setErrors] = useState<NewBeerErrors>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<"closed" | "failed" | null>(null);

  const changeField = (field: keyof BeerFieldValues, value: string) =>
    setFields((current) => ({ ...current, [field]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFailure(null);
    onSubmitStart();

    const result = validateNewBeer({ name, ...fields });
    setErrors(result.errors);
    onNameError(result.errors.name ?? null);
    if (!result.input) {
      if (result.errors.name) focusName();
      else {
        const first = BEER_FIELD_IDS.find(([key]) => result.errors[key]);
        if (first)
          formRef.current?.querySelector<HTMLElement>(`#${first[1]}`)?.focus();
      }
      return;
    }

    setSaving(true);
    try {
      const imageID = await savePhoto(result.input.name);
      const beer = await create.mutateAsync({ ...result.input, imageID });
      onSaved(beer);
    } catch (error) {
      if (error instanceof DuplicateBeerError) onDuplicate(error.existing);
      else setFailure(isSeasonClosed(error) ? "closed" : "failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      {/* One grid for every field, so the gaps between them match. */}
      <div className="row gtr-uniform">
        <div className="col-12">
          <BeerPhotoInput file={photo} onChange={changePhoto} />
        </div>
        <BeerFields values={fields} errors={errors} onChange={changeField} />
        <div className="col-12">
          {failure === "closed" && (
            <p role="alert">Tímabilið er búið og ekki hægt að skrá bjór.</p>
          )}
          {failure === "failed" && (
            <p role="alert">Ekki tókst að skrá bjórinn. Reyndu aftur.</p>
          )}
          <button type="submit" className="button primary" disabled={saving}>
            Skrá bjór
          </button>
        </div>
      </div>
    </form>
  );
};

export default NewBeerForm;
