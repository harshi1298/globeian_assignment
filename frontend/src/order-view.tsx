import { useQuery } from "@tanstack/react-query";
import { api, message } from "./api";
import { Button } from "./button";
import { RefreshCw, TriangleAlert } from "lucide-react";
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
export function QualityFlags({ flags }: { flags: string[] }) {
  return flags.map((flag) => (
    <span
      key={flag}
      className="mt-1 flex w-fit items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-950"
    >
      <TriangleAlert size={15} className="shrink-0" />
      {flag}
    </span>
  ));
}

export function Badge({ risk }: { risk: string }) {
  return <span className={"pill " + risk}>{label(risk)}</span>;
}
export function useRead<T>(url: string) {
  return useQuery({
    queryKey: [url],
    queryFn: async ({ signal }) => (await api.get<T>(url, { signal })).data,
  });
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return (
    <div role="status" className="skeleton">
      <span className="sr-only">{text}</span>
      <div className="w-1/3" />
      <div />
      <div className="w-2/3" />
    </div>
  );
}

export function Wait({ error, retry }: { error: unknown; retry: () => void }) {
  if (!error) return <Loading />;
  return (
    <div className="flex flex-wrap gap-3 items-center p-4">
      <p role="alert">{message(error)}</p>
      <Button variant="outline" onClick={() => retry()}>
        <RefreshCw />
        Retry
      </Button>
    </div>
  );
}
