export const parseId = (id: string | null | undefined): number | undefined =>
  id && /^\d+$/.test(id) ? Number(id) : undefined;

export const isNotFound = (error: unknown): boolean =>
  (error as { response?: { status?: number } } | null)?.response?.status ===
  404;
