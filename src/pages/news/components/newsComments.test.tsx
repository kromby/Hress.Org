import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthContext } from "../../../context/auth";
import { NewsComment } from "../../../types/newsComment";
import NewsComments, { MAX_COMMENT_LENGTH } from "./newsComments";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;
const commentsUrl = "http://localhost:7072/api/news/42/comments";

const comments: NewsComment[] = [
  {
    id: 1,
    newsId: 42,
    content: "Fyrsta athugasemd.\nÖnnur lína.",
    inserted: "2026-11-22T10:15:00Z",
    insertedBy: 7,
    author: {
      id: 7,
      username: "kromby",
      profilePhoto: { id: 55, href: "/api/images/55/content" },
    },
  },
  {
    id: 2,
    newsId: 42,
    content: "<img src=x onerror=alert(1)>",
    inserted: "2026-11-22T11:30:00Z",
    insertedBy: 8,
    author: {
      id: 8,
      username: "gummi",
    },
  },
];

const LoginProbe = () => {
  const location = useLocation();
  const state = location.state as { from?: string } | null;
  return <div data-testid="login-from">{state?.from ?? ""}</div>;
};

describe("NewsComments", () => {
  let queryClient: QueryClient;
  const setAuthTokens = jest.fn();

  const renderComments = ({
    token = "fake-token",
    commentCount = 2,
  }: {
    token?: string | null;
    commentCount?: number;
  } = {}) =>
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider
          value={{
            authTokens: token ? { token } : undefined,
            setAuthTokens,
          }}
        >
          <MemoryRouter initialEntries={["/news/42"]}>
            <Routes>
              <Route
                path="/news/:id"
                element={
                  <NewsComments newsId={42} commentCount={commentCount} />
                }
              />
              <Route path="/login" element={<LoginProbe />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    );

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.removeItem("userID");
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    mockedAxios.get.mockResolvedValue({ data: comments });
  });

  afterEach(() => {
    localStorage.removeItem("userID");
  });

  it("renders comments oldest first with author photo, placeholder, name, date and plain text", async () => {
    const { container } = renderComments();

    const rows = await screen.findAllByTestId("news-comment");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("kromby")).toBeInTheDocument();
    expect(within(rows[1]).getByText("gummi")).toBeInTheDocument();
    expect(rows[0].querySelector("time")).toHaveAttribute(
      "dateTime",
      "2026-11-22T10:15:00Z"
    );
    expect(rows[0].querySelector("img.chat-avatar")).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/55/content?width=80"
    );
    expect(rows[1].querySelector("img")).toBeNull();
    expect(rows[1].querySelector(".chat-avatar-none")).toBeInTheDocument();
    expect(
      within(rows[1]).getByText("<img src=x onerror=alert(1)>")
    ).toBeInTheDocument();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });

  it("shows (breytt) next to the date when a comment has been updated", async () => {
    mockedAxios.get.mockResolvedValue({
      data: [{ ...comments[0], updated: "2026-11-22T12:00:00Z" }],
    });

    renderComments();

    const [row] = await screen.findAllByTestId("news-comment");
    const meta = row.querySelector(".chat-meta small");
    expect(meta).toHaveTextContent("(breytt)");
  });

  it("shows empty text when there are no comments", async () => {
    mockedAxios.get.mockResolvedValue({ data: [] });

    renderComments();

    expect(await screen.findByTestId("news-comments-empty")).toHaveTextContent(
      "Engar athugasemdir enn."
    );
  });

  it("adds a comment, clears the composer, and enforces empty and max length limits", async () => {
    const created: NewsComment = {
      id: 3,
      newsId: 42,
      content: "Ný athugasemd",
      inserted: "2026-11-22T13:00:00Z",
      insertedBy: 7,
      author: { id: 7, username: "kromby" },
    };
    mockedAxios.post.mockResolvedValue({ data: created });
    mockedAxios.get
      .mockResolvedValueOnce({ data: comments })
      .mockResolvedValueOnce({ data: [...comments, created] });

    renderComments();
    await screen.findAllByTestId("news-comment");

    const input = screen.getByLabelText("Skrifa athugasemd");
    const submit = screen.getByRole("button", { name: "Senda" });

    expect(input).toHaveAttribute("maxLength", String(MAX_COMMENT_LENGTH));
    expect(submit).toBeDisabled();

    fireEvent.change(input, { target: { value: "   " } });
    expect(submit).toBeDisabled();

    fireEvent.change(input, { target: { value: "Ný athugasemd" } });
    expect(submit).toBeEnabled();

    fireEvent.click(submit);

    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(commentsUrl, {
        content: "Ný athugasemd",
      })
    );
    await waitFor(() => expect(input).toHaveValue(""));
    expect(await screen.findByText("Ný athugasemd")).toBeInTheDocument();
  });

  it("keeps composer text if sending fails and signs out on 401", async () => {
    mockedAxios.post
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockRejectedValueOnce({ response: { status: 401 } });

    renderComments();
    await screen.findAllByTestId("news-comment");

    const input = screen.getByLabelText("Skrifa athugasemd");
    const submit = screen.getByRole("button", { name: "Senda" });

    fireEvent.change(input, { target: { value: "Ósendur texti" } });
    fireEvent.click(submit);

    expect(
      await screen.findByTestId("news-comment-post-error")
    ).toBeInTheDocument();
    expect(input).toHaveValue("Ósendur texti");
    expect(setAuthTokens).not.toHaveBeenCalled();

    fireEvent.click(submit);
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("shows Breyta and Eyða only on the current user's own comments", async () => {
    localStorage.setItem("userID", "7");

    renderComments();

    const rows = await screen.findAllByTestId("news-comment");
    expect(
      within(rows[0]).getByRole("button", { name: "Breyta" })
    ).toBeInTheDocument();
    expect(
      within(rows[0]).getByRole("button", { name: "Eyða" })
    ).toBeInTheDocument();
    expect(
      within(rows[1]).queryByRole("button", { name: "Breyta" })
    ).toBeNull();
    expect(within(rows[1]).queryByRole("button", { name: "Eyða" })).toBeNull();
  });

  it("edits own comment inline, saves via PUT, and supports Hætta við", async () => {
    localStorage.setItem("userID", "7");
    const updated: NewsComment = {
      ...comments[0],
      content: "Breytt athugasemd",
      updated: "2026-11-22T14:00:00Z",
    };
    mockedAxios.put.mockResolvedValue({ data: updated });
    mockedAxios.get
      .mockResolvedValueOnce({ data: comments })
      .mockResolvedValueOnce({ data: [updated, comments[1]] });

    renderComments();

    const rows = await screen.findAllByTestId("news-comment");
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Breyta" }));

    const form = within(rows[0]).getByTestId("news-comment-edit-form");
    const textarea = within(form).getByRole("textbox", {
      name: "Breyta athugasemd",
    });
    expect(textarea).toHaveValue(comments[0].content);
    expect(textarea).toHaveAttribute("maxLength", String(MAX_COMMENT_LENGTH));

    // Blank text disables Vista; cancel restores original without calling PUT.
    fireEvent.change(textarea, { target: { value: "   " } });
    expect(within(form).getByRole("button", { name: "Vista" })).toBeDisabled();
    fireEvent.click(within(form).getByRole("button", { name: "Hætta við" }));
    expect(
      within(rows[0]).queryByTestId("news-comment-edit-form")
    ).toBeNull();
    expect(mockedAxios.put).not.toHaveBeenCalled();

    // Edit again and save.
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Breyta" }));
    const editForm = within(rows[0]).getByTestId("news-comment-edit-form");
    const editBox = within(editForm).getByRole("textbox", {
      name: "Breyta athugasemd",
    });
    fireEvent.change(editBox, { target: { value: "Breytt athugasemd" } });
    fireEvent.click(within(editForm).getByRole("button", { name: "Vista" }));

    await waitFor(() =>
      expect(mockedAxios.put).toHaveBeenCalledWith(`${commentsUrl}/1`, {
        content: "Breytt athugasemd",
      })
    );
    expect(
      await within(rows[0]).findByText("Breytt athugasemd")
    ).toBeInTheDocument();
    expect(within(rows[0]).getByText("(breytt)")).toBeInTheDocument();
  });

  it("keeps edit text on error and signs out on 401", async () => {
    localStorage.setItem("userID", "7");
    mockedAxios.put
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockRejectedValueOnce({ response: { status: 401 } });

    renderComments();

    const rows = await screen.findAllByTestId("news-comment");
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Breyta" }));
    const form = within(rows[0]).getByTestId("news-comment-edit-form");
    const textarea = within(form).getByRole("textbox", {
      name: "Breyta athugasemd",
    });
    fireEvent.change(textarea, { target: { value: "Uppfærður texti" } });

    fireEvent.click(within(form).getByRole("button", { name: "Vista" }));
    expect(
      await within(form).findByTestId("news-comment-edit-error")
    ).toBeInTheDocument();
    expect(textarea).toHaveValue("Uppfærður texti");
    expect(setAuthTokens).not.toHaveBeenCalled();

    fireEvent.click(within(form).getByRole("button", { name: "Vista" }));
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("confirms before deleting own comment and removes it on confirm", async () => {
    localStorage.setItem("userID", "7");
    mockedAxios.delete.mockResolvedValue({ status: 204 });
    mockedAxios.get
      .mockResolvedValueOnce({ data: comments })
      .mockResolvedValueOnce({ data: [comments[1]] });

    renderComments();

    const rows = await screen.findAllByTestId("news-comment");
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Eyða" }));

    const confirm = within(rows[0]).getByTestId("news-comment-delete-confirm");
    fireEvent.click(within(confirm).getByRole("button", { name: "Hætta við" }));
    expect(mockedAxios.delete).not.toHaveBeenCalled();

    fireEvent.click(within(rows[0]).getByRole("button", { name: "Eyða" }));
    const confirmAgain = within(rows[0]).getByTestId(
      "news-comment-delete-confirm"
    );
    fireEvent.click(within(confirmAgain).getByRole("button", { name: "Eyða" }));

    await waitFor(() =>
      expect(mockedAxios.delete).toHaveBeenCalledWith(`${commentsUrl}/1`)
    );
    await waitFor(() =>
      expect(screen.getAllByTestId("news-comment")).toHaveLength(1)
    );
    expect(screen.queryByText(/Fyrsta athugasemd/)).not.toBeInTheDocument();
  });

  it("shows only comment count and a login link when logged out without fetching comments", () => {
    renderComments({ token: null, commentCount: 3 });

    expect(mockedAxios.get).not.toHaveBeenCalled();
    expect(screen.getByText("3 athugasemdir")).toBeInTheDocument();
    expect(screen.queryByTestId("news-comment-composer")).toBeNull();

    const loginLink = screen.getByRole("link", {
      name: "Skráðu þig inn til að lesa athugasemdir",
    });
    expect(loginLink).toHaveAttribute("href", "/login");

    fireEvent.click(loginLink);
    expect(screen.getByTestId("login-from")).toHaveTextContent("/news/42");
  });

  it("signs out on 401 when fetching comments", async () => {
    mockedAxios.get.mockRejectedValue({ response: { status: 401 } });

    renderComments();

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });
});
