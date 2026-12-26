import { EntityBase } from '../entityBase';
import { HrefEntity } from '../hrefEntity';

export interface User extends EntityBase<number> {
    id: number;
    name: string;
    username: string;
    profilePhoto?: HrefEntity;
}
