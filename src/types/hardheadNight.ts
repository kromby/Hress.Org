import { EntityBase } from './entityBase'
import { UserBasicEntity } from './userBasicEntity'
import { Movie } from './movie'
import { HrefEntity } from './hrefEntity'
import { RatingsResponse } from './ratings'

export interface HardheadAction {
    id: number
    name: string
    description?: string
    link: HrefEntity
}

export interface HardheadNight extends EntityBase<number> {
    date: string
    dateString: string
    number: number
    guestCount: number
    host: UserBasicEntity
    /** Everyone who attended besides the host. */
    guests?: UserBasicEntity[]
    /** Preloaded ratings for the authenticated user, when included by the API. */
    ratings?: RatingsResponse | null
    /** Preloaded actions for the authenticated user, when included by the API. */
    actions?: HardheadAction[]
    movie?: Movie
    year: HrefEntity
    nextHostId?: number
    /** Where the night is held. */
    location?: string | null
    /** Start time as "20:00", or null when not set. */
    startTimeString?: string | null
}