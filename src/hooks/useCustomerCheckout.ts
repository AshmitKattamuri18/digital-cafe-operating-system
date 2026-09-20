import * as React from 'react';
import { post } from '../lib/api';
import { useCustomerSession } from './useCustomerSession';

// --- types ---------------------------------------------------------------

/** Shape returned by POST /api/billing/session/:token/finalize */
export interface FinalizeResponse {
  success: boolean;
  message: string;
  bill: {
    id: string;
    billNumber: string;
    subtotal: number;
    gst: number;
    total: number;
    status: string;
    generatedAt: string;
    orderCount: number;
    orders: Array<{
      id: string;
      orderNumber: string;
      status: string;
      itemCount: number;
      subtotal: number;
      gst: number;
      total: number;
      items: Array<{
        id: string;
        orderItemId: string;
        menuItemId: string | null;
        name: string;
        isVeg: boolean | null;
        quantity: number;
        unitPrice: number;
        itemTotal: number;
        notes: string | undefined;
      }>;
    }>;
  } | null;
}

/** Shape returned by POST /api/payments/session/:token (initiate) */
export interface InitiatePaymentResponse {
  success: boolean;
  message: string;
  payment: {
    paymentId: string;
    billId: string;
    amount: number;
    method: string;
    status: string;
    providerReference: string | null;
    initiatedAt: string;
  } | null;
}

/** Shape returned by POST /api/payments/session/:token/verify */
export interface VerifyPaymentResponse {
  success: boolean;
  message: string;
  payment: {
    paymentId: string;
    billId: string;
    amount: number;
    status: string;
    transactionId: string;
    completedAt: string;
    tableNumber: number | null;
    sessionToken: string;
  } | null;
}

// --- hook ---------------------------------------------------------------

/**
 * Handles customer checkout flow: ensures the bill is finalized, then
 * provides the finalized bill data for the payment page.
 *
 * The bill finalization is idempotent — if the bill is already finalized,
 * no additional finalize call is made.
 */
export function useCustomerCheckout() {
  const { session } = useCustomerSession();
  const sessionToken = session?.sessionToken;
  const [finalizing, setFinalizing] = React.useState(false);
  const [finalizeError, setFinalizeError] = React.useState<string | null>(null);
  const [justFinalized, setJustFinalized] = React.useState(false);

  const finalizeBill = React.useCallback(async () => {
    if (!sessionToken) {
      setFinalizeError('No active session.');
      return null;
    }

    setFinalizing(true);
    setFinalizeError(null);

    try {
      const res = await post<FinalizeResponse>(
        `/api/billing/session/${encodeURIComponent(sessionToken)}/finalize`,
        {} // no body required — backend derives everything from DB
      );

      if (res.success && res.bill) {
        setJustFinalized(true);
        return res.bill;
      }

      setFinalizeError(res.message ?? 'Could not finalize bill.');
      return null;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Network error while finalizing bill.';
      setFinalizeError(message);
      return null;
    } finally {
      setFinalizing(false);
    }
  }, [sessionToken]);

  return {
    finalizing,
    finalizeError,
    justFinalized,
    finalizeBill,
  };
}
