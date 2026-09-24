import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useCustomerSession } from '../../hooks/useCustomerSession';
import { useCustomerBill } from '../../hooks/useCustomerBill';
import { get } from '../../lib/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/States';
import { LoadingState } from '../../components/ui/LoadingState';
import { formatINR, formatTime } from '../../lib/utils';

interface ReceiptItem {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  itemTotal: number;
  notes?: string;
  isVeg: boolean | null;
}

interface BillInfo {
  id: string;
  billNumber: string;
  status: string;
  total: number;
  createdAt: string;
}

interface ReceiptOrder {
  id: string;
  orderNumber: string;
  status: string;
  itemCount: number;
  total: number;
  items: ReceiptItem[];
  createdAt?: string;
}

interface ReceiptData {
  sessionToken: string;
  sessionStatus: string;
  table: { id: string; tableNumber: number; status: string } | null;
  orders: ReceiptOrder[];
  subtotal: number;
  gst: number;
  total: number;
  bill: BillInfo;
  paymentId: string | null;
  transactionId: string | null;
  paymentStatus: string | null;
  paidAt: string | null;
}

type ReceiptState = 'loading' | 'no_bill' | 'unpaid' | 'error' | 'ready';

export function CustomerReceiptPage() {
  const navigate = useNavigate();
  const { session, loading: sessionLoading } = useCustomerSession();
  const { bill: runningBill, loading: billLoading, error: billError } = useCustomerBill();
  const [receipt, setReceipt] = React.useState<ReceiptData | null>(null);
  const [status, setStatus] = React.useState<ReceiptState>('loading');

  React.useEffect(() => {
    const loadReceipt = async () => {
      if (!session?.sessionToken) {
        setStatus('no_bill');
        return;
      }
      if (!runningBill?.bill) {
        setStatus('no_bill');
        return;
      }
      if (runningBill.bill.status !== 'PAID') {
        setStatus('unpaid');
        return;
      }
      try {
        const paidAt = runningBill.bill.paidAt ? new Date(runningBill.bill.paidAt).toISOString() : null;
        const billInfo: BillInfo = {
          id: runningBill.bill.id,
          billNumber: runningBill.bill.billNumber,
          status: runningBill.bill.status,
          total: runningBill.total,
          createdAt: runningBill.bill.generatedAt,
        };

        let paymentId: string | null = null;
        let transactionId: string | null = null;
        let paymentStatus: string | null = null;

        try {
          const paymentRes = await get<{
            success: boolean;
            message: string;
            paymentStatus: string;
            paymentId?: string;
            transactionId?: string;
          }>(`/api/payment/session/${encodeURIComponent(session.sessionToken)}/status`);
          if (paymentRes.success) {
            paymentStatus = paymentRes.paymentStatus;
            paymentId = paymentRes.paymentId ?? null;
            transactionId = paymentRes.transactionId ?? null;
          }
        } catch {
          // Status unavailable — leave paymentStatus untouched.
        }

        const orders: ReceiptData['orders'] = runningBill.orders.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          itemCount: o.itemCount,
          total: o.total,
          items: o.items as ReceiptItem[],
        }));

        const receiptData: ReceiptData = {
          sessionToken: session.sessionToken,
          sessionStatus: session.status,
          table: runningBill.table,
          orders,
          subtotal: runningBill.subtotal,
          gst: runningBill.gst,
          total: runningBill.total,
          bill: billInfo,
          paymentId,
          transactionId,
          paymentStatus,
          paidAt,
        };

        setReceipt(receiptData);
        setStatus('ready');
      } catch {
        setStatus('error');
      }
    };

    loadReceipt();
  }, [session, session?.sessionToken, runningBill]);

  if (sessionLoading || billLoading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <LoadingState message="Loading receipt…" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <EmptyState icon={undefined} title="Receipt not available" message="Your dining session is not active or has ended." />
      </div>
    );
  }

  // If the bill is already PAID, the receipt is available regardless of
  // session status (the session is closed by the backend after successful
  // payment). Only block when the session is inactive AND there's no paid bill.
  if (session.status !== 'ACTIVE' && !runningBill?.bill) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <EmptyState icon={undefined} title="Receipt not available" message="Your dining session is not active or has ended." />
      </div>
    );
  }

  if (session.status !== 'ACTIVE' && runningBill?.bill && runningBill.bill.status !== 'PAID') {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <EmptyState icon={undefined} title="Receipt not available" message="Your dining session is not active or has ended." />
      </div>
    );
  }

  if (billError) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">Could not load receipt</p>
          <p className="type-caption text-muted mt-1">{billError}</p>
        </div>
      </div>
    );
  }

  if (!runningBill?.bill) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div>
          <EmptyState icon={undefined} title="No receipt" message="Complete a payment to generate your receipt." />
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => navigate('/customer/payment', { replace: true })}
          >
            Go to payment
          </Button>
        </div>
      </div>
    );
  }

  if (runningBill.bill.status !== 'PAID') {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div>
          <EmptyState icon={undefined} title="Payment not completed" message="Your bill is finalized but not yet paid." />
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => navigate('/customer/payment', { replace: true })}
          >
            Go to payment
          </Button>
        </div>
      </div>
    );
  }

  if (status === 'error' || !receipt) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">Could not load receipt details</p>
          <p className="type-caption text-muted mt-1">The bill was found but receipt details could not be loaded.</p>
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => navigate('/customer/menu', { replace: true })}
          >
            Back to menu
          </Button>
        </div>
      </div>
    );
  }

  const { table, orders, subtotal, gst, total, bill, paymentStatus, transactionId } = receipt;
  const tableNumber = table?.tableNumber ?? '—';

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <PageHeader
        title="Receipt"
        subtitle={`Table ${tableNumber} · ${bill.billNumber}`}
      />

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Payment details</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <div className="flex justify-between">
              <span className="type-body">Status</span>
              <span className="type-body">
                <span className="inline-flex items-center rounded-full bg-success px-3 py-1 text-xs font-semibold text-white">
                  {paymentStatus === 'PAID' ? 'Paid' : paymentStatus ?? 'Unknown'}
                </span>
              </span>
            </div>
            {transactionId && (
              <div className="flex justify-between">
                <span className="type-body">Transaction ID</span>
                <span className="type-caption font-mono text-right max-w-[200px] break-all">{transactionId}</span>
              </div>
            )}
            {receipt.paidAt && (
              <div className="flex justify-between">
                <span className="type-body">Paid at</span>
                <span className="type-body">{receipt.paidAt ? formatTime(new Date(receipt.paidAt)) : '—'}</span>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 border-t border-dashed pt-3">
            <div className="flex justify-between">
              <span className="type-body">Subtotal</span>
              <span className="type-body">{formatINR(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="type-body">GST</span>
              <span className="type-body">{formatINR(gst)}</span>
            </div>
            <div className="flex justify-between border-t border-dashed pt-2">
              <span className="type-body font-semibold">Total paid</span>
              <span className="type-body font-semibold">{formatINR(total)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <p className="mt-4 type-caption text-muted text-center">
        {orders.length} order{orders.length !== 1 ? 's' : ''} · {formatINR(total)} paid via UPI
      </p>
    </div>
  );
}
