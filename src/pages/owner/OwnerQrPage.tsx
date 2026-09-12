import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Download, Eye, Power, Printer, QrCode } from "lucide-react";
import { tables } from "../../data/tables";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardContent } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { EmptyState } from "../../components/ui/States";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { useToast } from "../../components/ui/Toast";
import { restaurant } from "../../data/restaurant";

/* Table QR management. Codes encode the deterministic customer URL for the
   table; status is a frontend mock flag only — the backend must validate
   table context server-side later. */

const QR_STATUS_KEY = "brewbean:qr-status/v1";

function customerPath(tableNumber: number): string {
  return `/customer/menu?table=${String(tableNumber)}`;
}

function customerUrl(tableNumber: number): string {
  try {
    return `${window.location.origin}${customerPath(tableNumber)}`;
  } catch {
    return customerPath(tableNumber);
  }
}

function loadStatus(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(QR_STATUS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function tableNum(table: { number: string }): number {
  return Number(table.number.replace(/\D/g, "")) || 0;
}

export function OwnerQrPage() {
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Record<string, boolean>>(loadStatus);
  const [previewId, setPreviewId] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setLoading(false);
    }, 450);
    return () => {
      window.clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(QR_STATUS_KEY, JSON.stringify(status));
    } catch {
      // ignore
    }
  }, [status]);

  const isActive = (id: string) => status[id] ?? true;
  const visible = useMemo(() => {
    const q = query.trim();
    return tables.filter((t) => !q || tableNum(t) === Number(q) || t.number.toLowerCase().includes(q.toLowerCase()));
  }, [query]);

  const preview = tables.find((t) => t.id === previewId) ?? null;
  const activeCount = tables.filter((t) => isActive(t.id)).length;

  const toggle = (id: string, num: string) => {
    setStatus((s) => ({ ...s, [id]: !isActive(id) }));
    notify(
      "info",
      `QR for Table ${num} ${isActive(id) ? "deactivated" : "activated"}`,
      "Mock flag only — no backend enforcement yet.",
    );
  };

  const download = (num: number) => {
    const svg = document.querySelector(`#qr-svg-${String(num)} svg`);
    if (!svg) {
      notify("error", "QR not ready", "Open the preview first, then download.");
      return;
    }
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `table-${String(num).padStart(2, "0")}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
    notify("success", "QR downloaded", `Table ${String(num).padStart(2, "0")} as SVG.`);
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="QR management"
        subtitle={`${String(tables.length)} tables · ${String(activeCount)} QR codes active. Codes open the table's customer menu.`}
      />

      {loading ? (
        <LoadingState message="Loading QR codes…" />
      ) : (
        <>
          <div role="search" className="relative max-w-sm">
            <QrCode
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
            />
            <label htmlFor="qr-search" className="sr-only">
              Search tables
            </label>
            <input
              id="qr-search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              placeholder="Search table number…"
              autoComplete="off"
              className="h-11 w-full rounded-2xl border border-border bg-card pr-4 pl-10 text-[0.9375rem] placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
            />
          </div>

          {visible.length === 0 ? (
            <EmptyState icon={QrCode} title="No tables match" message="Try a different table number." />
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
              {visible.map((t) => {
                const num = tableNum(t);
                const active = isActive(t.id);
                return (
                  <Card key={t.id} className={active ? undefined : "opacity-75"}>
                    <CardContent className="flex flex-col items-center gap-2 pt-4 text-center">
                      <div
                        className={`rounded-xl border bg-white p-2 ${active ? "border-border" : "border-dashed border-border grayscale"}`}
                        role="img"
                        aria-label={`QR code for table ${t.number}${active ? "" : " (inactive)"}`}
                      >
                        <QRCodeSVG value={customerUrl(num)} size={96} level="M" aria-hidden />
                      </div>
                      <p className="type-card-title">Table {t.number.replace("T", "").padStart(2, "0")}</p>
                      <Badge variant={active ? "success" : "outline"}>{active ? "Active" : "Inactive"}</Badge>
                      <div className="flex w-full gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewId(t.id);
                          }}
                          aria-label={`View QR for table ${t.number}`}
                          className="flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-cream-100 text-[0.8125rem] font-semibold text-espresso-700 hover:bg-cream-200"
                        >
                          <Eye className="size-4" aria-hidden />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggle(t.id, t.number);
                          }}
                          aria-label={`${active ? "Deactivate" : "Activate"} QR for table ${t.number}`}
                          aria-pressed={active}
                          className="flex size-9 items-center justify-center rounded-xl bg-cream-100 text-espresso-700 hover:bg-cream-200"
                        >
                          <Power className="size-4" aria-hidden />
                        </button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
          <p className="type-caption">
            Each code encodes <span className="font-mono">/customer/menu?table=N</span> on this origin. Inactive is a
            display flag — real enforcement belongs server-side.
          </p>
        </>
      )}

      <Dialog
        open={preview !== null}
        onClose={() => {
          setPreviewId(null);
        }}
        title={preview ? `Table ${preview.number.replace("T", "").padStart(2, "0")}` : "Table QR"}
        description="Scan to view menu — demo code, verify table context server-side later."
      >
        {preview && (
          <div className="flex flex-col items-center gap-3">
            <div id={`qr-svg-${String(tableNum(preview))}`} className="rounded-2xl border border-border bg-white p-4">
              <QRCodeSVG value={customerUrl(tableNum(preview))} size={224} level="M" aria-hidden />
            </div>
            <p className="font-display text-lg font-semibold">{restaurant.name}</p>
            <p className="type-body break-all text-center font-mono text-[0.8125rem] text-muted">
              {customerUrl(tableNum(preview))}
            </p>
            <div className="flex w-full gap-2">
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  download(tableNum(preview));
                }}
                className="flex-1"
              >
                <Download className="size-4" aria-hidden />
                Download
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  window.print();
                }}
                className="flex-1"
              >
                <Printer className="size-4" aria-hidden />
                Print
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {preview && (
        <div id="qr-print" aria-hidden className="hidden">
          <p className="font-display text-2xl font-semibold">{restaurant.name}</p>
          <div className="mx-auto w-fit bg-white p-4">
            <QRCodeSVG value={customerUrl(tableNum(preview))} size={320} level="M" />
          </div>
          <p className="type-price text-3xl">TABLE {preview.number.replace("T", "").padStart(2, "0")}</p>
          <p className="type-body">Scan to order</p>
          <p className="type-caption font-mono">{customerUrl(tableNum(preview))}</p>
        </div>
      )}
    </div>
  );
}
