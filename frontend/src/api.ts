import axios from "axios";
import { QueryClient } from "@tanstack/react-query";
export const api = axios.create({ baseURL: "/api", timeout: 12000 });
export const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
export function message(e: unknown): string {
  return (
    (axios.isAxiosError(e) && e.response?.data?.message) ||
    "Unable to connect. Please try again."
  );
}
import { create } from "zustand";
export type User = {
  id: number;
  email: string;
  role: string;
  displayName: string;
  active: boolean;
};
type Session = { user: User | null; accessToken: string };
const empty = { user: null, accessToken: "" };
export const session = create<Session>(() => empty);
const reset = () => {
  session.setState(empty);
  client.clear();
};
export async function login(data: FormData) {
  const r = await api.post<Session>("/auth/login", Object.fromEntries(data));
  session.setState(r.data);
}
let pending: Promise<void> | undefined;
export function refresh() {
  return (pending ??= api
    .post<Session>("/auth/refresh", {})
    .then(async (r) => {
      session.setState(r.data);
      const me = await api.get<User>("/auth/me");
      session.setState({ user: me.data });
    })
    .catch((e) => {
      reset();
      throw e;
    })
    .finally(() => {
      pending = undefined;
    }));
}
export async function logout() {
  await pending?.catch(() => {});
  await api.post("/auth/logout", {});
  reset();
}
api.interceptors.request.use((c) => {
  const jwt = session.getState().accessToken;
  if (
    jwt &&
    !c.url?.startsWith("/tracking") &&
    (!c.url?.startsWith("/auth/") || c.url === "/auth/me")
  )
    c.headers.Authorization = "Bearer " + jwt;
  return c;
});
api.interceptors.response.use(
  (r) => r,
  async (e) => {
    const c = e.config;
    if (
      e.response?.status !== 401 ||
      !c ||
      c.retried ||
      c.url.startsWith("/auth/") ||
      !session.getState().user
    )
      throw e;
    c.retried = true;
    if (c.headers.Authorization === "Bearer " + session.getState().accessToken)
      await refresh();
    return api.request(c);
  },
);
