import axios, { AxiosError } from "axios";

/**
 * Calls back with the token when our API says that its login has been ended: logged out everywhere, or a new password.
 * Other 401s are left to each page. Returns a function that stops watching.
 */
export const watchLoginEnded = (onEnded: (token: string) => void) => {
  const id = axios.interceptors.response.use(
    undefined,
    (error: AxiosError<{ error?: string }>) => {
      const header = error.config?.headers?.["X-Custom-Authorization"];
      if (
        error.response?.status === 401 &&
        error.response.data?.error === "login_ended" &&
        header
      ) {
        onEnded(String(header).replace(/^token /, ""));
      }
      return Promise.reject(error);
    }
  );
  return () => axios.interceptors.response.eject(id);
};
