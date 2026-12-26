import { HrefEntity } from "./hrefEntity";
import { UserBasicEntity } from "./userBasicEntity";

export interface Birthday {
  user: UserBasicEntity;
  /** Date of birth, such as "1978-12-28". */
  date: string;
}

export interface Contact {
  type: string;
  value: string;
}

export interface MemberProfile {
  user: UserBasicEntity;
  fullName?: string | null;
  birthday?: string | null;
  town?: string | null;
  motto?: string | null;
  aboutMe?: string | null;
  interests?: string | null;
  /** The API leaves this out when false. */
  isHardhead?: boolean;
  contacts: Contact[];
  photos: HrefEntity[];
}
