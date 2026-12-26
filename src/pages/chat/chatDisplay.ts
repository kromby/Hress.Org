// Icelandic uses the singular for 1, 21 and 31, but not for 11.
const describe = (count: number, one: string, many: string) =>
  `${count} ${count % 10 === 1 && count % 100 !== 11 ? one : many}`;

export const describeAnswers = (count = 0) => describe(count, "svar", "svör");

export const describeChats = (count = 0) => describe(count, "spjall", "spjöll");

const MONTHS =
  "jan. feb. mars apríl maí júní júlí ágúst sep. okt. nóv. des.".split(" ");

// Written out here because Chrome doesn't know Icelandic. Iceland is on UTC all year.
export const formatDate = (iso: string) => {
  const date = new Date(iso);
  return `${date.getUTCDate()}. ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
};

// The page number in the address, or the first page if it isn't a valid one.
export const readPage = (value: string | null) =>
  value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
