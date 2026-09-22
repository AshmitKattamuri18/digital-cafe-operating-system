import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useCustomerSession } from '../../hooks/useCustomerSession';
import { useCustomerBill } from '../../hooks/useCustomerBill';
import { useSocket } from '../../hooks/useSocket';
import { post, get } from '../../lib/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/States';
import { LoadingState } from '../../components/ui/LoadingState';
import { formatINR } from '../../lib/utils';

interface PaymentInfo {
  id: string;
  transactionId?: string;
  status: string;
  amount: number;
  upiAccount: string;
  upiName: string;
  upiRef?: string;
  upiPa?: string;
  upiVpa: string;
  expiry?: string;
}

interface PaymentStatusResponse {
  success: boolean;
  message: string;
  paymentStatus: string;
  paymentId?: string;
  transactionId?: string;
}

export function CustomerPaymentPage() {
  const navigate = useNavigate();
  const { session, loading: sessionLoading } = useCustomerSession();
  const { bill, loading: billLoading, error: billError, refetch: refetchBill } = useCustomerBill();
  const { socket, on, off, connected } = useSocket();

  const [initializing, setInitializing] = React.useState(false);
  const [initStage, setInitStage] = React.useState<'idle' | 'finalizing'>('idle');
  const [initError, setInitError] = React.useState<string | null>(null);
  const [payment, setPayment] = React.useState<PaymentInfo | null>(null);
  const [paymentStatus, setPaymentStatus] = React.useState<string | null>(null);
  const [verifying, setVerifying] = React.useState(false);
  const [verifyError, setVerifyError] = React.useState<string | null>(null);

  const navRef = React.useRef(false);
  const sessionTokenRef = React.useRef<string | null>(null);
  const paymentIdRef = React.useRef<string | null>(null);
  const billRef = React.useRef<ReturnType<typeof useCustomerBill>['bill'] | null>(null);
  const socketRef = React.useRef<ReturnType<typeof useSocket>['socket'] | null>(null);

  React.useEffect(() => {
    sessionTokenRef.current = session?.sessionToken ?? null;
  }, [session?.sessionToken]);

  React.useEffect(() => {
    billRef.current = bill;
  }, [bill]);

  React.useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  React.useEffect(() => {
    if (sessionLoading || billLoading) return;
    if (!session || session.status !== 'ACTIVE') {
      navigate('/customer/menu', { replace: true });
    }
  }, [sessionLoading, billLoading, session, navigate]);

  React.useEffect(() => {
    const token = sessionTokenRef.current;
    const sock = socketRef.current;
    if (!token || !sock) return;
    const handlePaymentVerified = React.useCallback((payload: unknown) => {
      const data = payload as { sessionToken?: string; diningSessionId?: string; paymentId?: string; transactionId?: string; status?: string } | null;
      if (!data) return;
      if (data.sessionToken === token || data.diningSessionId) {
        const refresh = async () => {
          try {
            const res = await get<PaymentStatusResponse>(
                `/api/payment/session/${encodeURIComponent(token)}/status`
              );
            if (res.success) {
              setPaymentStatus(res.paymentStatus);
              if (res.paymentId) paymentIdRef.current = res.paymentId;
              if (res.transactionId) {
                setPayment((prev) => prev ? { ...prev, transactionId: res.transactionId } : prev);
              }
              if (res.paymentStatus === 'PAID' && !navRef.current) {
                navRef.current = true;
                setTimeout(() => navigate('/customer/receipt', { replace: true }), 300);
              }
            }
          } catch {}
        };
        refresh();
      }
    }, [token, navigate]);

    on('payment:verified', handlePaymentVerified);
    return () => {
      off('payment:verified', handlePaymentVerified);
    };
  }, [connected, on, off]);

  const initPayment = React.useCallback(async () => {
    const curToken = sessionTokenRef.current;
    const curBill = billRef.current;
    if (!curToken || !curBill || !session?.tableId) return;
    if (initStage !== 'idle') return;
    if (payment) return;

    if (!curBill.bill) {
      setInitializing(true);
      setInitError(null);
      setInitStage('finalizing');
      try {
        const finalizeRes = await post<{ success: boolean; message: string }>(
          `/api/billing/session/${encodeURIComponent(curToken)}/finalize`,
          {}
        );
        if (!finalizeRes.success) {
          setInitError(finalizeRes.message ?? 'Could not finalize bill.');
          setInitializing(false);
          setInitStage('idle');
          return;
        }
        refetchBill();
        await new Promise((resolve) => setTimeout(resolve, 500));
        if (!bill?.bill) {
          setInitError('Bill could not be finalized.');
          setInitializing(false);
          setInitStage('idle');
          return;
        }
      } catch (err: unknown) {
        setInitError(err instanceof Error ? err.message : 'Network error.');
        setInitializing(false);
        setInitStage('idle');
        return;
      }
    }

    if (!bill?.bill) {
      setInitError('Bill not available.');
      return;
    }

    setInitializing(true);
    try {
      const res = await post<{ success: boolean; message: string; payment: PaymentInfo }>(
          '/api/payment/session/' + encodeURIComponent(curToken),
          {}
        );

      if (res.success && res.payment) {
        setPayment(res.payment);
        setPaymentStatus(res.payment.status);
        paymentIdRef.current = res.payment.id;
      } else {
        setInitError(res.message ?? 'Could not initiate payment.');
      }
    } catch (err: unknown) {
      setInitError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setInitializing(false);
      setInitStage('idle');
    }
  }, [session, bill, initStage, payment, refetchBill]);

  React.useEffect(() => {
    if (!session) return;
    if (session.status === 'ACTIVE' && bill && bill.bill && !payment && initStage === 'idle') {
      initPayment();
    }
  }, [session, session?.status, bill, bill?.bill, payment, initStage, initPayment]);

  const handleVerify = React.useCallback(async () => {
    if (!payment || !payment.id || paymentStatus === 'PAID') return;
    setVerifying(true);
    setVerifyError(null);
    const token = sessionTokenRef.current;
    if (!token) {
      setVerifyError('Session token not available.');
      setVerifying(false);
      return;
    }
    try {
      const res = await post<PaymentStatusResponse>(
        '/api/payment/session/' + encodeURIComponent(token) + '/verify',
        {
          transactionId: payment.transactionId,
        }
      );
      if (res.success) {
        setPaymentStatus(res.paymentStatus);
        if (res.paymentId) paymentIdRef.current = res.paymentId;
        if (res.transactionId) {
          setPayment((prev) => prev ? { ...prev, transactionId: res.transactionId } : prev);
        }
        if (res.paymentStatus === 'PAID' && !navRef.current) {
          navRef.current = true;
          setTimeout(() => navigate('/customer/receipt', { replace: true }), 300);
        }
      } else {
        setVerifyError(res.message ?? 'Payment verification failed.');
        try {
          const statusRes = await get<PaymentStatusResponse>(
              `/api/payment/session/${encodeURIComponent(token)}/status`
            );
          if (statusRes.success) {
            setPaymentStatus(statusRes.paymentStatus);
          }
        } catch {}
      }
    } catch (err: unknown) {
      setVerifyError(err instanceof Error ? err.message : 'Verification network error.');
    } finally {
      setVerifying(false);
    }
  }, [payment, paymentStatus, sessionTokenRef.current, navigate]);

  if (sessionLoading || billLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingState message="Loading payment…" />
      </div>
    );
  }

  if (!session || session.status !== 'ACTIVE') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <EmptyState icon={undefined} title="Payment not available" message="Your dining session is not active." />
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

  if (!bill || !bill.bill) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <EmptyState icon={undefined} title="No bill to pay" message="Your bill is not ready yet." />
      </div>
    );
  }

  if (initializing) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingState message="Preparing payment…" />
      </div>
    );
  }

  if (initError) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">Payment setup failed</p>
          <p className="type-caption text-muted mt-1">{initError}</p>
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => { setInitError(null); setInitStage('idle'); }}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (!payment) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <EmptyState icon={undefined} title="Payment not initiated" message="Unable to start payment at this time." />
      </div>
    );
  }

  const isPaid = paymentStatus === 'PAID';
  const isPending = paymentStatus === 'PENDING' || !paymentStatus;
  const isRejected = paymentStatus === 'REJECTED';
  const isCancelled = paymentStatus === 'CANCELLED';
  const isResend = paymentStatus === 'RESEND';

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <PageHeader title="Payment" subtitle="Complete your payment to confirm the order." />

      {verifyError && (
        <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">Verification issue</p>
          <p className="type-caption text-muted mt-1">{verifyError}</p>
        </div>
      )}

      {isRejected && (
        <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">Payment rejected</p>
          <p className="type-caption text-muted mt-1">The payment was rejected. Please try again.</p>
        </div>
      )}

      {isCancelled && (
        <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">Payment cancelled</p>
          <p className="type-caption text-muted mt-1">The payment was cancelled. Please try again.</p>
        </div>
      )}

      {isResend && (
        <div className="mt-4 rounded-2xl border border-warning/30 bg-warning/10 p-4 text-center">
          <p className="type-body font-medium text-warning">Payment needs resend</p>
          <p className="type-caption text-muted mt-1">Please initiate the payment again.</p>
        </div>
      )}

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">
            Bill {bill.bill.billNumber} · {formatINR(bill.total)}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex justify-between">
              <span className="type-body">Amount</span>
              <span className="type-body font-semibold">{formatINR(payment.amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="type-body">Transaction ID</span>
              <span className="type-caption font-mono text-right max-w-[200px] break-all">
                {payment.transactionId || '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="type-body">Status</span>
              <span className="type-body">
                {isPaid ? 'Paid' : isPending ? 'Pending' : isRejected ? 'Rejected' : isCancelled ? 'Cancelled' : isResend ? 'Resend' : paymentStatus ?? 'Unknown'}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-dashed pt-3">
            <p className="type-body font-medium">Pay using UPI</p>
            <div className="flex flex-col gap-1">
              <p className="type-caption text-muted">UPI ID (VPA)</p>
              <p className="type-body font-mono">{payment.upiVpa}</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="type-caption text-muted">Account</p>
              <p className="type-body">{payment.upiAccount}</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="type-caption text-muted">Name</p>
              <p className="type-body">{payment.upiName}</p>
            </div>
            {payment.upiRef && (
              <div className="flex flex-col gap-1">
                <p className="type-caption text-muted">Reference</p>
                <p className="type-body font-mono">{payment.upiRef}</p>
              </div>
            )}
            {payment.upiPa && (
              <div className="flex flex-col gap-1">
                <p className="type-caption text-muted">PA</p>
                <p className="type-body font-mono">{payment.upiPa}</p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            {!isPaid && (
              <Button onClick={handleVerify} disabled={verifying || isRejected || isCancelled}>
                {verifying ? 'Verifying…' : isRejected || isCancelled ? 'Failed' : 'Confirm payment'}
              </Button>
            )}
            {isPaid && (
              <Button onClick={() => navigate('/customer/receipt', { replace: true })}>
                View receipt
              </Button>
            )}
          </div>

          {isPending && (
            <p className="type-caption text-muted text-center">
              Complete the UPI transaction, then tap "Confirm payment".
            </p>
          )}

          {isPaid && (
            <p className="type-caption text-muted text-center">
              Payment successful. Your orders are being prepared.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
