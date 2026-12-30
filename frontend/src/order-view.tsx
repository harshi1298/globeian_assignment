import { useQuery } from "@tanstack/react-query";
import { api, message } from "./api";
export type Order = {
  reference: string;
  customerName: string;
  service: string;
  stage: string;
  dueDate: string;
  receivedOn: string;
  stageSince: string;
  neededBy: string | null;
  risk: string;
  version: number;
  heldFrom: string | null;
  holdReason: string | null;
  dataQualityFlags: string[];
};
export const label = (s: string) =>
  s
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (x) => x.toUpperCase())
    .replace("Docs checked", "Documents checked")
    .replace("Police cert", "Police certificate");
export const date = (s: string | null) =>
  s
    ? new Date(s).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
export function Badge({ risk }: { risk: string }) {
  return <span className={"pill " + risk}>{label(risk)}</span>;
}
export function useRead<T>(url: string) {
  return useQuery({
    queryKey: [url],
    queryFn: async ({ signal }) => (await api.get<T>(url, { signal })).data,
  });
}
export function Wait({ error }: { error: unknown }) {
  return error ? <p role="alert">{message(error)}</p> : <p>Loading…</p>;
}
