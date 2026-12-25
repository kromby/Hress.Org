import PhotoInput from "../../../components/photoInput";

interface BeerPhotoInputProps {
  file: File | null;
  onChange: (file: File | null) => void;
}

// Takes a photo of the can and previews it.
const BeerPhotoInput = ({ file, onChange }: BeerPhotoInputProps) => (
  <PhotoInput
    id="beer-photo"
    label="Taka mynd af dósinni"
    alt="Mynd af dósinni"
    camera
    file={file}
    onChange={onChange}
  />
);

export default BeerPhotoInput;
