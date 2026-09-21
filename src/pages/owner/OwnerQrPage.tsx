import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Eye, Printer, QrCode } from 'lucide-react';
import { useOwnerQr, type OwnerQrTable } from '../../hooks/useOwnerQr';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/States';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../components/ui/Toast';
import { restaurant } from '../../data/restaurant';

/* Owner QR management — backed by GET /api/qr/ + POST /api/qr/:id/regenerate.
   No local active/inactive toggle: the backend has no QR status concept. */
export function OwnerQrPage() {
  const { tables, loading, error, refetch, regenerate } = useOwnerQr();
  const { notify } = useToast();

  const [query, setQuery] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);

  // Error toast
  useEffect(() => {
    if (error) {
      setToastMsg(error);
      const t = window.setTimeout(() => setToastMsg(null), 4000);
      return () => window.clearTimeout(t);
    }
  }, [error]);

  // When preview closes, trigger print
  useEffect(() => {
    if (previewId === null) {
      window.print();
    }
  }, [previewId]);

  const visible = useMemo(() => {
    const q = query.trim();
    if (!q) return tables;
    const n = Number(q);
    if (!isNaN(n)) {
      return tables.filter((t) => t.tableNumber === n);
    }
    return tables.filter(
      (t) =>
        String(t.tableNumber).includes(q) ||
        t.status.toLowerCase().includes(q.toLowerCase()),
    );
  }, [tables, query]);

  const activeCount = tables.length;
  const preview = tables.find((t) => t.id === previewId) ?? null;

  const handleRegenerate = async (t: OwnerQrTable) => {
    setRegeneratingId(t.id);
    try {
      await regenerate(t.id);
      notify(
        'success',
        'QR regenerated',
        `Table ${String(t.tableNumber).padStart(2, '0')} — new code issued.`,
      );
    } catch {
      // error toast shown by hook
    } finally {
      setRegeneratingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {toastMsg && (
        <div className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
          {toastMsg}
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="ml-3 underline hover:no-underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <PageHeader
        title="QR management"
        subtitle={`${tables.length} tables · ${activeCount} QR codes issued. Each code opens the table's customer menu.`}
        actions={
          <Button variant="outline" size="md" onClick={refetch}>
            Refresh
          </Button>
        }
      />

      {loading ? (
        <LoadingState message="Loading QR codes…"/>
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
            <EmptyState
              icon={QrCode}
              title="No tables found"
              message="Try a different search."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
              {visible.map((t) => {
                const num = String(t.tableNumber).padStart(2, '0');
                const isRegenerating = regeneratingId === t.id;
                return (
                  <Card key={t.id}>
                    <CardContent className="flex flex-col items-center gap-2 pt-4 text-center">
                      <div
                        className="rounded-xl border border-border bg-white p-2"
                        role="img"
                        aria-label={`QR code for table ${t.tableNumber}`}
                      >
                        <QRCodeSVG
                          value={t.customerUrl}
                          size={96}
                          level="M"
                          aria-hidden
                        />
                      </div>
                      <p className="type-card-title">Table {num}</p>
                      <Badge variant="default">{t.status}</Badge>
                      <div className="flex w-full gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewId(t.id);
                          }}
                          aria-label={`View QR for table ${t.tableNumber}`}
                          className="flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-cream-100 text-[0.8125rem] font-semibold text-espresso-700 hover:bg-cream-200"
                        >
                          <Eye className="size-4" aria-hidden />
                          View
                        </button>
                        <button
                          type="button"
                          disabled={isRegenerating}
                          onClick={() => {
                            handleRegenerate(t);
                          }}
                          aria-label={`Regenerate QR for table ${t.tableNumber}`}
                          className={`flex size-9 items-center justify-center rounded-xl ${
                            isRegenerating
                              ? 'bg-muted cursor-wait'
                              : 'bg-cream-100 text-espresso-700 hover:bg-cream-200'
                          }`}
                        >
                          <QrCode className="size-4" aria-hidden />
                        </button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          <p className="type-caption">
            Each code encodes the backend-provided customer URL for its table.
            Regenerate replaces the QR token and refreshes the code across all
            connected clients.
          </p>
        </>
      )}

      <Dialog
        open={preview !== null}
        onClose={() => {
          setPreviewId(null);
        }}
        title={preview ? `Table ${String(preview.tableNumber).padStart(2, '0')}` : 'Table QR'}
        description="Scan to open the customer menu for this table."
      >
        {preview && (
          <div className="flex flex-col items-center gap-3">
            <div
              id={`qr-svg-${String(preview.tableNumber)}`}
              className="rounded-2xl border border-border bg-white p-4"
            >
              <QRCodeSVG
                value={preview.customerUrl}
                size={224}
                level="M"
                aria-hidden
              />
            </div>
            <p className="font-display text-lg font-semibold">
              {restaurant.name}
            </p>
            <p className="type-body break-all text-center font-mono text-[0.8125rem] text-muted">
              {preview.customerUrl}
            </p>
            <div className="flex w-full gap-2">
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  const svg = document.querySelector(
                    `#qr-svg-${String(preview.tableNumber)} svg`,
                  );
                  if (!svg) {
                    notify(
                      'error',
                      'QR not ready',
                      'Open the preview first, then download.',
                    );
                    return;
                  }
                  const blob = new Blob(
                    [new XMLSerializer().serializeToString(svg)],
                    { type: 'image/svg+xml' },
                  );
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `table-${String(preview.tableNumber).padStart(2, '0')}-qr.svg`;
                  a.click();
                  URL.revokeObjectURL(url);
                  notify(
                    'success',
                    'QR downloaded',
                    `Table ${String(preview.tableNumber).padStart(2, '0')} as SVG.`,
                  );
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
                  setPreviewId(null);
                }}
                className="flex-1"
              >
                <Printer className="size-4" aria-hidden />
                Print
              </Button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                handleRegenerate(preview);
              }}
              className="w-full"
            >
              <QrCode className="size-4" aria-hidden />
              Regenerate QR
            </Button>
          </div>
        )}
      </Dialog>

      {preview && (
        <div id="qr-print" aria-hidden className="hidden">
          <p className="font-display text-2xl font-semibold">
            {restaurant.name}
          </p>
          <div className="mx-auto w-fit bg-white p-4">
            <QRCodeSVG
              value={preview.customerUrl}
              size={320}
              level="M"
            />
          </div>
          <p className="type-price text-3xl">
            TABLE {String(preview.tableNumber).padStart(2, '0')}
          </p>
          <p className="type-body">Scan to order</p>
          <p className="type-caption font-mono">{preview.customerUrl}</p>
        </div>
      )}
    </div>
  );
}
