/** The API answers 403 when the election has ended. */
export const isElectionClosed = (error: unknown): boolean =>
  (error as { response?: { status?: number } } | undefined)?.response
    ?.status === 403;
