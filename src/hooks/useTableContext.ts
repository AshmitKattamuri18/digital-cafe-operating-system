import { useSearchParams } from "react-router-dom";

export interface TableContext {
  /** Opaque QR token from ?qr=. Never interpreted as a table number. */
  qrToken: string | null;
  /** Actual table number returned by the backend. */
  tableNumber: string | null;
  /** Polished display form, e.g. "05". */
  tableDisplay: string | null;
}

export function useTableContext(): TableContext {
  const [params] = useSearchParams();

  const qrToken = (params.get("qr") ?? "").trim();

  if (!qrToken) {
    return {
      qrToken: null,
      tableNumber: null,
      tableDisplay: null,
    };
  }

  return {
    qrToken,
    tableNumber: null,
    tableDisplay: null,
  };
}
