import * as React from 'react';
import { load } from '@cashfreepayments/cashfree-js';
import { useNavigate } from 'react-router-dom';

import { useCustomerSession } from '../../hooks/useCustomerSession';
import { useCustomerBill } from '../../hooks/useCustomerBill';
import { post, get } from '../../lib/api';

import { PageHeader } from '../../components/ui/PageHeader';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/States';
import { LoadingState } from '../../components/ui/LoadingState';
import { formatINR } from '../../lib/utils';

interface PaymentInfo {
  id: string;
  transactionId?: string;
  status: string;
  amount: number;

  cashfreeOrderId?: string | null;
  cashfreeCfOrderId?: string | null;
  cashfreePaymentSessionId?: string | null;
  cashfreePaymentId?: string | null;
}

interface PaymentStatusResponse {
  success: boolean;
  message: string;
  paymentStatus: string | null;
  paymentId?: string | null;
  transactionId?: string | null;
  payment?: {
    id: string;
    status: string;
    amount: number | string;
    transaction_id?: string | null;
    cashfree_order_id?: string | null;
    cashfree_cf_order_id?: string | null;
    cashfree_payment_session_id?: string | null;
    cashfree_payment_id?: string | null;
  } | null;
  bill?: unknown;
}

interface InitiatePaymentResponse {
  success: boolean;
  message: string;

  payment: {
    id: string;
    bill_id?: string;
    method: string;
    status: string;
    transaction_id?: string | null;
    amount: number | string;
    created_at?: string;
    verified_at?: string | null;

    cashfree_order_id?: string | null;
    cashfree_cf_order_id?: string | null;
    cashfree_payment_session_id?: string | null;
    cashfree_payment_id?: string | null;
  };

  bill?: unknown;

  cashfree?: {
    orderId?: string | null;
    cfOrderId?: string | null;
    paymentSessionId?: string | null;
  } | null;
}

type PaymentDisplayStatus =
  | 'SUCCESSFUL'
  | 'PENDING'
  | 'FAILED'
  | 'CANCELLED'
  | 'INITIATED'
  | null;

