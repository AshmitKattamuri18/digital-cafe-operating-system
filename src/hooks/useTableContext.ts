import { useSearchParams } from "react-router-dom";

export interface TableContext {
  /** Raw table token from `?table=`, e.g. "5". Null when absent/invalid. */
  tableNumber: string | null;
  /** Polished display form, e.g. "05". Null when no table context. */
  tableDisplay: string | null;
}

/* Phase 2 simulation of the table-QR handoff: the table is carried in the
   URL as ?table=<n> (e.g. /customer/menu?table=5). Later phases resolve a
   real dining session here. Never trusted for anything security-sensitive. */
export function useTableContext(): TableContext {
  const [params] = useSearchParams();
  const raw = (params.get("table") ?? "").trim();
  const digits = raw.replace(/\D/g, "").slice(0, 3);
  if (!digits) return { tableNumber: null, tableDisplay: null };
  return { tableNumber: String(Number(digits)), tableDisplay: digits.padStart(2, "0") };
}
