import axios, { AxiosError, AxiosHeaders } from "axios";
import { watchLoginEnded } from "./loginEnded";

const fail = (status: number, data: unknown) => (config: never) =>
  Promise.reject(
    new AxiosError("failed", undefined, config, null, {
      status,
      data,
      statusText: "",
      headers: {},
      config,
    } as never)
  );

const request = (adapter: unknown, headers = {}) =>
  axios
    .get("/api/menus", {
      adapter: adapter as never,
      headers: new AxiosHeaders(headers),
    })
    .catch((e) => e.response?.status);

const withToken = { "X-Custom-Authorization": "token jwt" };

describe("watchLoginEnded", () => {
  const onEnded = jest.fn();
  let stop: () => void;
  beforeEach(() => {
    onEnded.mockClear();
    stop = watchLoginEnded(onEnded);
  });
  afterEach(() => stop());

  it("reports the token, and the page still gets the error", async () => {
    const adapter = fail(401, { error: "login_ended" });
    expect(await request(adapter, withToken)).toBe(401);
    expect(onEnded.mock.calls).toEqual([["jwt"]]);
  });

  it("leaves other errors alone", async () => {
    await request(fail(401, ""), withToken);
    await request(fail(401, { error: "other" }), withToken);
    await request(fail(500, { error: "login_ended" }), withToken);
    await request(fail(401, { error: "login_ended" }));
    await request(() => Promise.reject(new Error("offline")), withToken);
    expect(onEnded).not.toHaveBeenCalled();
  });

  it("stops watching", async () => {
    stop();
    await request(fail(401, { error: "login_ended" }), withToken);
    expect(onEnded).not.toHaveBeenCalled();
  });
});
