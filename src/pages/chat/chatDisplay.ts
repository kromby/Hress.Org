// Icelandic uses the singular for 1, 21 and 31, but not for 11.
const describe = (count: number, one: string, many: string) =>
  `${count} ${count % 10 === 1 && count % 100 !== 11 ? one : many}`;

export const describeAnswers = (count = 0) => describe(count, "svar", "svör");

export const describeChats = (count = 0) => describe(count, "spjall", "spjöll");

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("is-IS", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// The page number in the address, or the first page if it isn't a valid one.
export const readPage = (value: string | null) =>
  value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
