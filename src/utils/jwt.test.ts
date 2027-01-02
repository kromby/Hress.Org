import { decodeJwtPayload } from "./jwt";

const toBase64Url = (value: string) => {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const makeToken = (payload: object) =>
  `${toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${toBase64Url(
    JSON.stringify(payload)
  )}.sig`;

describe("decodeJwtPayload", () => {
  it("decodes sub and exp from a JWT", () => {
    const token = makeToken({ sub: "42", exp: 1900000000 });
    expect(decodeJwtPayload(token)).toEqual({ sub: "42", exp: 1900000000 });
  });

  it("handles UTF-8 characters and base64url symbols", () => {
    const token = makeToken({ sub: "Þórður?", note: "Ævintýri>~" });
    expect(decodeJwtPayload(token)).toEqual({
      sub: "Þórður?",
      note: "Ævintýri>~",
    });
  });

  it("returns null for malformed tokens", () => {
    expect(decodeJwtPayload("")).toBeNull();
    expect(decodeJwtPayload("not-a-jwt")).toBeNull();
    expect(decodeJwtPayload("a.!!!.c")).toBeNull();
  });
});
