// Written out because Chrome doesn't have it: localeCompare(…, "is") uses the browser's own language there.
const ALPHABET = "aábcdðeéfghiíjklmnoópqrstuúvwxyýzþæö";

// Letters come after digits and other characters. Foreign accents are ignored.
const rank = (letter: string): number => {
  const known = ALPHABET.includes(letter)
    ? letter
    : letter.normalize("NFD").charAt(0);
  const index = ALPHABET.indexOf(known);
  return index < 0 ? known.charCodeAt(0) - 0x10000 : index;
};

export const compareIcelandic = (a: string, b: string): number => {
  const left = Array.from(a.normalize("NFC").toLowerCase());
  const right = Array.from(b.normalize("NFC").toLowerCase());
  const shared = Math.min(left.length, right.length);

  for (let i = 0; i < shared; i++) {
    const difference = rank(left[i]) - rank(right[i]);
    if (difference !== 0) {
      return difference;
    }
  }
  return left.length - right.length;
};
