import { useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BadgeCheck, FlaskConical, Loader2, QrCode, Receipt, XCircle } from "lucide-react";
import { formatINR } from "../../lib/utils";
import { useCustomerSession } from "../../hooks/useCustomerSession";
import { useCart } from "../../store/cart";
import { useTableContext } from "../../hooks/useTableContext";
import { MockUpiQr } from "../../components/customer/MockUpiQr";
import { Button } from "../../components/ui/Button";
import { Card, CardContent } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";

/* Mock UPI payment. State machine lives in the store; "I have paid" only
   opens the pending state — success/failure/cancel come from the labeled
   demo panel, and a real gateway will replace those calls. */
export function CustomerPaymentPage() {
  const {
    checkout,
    payment,
    lastPaid,
    ensureDemoSession,
    ensureCheckout,
    beginPayment,
    confirmPaidIntent,
    resolvePayment,
    cancelPayment,
    retryPayment,
  } = useCart();
  const { tableNumber, tableDisplay } = useTableContext();
  const { search } = useLocation();
  const navigate = useNavigate();

  const { session } = useCustomerSession();
  const tableId = tableNumber ? `t-${tableNumber.padStart(2, "0")}` : "t-00";

  useEffect(() => {
    if (session?.sessionToken) {
      ensureDemoSession(session.sessionToken, tableId);
      ensureCheckout(session.sessionToken, tableId, String(tableDisplay));
    }
  }, [session?.sessionToken, tableId, tableDisplay, ensureDemoSession, ensureCheckout]);

  useEffect(() => {
    if (checkout && !payment) beginPayment();
  }, [checkout, payment, beginPayment]);

  if (!session?.sessionToken) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Payment" subtitle="UPI checkout." />
        <EmptyState
          icon={QrCode}
          title="No active session"
          message="Open payment from your table's bill to pay the correct amount."
        />
      </div>
    );
  }

  if (!checkout && lastPaid && lastPaid.bill.sessionId === session?.sessionToken) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Payment" subtitle={`Table ${String(tableDisplay)}`} />
        <EmptyState
          icon={BadgeCheck}
          title="Already paid"
          message={`${lastPaid.bill.billNumber} is settled — duplicate payment is blocked. View your receipt instead.`}
          actionLabel="View paid receipt"
          onAction={() => {
            void navigate(`/customer/receipt${search}`);
          }}
        />
      </div>
    );
  }

  if (!checkout) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Payment" subtitle={`Table ${String(tableDisplay)}`} />
        <EmptyState
          icon={Receipt}
          title="Nothing to pay"
          message="There is no final bill waiting for payment."
          actionLabel="Back to bill"
          onAction={() => {
            void navigate(`/customer/bill${search}`);
          }}
        />
      </div>
    );
  }

  const status = payment?.status ?? "idle";
  const locked = status === "pending" || status === "successful";

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Payment" subtitle={`Table ${checkout.tableDisplay} · ${checkout.billNumber}`} />

      <Card aria-label="Amount due">
        <CardContent className="flex flex-col items-center gap-1 pt-5 text-center">
          <p className="type-caption">Amount to pay</p>
          <p className="type-price text-4xl" aria-live="polite">
            {formatINR(checkout.total)}
          </p>
          <p className="type-caption">
            {checkout.orderNumbers.length} order{checkout.orderNumbers.length === 1 ? "" : "s"} · UPI only
          </p>
        </CardContent>
      </Card>

      {(status === "idle" || status === "initiated") && (
        <Card aria-label="UPI payment">
          <CardContent className="flex flex-col items-center gap-3 pt-5 text-center">
            <p className="type-card-title text-lg">Pay with UPI</p>
            <MockUpiQr seed={checkout.billNumber} />
            <p className="type-body">
              Scan the QR using your UPI app · <span className="font-mono font-semibold">cafe@upi</span>
            </p>
            <Button
              variant="primary"
              size="lg"
              disabled={locked}
              onClick={() => {
                confirmPaidIntent();
              }}
              className="w-full"
            >
              I have paid
            </Button>
            <button
              type="button"
              onClick={() => {
                cancelPayment();
              }}
              className="type-body font-semibold text-muted hover:text-foreground"
            >
              Cancel payment
            </button>
          </CardContent>
        </Card>
      )}

      {status === "pending" && (
        <Card aria-label="Payment pending">
          <CardContent className="flex flex-col items-center gap-2 pt-6 pb-6 text-center" role="status">
            <Loader2 className="size-9 animate-spin text-espresso-600" aria-hidden />
            <p className="type-card-title text-lg">Payment pending</p>
            <p className="type-body text-muted">
              Please wait while your payment is being verified. Do not press back or retry — this bill is{" "}
              <strong>not paid yet</strong>.
            </p>
            <Link
              to={`/customer/bill${search}`}
              className="type-body mt-1 font-semibold text-espresso-700 hover:underline"
            >
              Back to bill (payment stays pending)
            </Link>
          </CardContent>
        </Card>
      )}

      {status === "failed" && (
        <Card aria-label="Payment failed">
          <CardContent className="flex flex-col items-center gap-2 pt-6 pb-6 text-center" role="alert">
            <span className="flex size-12 items-center justify-center rounded-full bg-error-bg" aria-hidden>
              <XCircle className="size-6 text-error" />
            </span>
            <p className="type-card-title text-lg">Payment failed</p>
            <p className="type-body text-muted">
              We couldn&apos;t complete your payment. No money moved — your bill is still unpaid.
            </p>
            <div className="mt-1 flex w-full flex-col gap-2">
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  retryPayment();
                  beginPayment();
                }}
                className="w-full"
              >
                Try again
              </Button>
              <Link
                to={`/customer/bill${search}`}
                className="type-body py-1 text-center font-semibold text-espresso-700 hover:underline"
              >
                Return to bill
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {status === "cancelled" && (
        <Card aria-label="Payment cancelled">
          <CardContent className="flex flex-col items-center gap-2 pt-6 pb-6 text-center" role="alert">
            <p className="type-card-title text-lg">Payment cancelled</p>
            <p className="type-body text-muted">No payment was completed. Your bill remains unpaid.</p>
            <div className="mt-1 flex w-full flex-col gap-2">
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  retryPayment();
                  beginPayment();
                }}
                className="w-full"
              >
                Try again
              </Button>
              <Link
                to={`/customer/bill${search}`}
                className="type-body py-1 text-center font-semibold text-espresso-700 hover:underline"
              >
                Return to bill
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {(status === "initiated" || status === "pending") && (
        <div className="rounded-2xl border border-dashed border-warning/50 bg-warning-bg/40 p-4">
          <p className="type-label flex items-center gap-1.5">
            <FlaskConical className="size-4" aria-hidden />
            Demo — mock verification
          </p>
          <p className="type-caption mt-1">
            No bank or UPI provider is connected. These buttons simulate what a gateway callback would do.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button
              variant="primary"
              size="md"
              disabled={status !== "pending"}
              onClick={() => {
                resolvePayment("successful");
                void navigate(`/customer/receipt${search}`);
              }}
              className="w-full"
            >
              Simulate success
            </Button>
            <Button
              variant="outline"
              size="md"
              disabled={status !== "pending"}
              onClick={() => {
                resolvePayment("failed");
              }}
              className="w-full"
            >
              Simulate failure
            </Button>
          </div>
          {status === "initiated" && (
            <p className="type-caption mt-2">Press “I have paid” first — verification starts from pending.</p>
          )}
        </div>
      )}
    </div>
  );
}
