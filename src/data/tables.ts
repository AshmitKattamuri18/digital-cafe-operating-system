import type { Table } from "../types";

/* Twenty-table floor: indoor, patio and counter seats. Kitchen derives live
   operational load from ticket state; these rows are the static floor plan. */
export const tables: Table[] = [
  { id: "t-01", number: "T1", seats: 2, area: "indoor", status: "occupied", currentSessionId: "s-101" },
  { id: "t-02", number: "T2", seats: 2, area: "indoor", status: "available" },
  { id: "t-03", number: "T3", seats: 4, area: "indoor", status: "occupied", currentSessionId: "s-102" },
  { id: "t-04", number: "T4", seats: 4, area: "patio", status: "reserved" },
  { id: "t-05", number: "T5", seats: 4, area: "patio", status: "available" },
  { id: "t-06", number: "T6", seats: 6, area: "indoor", status: "occupied", currentSessionId: "s-103" },
  { id: "t-07", number: "T7", seats: 2, area: "counter", status: "available" },
  { id: "t-08", number: "T8", seats: 2, area: "counter", status: "needs_cleanup" },
  { id: "t-09", number: "T9", seats: 4, area: "indoor", status: "available" },
  { id: "t-10", number: "T10", seats: 4, area: "indoor", status: "available" },
  { id: "t-11", number: "T11", seats: 2, area: "patio", status: "occupied" },
  { id: "t-12", number: "T12", seats: 4, area: "patio", status: "available" },
  { id: "t-13", number: "T13", seats: 6, area: "indoor", status: "reserved" },
  { id: "t-14", number: "T14", seats: 2, area: "counter", status: "available" },
  { id: "t-15", number: "T15", seats: 4, area: "indoor", status: "available" },
  { id: "t-16", number: "T16", seats: 4, area: "patio", status: "occupied" },
  { id: "t-17", number: "T17", seats: 2, area: "counter", status: "available" },
  { id: "t-18", number: "T18", seats: 6, area: "indoor", status: "occupied" },
  { id: "t-19", number: "T19", seats: 2, area: "patio", status: "needs_cleanup" },
  { id: "t-20", number: "T20", seats: 4, area: "indoor", status: "available" },
];
