// Written out because not every browser has Icelandic month names.
const MONTHS = [
  "janúar",
  "febrúar",
  "mars",
  "apríl",
  "maí",
  "júní",
  "júlí",
  "ágúst",
  "september",
  "október",
  "nóvember",
  "desember",
];

// new Date("1978-12-28") is midnight UTC, which is the day before in some time zones.
const split = (date: string) => date.split("-").map(Number);

/** "1978-12-28" becomes "28. desember 1978". */
export const formatBirthday = (date: string): string => {
  const [year, month, day] = split(date);
  return `${day}. ${MONTHS[month - 1]} ${year}`;
};

export const ageOn = (date: string, today: Date): number => {
  const [year, month, day] = split(date);
  const hadBirthday =
    today.getMonth() + 1 > month ||
    (today.getMonth() + 1 === month && today.getDate() >= day);
  return today.getFullYear() - year - (hadBirthday ? 0 : 1);
};