export function CustomerPaymentPage() {
  const navigate = useNavigate();

  const {
    session,
    loading: sessionLoading,
  } = useCustomerSession();

  const {
    bill,
    loading: billLoading,
    error: billError,
    refetch: refetchBill,
  } = useCustomerBill();

  const [initializing, setInitializing] = React.useState(false);
  const [initStage, setInitStage] = React.useState<
    'idle' | 'finalizing' | 'initiating'
  >('idle');

  const [initError, setInitError] = React.useState<string | null>(null);

  const [payment, setPayment] = React.useState<PaymentInfo | null>(null);

  const [paymentStatus, setPaymentStatus] =
    React.useState<PaymentDisplayStatus>(null);

  const [phone, setPhone] = React.useState('');
  const [phoneError, setPhoneError] = React.useState<string | null>(null);

  const [cashfreeReady, setCashfreeReady] = React.useState(false);
  const [checkoutOpening, setCheckoutOpening] = React.useState(false);
  const [checkoutError, setCheckoutError] =
    React.useState<string | null>(null);

  const navRef = React.useRef(false);
  const sessionTokenRef = React.useRef<string | null>(null);
  const paymentIdRef = React.useRef<string | null>(null);

  const billRef = React.useRef<
    ReturnType<typeof useCustomerBill>['bill'] | null
  >(null);

  const cashfreeRef = React.useRef<
    Awaited<ReturnType<typeof load>> | null
  >(null);

  /*
   * Keep the latest session token in a ref.
   */
  React.useEffect(() => {
    sessionTokenRef.current = session?.sessionToken ?? null;
  }, [session?.sessionToken]);

  /*
   * Keep the latest bill in a ref.
   */
  React.useEffect(() => {
    billRef.current = bill;
  }, [bill]);

  /*
   * Redirect away if the dining session is no longer active.
   */
  React.useEffect(() => {
    if (sessionLoading || billLoading) {
      return;
    }

    if (!session || session.status !== 'ACTIVE') {
      navigate('/customer/menu', {
        replace: true,
      });
    }
  }, [
    sessionLoading,
    billLoading,
    session,
    navigate,
  ]);

  /*
   * Initialize Cashfree JS SDK once.
   *
   * The returned Cashfree instance is stored because we need
   * cashfree.checkout(...) when the customer presses Pay.
   */
  React.useEffect(() => {
    let cancelled = false;

    const initializeCashfree = async () => {
      try {
        const cashfree = await load({
          mode: 'sandbox',
        });

        if (cancelled) {
          return;
        }

        if (!cashfree) {
          setCashfreeReady(false);
          return;
        }

        cashfreeRef.current = cashfree;
        setCashfreeReady(true);
      } catch {
        if (!cancelled) {
          cashfreeRef.current = null;
          setCashfreeReady(false);
        }
      }
    };

    initializeCashfree();

    return () => {
      cancelled = true;
    };
  }, []);

  /*
   * Normalize backend payment status.
   */
  const normalizePaymentStatus = React.useCallback(
    (status: string | null | undefined): PaymentDisplayStatus => {
      if (!status) {
        return null;
      }

      const normalized = status.toUpperCase();

      if (
        normalized === 'SUCCESSFUL' ||
        normalized === 'PENDING' ||
        normalized === 'FAILED' ||
        normalized === 'CANCELLED' ||
        normalized === 'INITIATED'
      ) {
        return normalized;
      }

      return normalized as PaymentDisplayStatus;
    },
    []
  );

  /*
   * Redirect to receipt only after the Cafe OS backend reports
   * SUCCESSFUL.
   */
  const goToReceipt = React.useCallback(() => {
    if (navRef.current) {
      return;
    }

    navRef.current = true;

    window.setTimeout(() => {
      navigate('/customer/receipt', {
        replace: true,
      });
    }, 300);
  }, [navigate]);

  /*
   * Poll authoritative Cafe OS payment status.
   *
   * IMPORTANT:
   * The browser never marks a payment successful.
   * The backend decides the status.
   */
  React.useEffect(() => {
    const token = sessionTokenRef.current;

    if (!token || !payment?.id) {
      return;
    }

    if (paymentStatus === 'SUCCESSFUL') {
      return;
    }

    let cancelled = false;

    const checkPaymentStatus = async () => {
      try {
        const res = await get<PaymentStatusResponse>(
          `/api/payment/session/${encodeURIComponent(token)}/status`
        );

        if (cancelled || !res.success) {
          return;
        }

        const normalizedStatus = normalizePaymentStatus(
          res.paymentStatus
        );

        setPaymentStatus(normalizedStatus);

        if (res.paymentId) {
          paymentIdRef.current = res.paymentId;
        }

        if (res.transactionId) {
          setPayment((previous) =>
            previous
              ? {
                ...previous,
                transactionId: res.transactionId ?? undefined,
              }
              : previous
          );
        }

        if (res.payment) {
          setPayment((previous) =>
            previous
              ? {
                ...previous,
                status: res.payment?.status ?? previous.status,
                transactionId:
                  res.payment?.transaction_id ??
                  previous.transactionId,
                cashfreeOrderId:
                  res.payment?.cashfree_order_id ??
                  previous.cashfreeOrderId,
                cashfreeCfOrderId:
                  res.payment?.cashfree_cf_order_id ??
                  previous.cashfreeCfOrderId,
                cashfreePaymentSessionId:
                  res.payment?.cashfree_payment_session_id ??
                  previous.cashfreePaymentSessionId,
                cashfreePaymentId:
                  res.payment?.cashfree_payment_id ??
                  previous.cashfreePaymentId,
              }
              : previous
          );
        }

        if (normalizedStatus === 'SUCCESSFUL') {
          goToReceipt();
        }
      } catch {
        /*
         * Temporary network failures should not mark the payment
         * as failed. Continue polling.
         */
      }
    };

    checkPaymentStatus();

    const intervalId = window.setInterval(
      checkPaymentStatus,
      3000
    );

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    payment?.id,
    paymentStatus,
    normalizePaymentStatus,
    goToReceipt,
  ]);

  /*
   * Validate Indian mobile number before creating the Cashfree order.
   */
  const validatePhone = React.useCallback(() => {
    const normalizedPhone = phone.trim();

    if (!normalizedPhone) {
      setPhoneError('Enter your mobile number.');
      return false;
    }

    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      setPhoneError(
        'Enter a valid 10-digit Indian mobile number.'
      );
      return false;
    }

    setPhoneError(null);
    return true;
  }, [phone]);

  /*
   * Create Cafe OS payment + Cashfree order.
   *
   * This does NOT mark the payment successful.
   */
  const initPayment = React.useCallback(async () => {
    const curToken = sessionTokenRef.current;
    const curBill = billRef.current;

    if (!curToken || !curBill || !session?.tableId) {
      return;
    }

    if (initializing || initStage !== 'idle') {
      return;
    }

    if (!validatePhone()) {
      return;
    }

    setInitializing(true);
    setInitError(null);
    setCheckoutError(null);
    setInitStage('initiating');

    try {
      let activeBill = curBill;

      /*
       * Finalize the bill if it does not exist yet.
       */
      if (!activeBill.bill) {
        setInitStage('finalizing');

        const finalizeRes = await post<{
          success: boolean;
          message: string;
        }>(
          `/api/billing/session/${encodeURIComponent(
            curToken
          )}/finalize`,
          {}
        );

        if (!finalizeRes.success) {
          setInitError(
            finalizeRes.message ??
            'Could not finalize bill.'
          );
          return;
        }

        await refetchBill();

        const refreshedBill = billRef.current;

        if (!refreshedBill?.bill) {
          setInitError(
            'Bill could not be finalized.'
          );
          return;
        }

        activeBill = refreshedBill;
      }

      /*
       * Create the local Cafe OS payment and Cashfree order.
       */
      setInitStage('initiating');

      const res = await post<InitiatePaymentResponse>(
        `/api/payment/session/${encodeURIComponent(
          curToken
        )}`,
        {
          method: 'UPI',
          customerPhone: phone.trim(),
        }
      );

      if (!res.success || !res.payment) {
        setInitError(
          res.message ??
          'Could not initiate payment.'
        );
        return;
      }

      const normalizedPayment: PaymentInfo = {
        id: res.payment.id,

        transactionId:
          res.payment.transaction_id ??
          undefined,

        status: res.payment.status,

        amount: Number(res.payment.amount),

        cashfreeOrderId:
          res.payment.cashfree_order_id ??
          res.cashfree?.orderId ??
          null,

        cashfreeCfOrderId:
          res.payment.cashfree_cf_order_id ??
          res.cashfree?.cfOrderId ??
          null,

        cashfreePaymentSessionId:
          res.payment
            .cashfree_payment_session_id ??
          res.cashfree?.paymentSessionId ??
          null,

        cashfreePaymentId:
          res.payment.cashfree_payment_id ??
          null,
      };

      setPayment(normalizedPayment);

      paymentIdRef.current = normalizedPayment.id;

      setPaymentStatus(
        normalizePaymentStatus(
          normalizedPayment.status
        )
      );

      /*
       * Keep activeBill referenced so the compiler knows the
       * finalized bill path was intentionally handled.
       */
      void activeBill;
    } catch (err: unknown) {
      setInitError(
        err instanceof Error
          ? err.message
          : 'Network error while preparing payment.'
      );
    } finally {
      setInitializing(false);
      setInitStage('idle');
    }
  }, [
    session?.tableId,
    initializing,
    initStage,
    phone,
    validatePhone,
    refetchBill,
    normalizePaymentStatus,
  ]);

  /*
   * Open Cashfree hosted checkout.
   *
   * Cashfree receives the paymentSessionId generated by our backend.
   */
  const handleOpenCashfree = React.useCallback(async () => {
    setCheckoutError(null);

    if (!validatePhone()) {
      return;
    }

    /*
     * If payment does not exist yet, create it first.
     */
    if (!payment) {
      await initPayment();
      return;
    }

    const paymentSessionId =
      payment.cashfreePaymentSessionId;

    if (!paymentSessionId) {
      setCheckoutError(
        'Cashfree payment session is not available. Please try again.'
      );
      return;
    }

    if (!cashfreeReady || !cashfreeRef.current) {
      setCheckoutError(
        'Cashfree Checkout is still loading. Please try again in a moment.'
      );
      return;
    }

    if (paymentStatus === 'SUCCESSFUL') {
      goToReceipt();
      return;
    }

    setCheckoutOpening(true);

    try {
      const result =
        await cashfreeRef.current.checkout({
          paymentSessionId,
          redirectTarget: '_modal',
        });

      /*
       * Cashfree's browser result is NOT treated as authoritative.
       *
       * We simply keep polling Cafe OS backend.
       */
      if (result?.error) {
        setCheckoutError(
          result.error.message ??
          'Cashfree Checkout reported an error. Please check the payment status.'
        );
      }

      /*
       * Even if paymentDetails exists, do not mark payment
       * successful here. The backend status endpoint remains
       * authoritative.
       */
    } catch (err: unknown) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'Could not open Cashfree Checkout.'
      );
    } finally {
      setCheckoutOpening(false);
    }
  }, [
    payment,
    paymentStatus,
    cashfreeReady,
    validatePhone,
    initPayment,
    goToReceipt,
  ]);

  /*
   * If the session is still loading.
   */
  if (sessionLoading || billLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingState message="Loading payment…" />
      </div>
    );
  }

  /*
   * No active session.
   */
  if (!session || session.status !== 'ACTIVE') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <EmptyState
          icon={undefined}
          title="Payment not available"
          message="Your dining session is not active."
        />
      </div>
    );
  }

  /*
   * Bill loading error.
   */
  if (billError) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">
            Could not load bill
          </p>

          <p className="type-caption text-muted mt-1">
            {billError}
          </p>
        </div>
      </div>
    );
  }

  /*
   * No bill yet.
   */
  if (!bill || !bill.bill) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <EmptyState
          icon={undefined}
          title="No bill to pay"
          message="Your bill is not ready yet."
        />
      </div>
    );
  }

  /*
   * Bill/payment preparation in progress.
   */
  if (initializing) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingState
          message={
            initStage === 'finalizing'
              ? 'Finalizing your bill…'
              : 'Preparing secure payment…'
          }
        />
      </div>
    );
  }

  /*
   * Payment initialization failed.
   */
  if (initError) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">
            Payment setup failed
          </p>

          <p className="type-caption text-muted mt-1">
            {initError}
          </p>

          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => {
              setInitError(null);
              setInitStage('idle');
            }}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const isPaid =
    paymentStatus === 'SUCCESSFUL';

  const isPending =
    paymentStatus === 'PENDING' ||
    paymentStatus === 'INITIATED' ||
    !paymentStatus;

  const isFailed =
    paymentStatus === 'FAILED';

  const isCancelled =
    paymentStatus === 'CANCELLED';

  const canStartPayment =
    !payment &&
    !initializing &&
    !checkoutOpening;

  const canOpenCheckout =
    !!payment &&
    !!payment.cashfreePaymentSessionId &&
    !isPaid &&
    !checkoutOpening &&
    !initializing;

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <PageHeader
        title="Payment"
        subtitle="Complete your payment securely with Cashfree."
      />

      {checkoutError && (
        <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">
            Payment issue
          </p>

          <p className="type-caption text-muted mt-1">
            {checkoutError}
          </p>
        </div>
      )}

      {isFailed && (
        <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">
            Payment failed
          </p>

          <p className="type-caption text-muted mt-1">
            The payment was not completed. You can try again.
          </p>
        </div>
      )}

      {isCancelled && (
        <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-center">
          <p className="type-body font-medium text-destructive">
            Payment cancelled
          </p>

          <p className="type-caption text-muted mt-1">
            The payment was cancelled. You can try again.
          </p>
        </div>
      )}

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">
            Bill {bill.bill.billNumber} ·{' '}
            {formatINR(bill.total)}
          </CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex justify-between">
              <span className="type-body">
                Amount
              </span>

              <span className="type-body font-semibold">
                {formatINR(
                  payment?.amount ??
                  Number(bill.total)
                )}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="type-body">
                Status
              </span>

              <span className="type-body font-semibold">
                {isPaid
                  ? 'Paid'
                  : isPending
                    ? 'Pending'
                    : isFailed
                      ? 'Failed'
                      : isCancelled
                        ? 'Cancelled'
                        : paymentStatus ??
                        'Not started'}
              </span>
            </div>

            {payment?.transactionId && (
              <div className="flex justify-between gap-4">
                <span className="type-body">
                  Transaction ID
                </span>

                <span className="type-caption max-w-[220px] break-all text-right font-mono">
                  {payment.transactionId}
                </span>
              </div>
            )}

            {payment?.cashfreeOrderId && (
              <div className="flex justify-between gap-4">
                <span className="type-body">
                  Payment order
                </span>

                <span className="type-caption max-w-[220px] break-all text-right font-mono">
                  {payment.cashfreeOrderId}
                </span>
              </div>
            )}
          </div>

          {!payment && (
            <div className="flex flex-col gap-3 border-t border-dashed pt-4">
              <div>
                <p className="type-body font-medium">
                  Mobile number
                </p>

                <p className="type-caption text-muted mt-1">
                  Cashfree uses this number for the payment order.
                </p>
              </div>

              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                maxLength={10}
                value={phone}
                onChange={(event) => {
                  const value =
                    event.target.value.replace(
                      /\D/g,
                      ''
                    );

                  setPhone(value);

                  if (phoneError) {
                    setPhoneError(null);
                  }
                }}
                placeholder="Enter 10-digit mobile number"
                className="w-full rounded-xl border border-border bg-background px-4 py-3 outline-none focus:ring-2 focus:ring-primary"
              />

              {phoneError && (
                <p className="type-caption text-destructive">
                  {phoneError}
                </p>
              )}
            </div>
          )}

          {payment && (
            <div className="flex flex-col gap-3 border-t border-dashed pt-4">
              <p className="type-body font-medium">
                Secure UPI payment
              </p>

              <p className="type-caption text-muted">
                Cashfree Checkout will open with the
                available UPI payment options, including
                QR-based payment where enabled for your
                account.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3">
            {!isPaid && !payment && (
              <>
                <Button
                  onClick={initPayment}
                  disabled={!canStartPayment}
                >
                  {cashfreeReady
                    ? 'Continue to Payment'
                    : 'Preparing Secure Payment…'}
                </Button>

                {!cashfreeReady && (
                  <p className="type-caption text-muted text-center">
                    Loading secure payment gateway…
                  </p>
                )}
              </>
            )}

            {!isPaid && payment && (
              <Button
                onClick={handleOpenCashfree}
                disabled={!canOpenCheckout}
              >
                {checkoutOpening
                  ? 'Opening Payment…'
                  : 'Pay with UPI'}
              </Button>
            )}

            {isPaid && (
              <Button
                onClick={() =>
                  navigate(
                    '/customer/receipt',
                    { replace: true }
                  )
                }
              >
                View receipt
              </Button>
            )}
          </div>

          {isPending && payment && (
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="type-caption text-muted text-center">
                Complete the payment in Cashfree Checkout.
                We will automatically verify the payment
                with the Cafe OS backend.
              </p>
            </div>
          )}

          {isPaid && (
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="type-caption text-center">
                Payment successful. Your orders are being
                prepared.
              </p>
            </div>
          )}

          {!payment && (
            <p className="type-caption text-muted text-center">
              Your payment will be securely processed by
              Cashfree. Cafe OS will only mark the bill paid
              after the backend receives a verified successful
              payment status.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}