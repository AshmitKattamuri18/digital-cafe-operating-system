declare module '@cashfreepayments/cashfree-js' {
  export interface CashfreeCheckoutOptions {
    paymentSessionId: string;
    redirectTarget?: '_modal' | '_self' | '_blank' | string;
  }

  export interface CashfreeCheckoutResult {
    error?: {
      code?: string;
      message?: string;
      type?: string;
    };
    redirect?: boolean;
    paymentDetails?: unknown;
  }

  export interface CashfreeInstance {
    checkout(
      options: CashfreeCheckoutOptions
    ): Promise<CashfreeCheckoutResult | undefined>;
  }

  export function load(options: {
    mode: 'sandbox' | 'production';
  }): Promise<CashfreeInstance>;
}
