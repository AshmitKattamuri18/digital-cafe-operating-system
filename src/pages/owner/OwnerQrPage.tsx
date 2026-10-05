import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Download, Eye, Power, Printer, QrCode } from "lucide-react";
import { get, isApiError, post } from "../../lib/api";
import { Badge } from "../../components/ui/Badge";
import { Card, CardContent } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { EmptyState } from "../../components/ui/States";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { useToast } from "../../components/ui/Toast";

const QR_STATUS_KEY = "brewbean:qr-status/v1";

interface QrTable {
  tableId: string;
  tableNumber: number;
  status: string;
  qrToken: string;
  customerUrl: string;
}

interface QrListResponse {
  tables: QrTable[];
}

interface QrSingleResponse {
  table: QrTable;
}

function loadStatus(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(QR_STATUS_KEY);
    return raw
      ? (JSON.parse(raw) as Record<string, boolean>)
      : {};
  } catch {
    return {};
  }
}

function displayNumber(num: number): string {
  return String(num).padStart(2, "0");
}

export function OwnerQrPage() {
  const { notify } = useToast();

  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [status, setStatus] =
    useState<Record<string, boolean>>(loadStatus);
  const [previewId, setPreviewId] =
    useState<string | null>(null);
  const [tables, setTables] = useState<QrTable[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadQrs() {
      setLoading(true);
      setError(null);

      try {
        const res =
          await get<QrListResponse>("/api/qr");

        if (!cancelled) {
          setTables(res.tables ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          const message = isApiError(err)
            ? err.message
            : "Could not load QR codes.";

          setError(message);
          setTables([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadQrs();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        QR_STATUS_KEY,
        JSON.stringify(status)
      );
    } catch {
      // ignore
    }
  }, [status]);

  const isActive = (id: string) =>
    status[id] ?? true;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();

    if (!q) return tables;

    return tables.filter((table) =>
      String(table.tableNumber).includes(q)
    );
  }, [query, tables]);

  const preview =
    tables.find((table) => table.tableId === previewId) ??
    null;

  const activeCount = tables.filter((table) =>
    isActive(table.tableId)
  ).length;

  const toggle = (
    id: string,
    tableNumber: number
  ) => {
    setStatus((current) => ({
      ...current,
      [id]: !isActive(id),
    }));

    notify(
      "info",
      `QR for Table ${displayNumber(tableNumber)} ${
        isActive(id)
          ? "deactivated"
          : "activated"
      }`,
      "Mock flag only — backend QR validity is controlled by the QR token.",
    );
  };

  const download = (table: QrTable) => {
    const svg = document.querySelector(
      `#qr-svg-${table.tableId} svg`
    );

    if (!svg) {
      notify(
        "error",
        "QR not ready",
        "Open the preview first, then download."
      );
      return;
    }

    const blob = new Blob(
      [
        new XMLSerializer().serializeToString(
          svg
        ),
      ],
      {
        type: "image/svg+xml",
      }
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = `table-${displayNumber(
      table.tableNumber
    )}-qr.svg`;

    a.click();

    URL.revokeObjectURL(url);

    notify(
      "success",
      "QR downloaded",
      `Table ${displayNumber(
        table.tableNumber
      )} as SVG.`
    );
  };

  const regenerate = async (table: QrTable) => {
    try {
      const res =
        await post<QrSingleResponse>(
          `/api/qr/${table.tableId}/regenerate`,
          {}
        );

      setTables((current) =>
        current.map((item) =>
          item.tableId === table.tableId
            ? res.table
            : item
        )
      );

      notify(
        "success",
        "QR regenerated",
        `Table ${displayNumber(
          table.tableNumber
        )} now has a new QR token.`
      );
    } catch (err) {
      notify(
        "error",
        "QR regeneration failed",
        isApiError(err)
          ? err.message
          : "Could not regenerate the QR code."
      );
    }
  };

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader
          title="QR management"
          subtitle="Manage the customer QR codes for your tables."
        />

        <EmptyState
          icon={QrCode}
          title="Could not load QR codes"
          message={error}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="QR management"
        subtitle={`${String(
          tables.length
        )} tables · ${String(
          activeCount
        )} QR codes active. Codes open the table's customer menu.`}
      />

      {loading ? (
        <LoadingState message="Loading QR codes…" />
      ) : (
        <>
          <div
            role="search"
            className="relative max-w-sm"
          >
            <QrCode
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
            />

            <label
              htmlFor="qr-search"
              className="sr-only"
            >
              Search tables
            </label>

            <input
              id="qr-search"
              type="search"
              value={query}
              onChange={(e) =>
                setQuery(e.target.value)
              }
              placeholder="Search table number…"
              autoComplete="off"
              className="h-11 w-full rounded-2xl border border-border bg-card pr-4 pl-10 text-[0.9375rem] placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
            />
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={QrCode}
              title="No tables match"
              message="Try a different table number."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
              {visible.map((table) => {
                const active = isActive(
                  table.tableId
                );

                return (
                  <Card
                    key={table.tableId}
                    className={
                      active
                        ? undefined
                        : "opacity-75"
                    }
                  >
                    <CardContent className="flex flex-col items-center gap-2 pt-4 text-center">
                      <div
                        className={`rounded-xl border bg-white p-2 ${
                          active
                            ? "border-border"
                            : "border-dashed border-border grayscale"
                        }`}
                        role="img"
                        aria-label={`QR code for table ${displayNumber(
                          table.tableNumber
                        )}${
                          active
                            ? ""
                            : " (inactive)"
                        }`}
                      >
                        <QRCodeSVG
                          value={
                            table.customerUrl
                          }
                          size={96}
                          level="M"
                          aria-hidden
                        />
                      </div>

                      <p className="type-card-title">
                        Table{" "}
                        {displayNumber(
                          table.tableNumber
                        )}
                      </p>

                      <Badge
                        variant={
                          active
                            ? "success"
                            : "outline"
                        }
                      >
                        {active
                          ? "Active"
                          : "Inactive"}
                      </Badge>

                      <div className="flex w-full gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewId(
                              table.tableId
                            )
                          }
                          aria-label={`View QR for table ${displayNumber(
                            table.tableNumber
                          )}`}
                          className="flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-cream-100 text-[0.8125rem] font-semibold text-espresso-700 hover:bg-cream-200"
                        >
                          <Eye
                            className="size-4"
                            aria-hidden
                          />
                          View
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            toggle(
                              table.tableId,
                              table.tableNumber
                            )
                          }
                          aria-label={`${
                            active
                              ? "Deactivate"
                              : "Activate"
                          } QR for table ${displayNumber(
                            table.tableNumber
                          )}`}
                          aria-pressed={active}
                          className="flex size-9 items-center justify-center rounded-xl bg-cream-100 text-espresso-700 hover:bg-cream-200"
                        >
                          <Power
                            className="size-4"
                            aria-hidden
                          />
                        </button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      <Dialog
        open={Boolean(preview)}
        title={
          preview
            ? `Table ${displayNumber(
                preview.tableNumber
              )}`
            : "Table QR"
        }
        onClose={() => setPreviewId(null)}
      >
        {preview ? (
          <div className="flex flex-col items-center gap-4">
            <div
              id={`qr-svg-${preview.tableId}`}
              className="rounded-2xl border border-border bg-white p-4"
            >
              <QRCodeSVG
                value={preview.customerUrl}
                size={224}
                level="M"
                aria-hidden
              />
            </div>

            <div className="w-full rounded-xl border border-border bg-muted/20 p-3">
              <p className="type-caption mb-1">
                Customer URL
              </p>

              <p className="break-all font-mono text-xs">
                {preview.customerUrl}
              </p>
            </div>

            <div className="flex w-full gap-2">
              <Button
                type="button"
                onClick={() =>
                  download(preview)
                }
              >
                <Download
                  className="size-4"
                  aria-hidden
                />
                Download
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  void regenerate(preview)
                }
              >
                <QrCode
                  className="size-4"
                  aria-hidden
                />
                Regenerate
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  window.print();
                }}
              >
                <Printer
                  className="size-4"
                  aria-hidden
                />
                Print
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
