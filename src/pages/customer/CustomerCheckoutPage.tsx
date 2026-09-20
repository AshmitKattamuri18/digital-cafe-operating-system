import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useCustomerSession } from '../../hooks/useCustomerSession';
import { useCustomerBill } from '../../hooks/useCustomerBill';
import { post } from '../../lib/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/States';
import { LoadingState } from '../../components/ui/LoadingState';
import { formatINR } from '../../lib/utils';

export function CustomerCheckoutPage() {
  const navigate = useNavigate();
  const { session, loading: sessionLoading } = useCustomerSession();
  const { bill, loading: billLoading, error: billError, refetch: refetchBill } = useCustomerBill();
  const [finalizing, setFinalizing] = React.useState(false);

  React.useEffect(() => {
    if (sessionLoading || billLoading) return;
    if (!session || session.status !== 'ACTIVE') {
      navigate('/customer/menu', { replace: true });
    }
  }, [sessionLoading, billLoading, session, navigate]);

  React.useEffect(() => {
    if (bill?.bill && session?.sessionToken) {
      navigate('/customer/payment', { replace: true });
    }
  }, [bill?.bill, session?.sessionToken, navigate]);

  const handleFinalize = React.useCallback(async () => {
    if (!session?.sessionToken || bill?.bill) return;
    setFinalizing(true);
    try {
      const res = await post<{ success: boolean; message: string; bill: unknown }>(
        `/api/billing/session/${encodeURIComponent(session.sessionToken)}/finalize`,
        {}
      );
      if (res.success) {
        refetchBill();
      }
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 409) {
        refetchBill();
      }
    } finally {
      setFinalizing(false);
    }
  }, [session, bill, refetchBill]);

  if (sessionLoading || billLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingState message="Loading checkout…" />
      </div>
    );
  }

  if (!session || session.status !== 'ACTIVE') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <EmptyState icon={undefined} title="Checkout not available" message="Your dining session is not active." />
      </div>
    );
  }

  if (billError) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">Could not load bill</p>
          <p className="type-caption text-muted mt-1">{billError}</p>
        </div>
      </div>
    );
  }

  if (!bill || !bill.orders.length) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <EmptyState icon={undefined} title="Nothing to checkout" message="There are no orders to bill yet." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <PageHeader title="Checkout" subtitle="Review your bill before payment." />
      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Order summary</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {bill.orders.map((order) => (
            <div key={order.id} className="flex justify-between gap-4">
              <div>
                <p className="type-body font-medium">{order.orderNumber}</p>
                <p className="type-caption text-muted">{order.status} · {order.itemCount} items</p>
              </div>
              <p className="type-body text-right">{formatINR(order.total)}</p>
            </div>
          ))}
          <div className="flex flex-col gap-2 border-t border-dashed pt-3">
            <div className="flex justify-between">
              <span className="type-body">Subtotal</span>
              <span className="type-body">{formatINR(bill.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="type-body">GST</span>
              <span className="type-body">{formatINR(bill.gst)}</span>
            </div>
            <div className="flex justify-between border-t border-dashed pt-2">
              <span className="type-body font-semibold">Total</span>
              <span className="type-body font-semibold">{formatINR(bill.total)}</span>
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex flex-col gap-2">
          <Button onClick={handleFinalize} disabled={finalizing || !!bill.bill || !bill.canFinalize}>
            {finalizing ? 'Finalizing…' : !!bill.bill ? 'Already finalized' : 'Proceed to payment'}
          </Button>
          {!bill.canFinalize && bill.orders.length > 0 && (
            <p className="type-caption text-muted text-center">
              Bill cannot be finalized right now. Please wait.
            </p>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
