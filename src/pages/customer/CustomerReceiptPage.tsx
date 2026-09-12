import { Link, useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, Printer, Receipt } from "lucide-react";
import { mockSessionId } from "../../lib/cart";
import { useCart } from "../../store/cart";
import { useTableContext } from "../../hooks/useTableContext";
import { ReceiptView } from "../../components/customer/ReceiptView";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";

/* Paid receipt. Renders from the frozen receipt snapshot; print CSS isolates
   #paid-receipt so only the receipt hits paper. */
export function CustomerReceiptPage() {
  const { lastPaid } = useCart();
  const { tableDisplay } = useTableContext();
  const { search } = useLocation();
  const navigate = useNavigate();

  const sessionId = tableDisplay ? mockSessionId(tableDisplay) : null;
  const receipt = lastPaid && (!sessionId || lastPaid.bill.sessionId === sessionId) ? lastPaid : null;

  if (!receipt) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Receipt" subtitle="Your paid receipt will appear here." />
        <EmptyState
          icon={Receipt}
          title="No receipt yet"
          message="Complete a UPI payment to generate your PAID receipt."
          actionLabel="Back to bill"
          onAction={() => {
            void navigate(`/customer/bill${search}`);
          }}
        />
        <Link
          to={`/customer/bill${search}`}
          className="flex h-12 items-center justify-center rounded-xl bg-espresso-700 text-[0.9375rem] font-semibold text-amber-50 hover:bg-espresso-800"
        >
          Back to bill
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="no-print flex flex-col gap-4">
        <PageHeader title="Receipt" subtitle={`Table ${receipt.bill.tableDisplay}`} />
        <div className="flex items-start gap-3 rounded-2xl bg-success-bg px-4 py-3" role="status">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <div>
            <p className="type-card-title text-success">Payment successful</p>
            <p className="type-body text-foreground">
              Your dining session is complete. Table {receipt.bill.tableDisplay} is now available.
            </p>
          </div>
        </div>
      </div>

      <ReceiptView receipt={receipt} />

      <div className="no-print flex flex-col gap-2">
        <Button
          variant="primary"
          size="lg"
          onClick={() => {
            window.print();
          }}
          className="w-full"
        >
          <Printer className="size-4" aria-hidden />
          Print receipt
        </Button>
        <Link
          to={`/customer/menu${search}`}
          className="type-body py-1 text-center font-semibold text-espresso-700 hover:underline"
        >
          Back to menu
        </Link>
      </div>
    </div>
  );
}
