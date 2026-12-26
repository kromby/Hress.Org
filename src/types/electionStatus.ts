/** False values are left out of the API's JSON, so a closed election has no isOpen. */
export interface ElectionStatus {
  start?: string;
  end?: string;
  isOpen?: boolean;
}
