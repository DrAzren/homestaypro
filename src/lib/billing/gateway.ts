import type { PlanId } from "../types";

/**
 * Payment-gateway integration point for subscriptions.
 *
 * No gateway is connected in this build. Until one is, the app must never
 * report a payment as successful or change a plan from the browser:
 *   • `businesses.plan` is not writable by signed-in users (column grant in
 *     supabase/migrations/0001_init.sql). Only the billing backend, using the
 *     service-role key on the server, may change it.
 *   • POST /api/billing/checkout answers 501 "not_configured".
 *
 * Connecting a provider (e.g. Billplz, toyyibPay, Stripe, FPX via iPay88):
 *   1. Implement `BillingGateway` for the provider in this folder.
 *   2. Return it from `getGateway()` when its server-side keys are present.
 *   3. In the checkout route: authenticate the user, confirm they own the
 *      business, call `createCheckout`, and return the provider's hosted
 *      payment URL. The browser redirects there; card or FPX details never
 *      touch HomestayPro.
 *   4. Add a webhook route that verifies the provider's signature and only
 *      then, with the service-role client, updates `businesses.plan` and
 *      inserts the `invoices` row. The webhook — not the redirect back to
 *      the app — is the proof of payment.
 */
export interface CheckoutRequest {
  businessId: string;
  plan: Exclude<PlanId, "free">;
  /** Where the provider sends the customer afterwards. Informational only. */
  returnUrl: string;
  customerEmail: string;
}

export interface CheckoutSession {
  /** Hosted payment page of the provider. */
  url: string;
  providerReference: string;
}

export interface VerifiedPayment {
  businessId: string;
  plan: PlanId;
  amount: number;
  providerReference: string;
  paidAt: string;
}

export interface BillingGateway {
  id: string;
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;
  /** Verify a webhook call's signature and return the payment it proves, or null. */
  verifyWebhook(headers: Headers, rawBody: string): Promise<VerifiedPayment | null>;
}

/** The configured gateway, or null while none is connected. Server-side only. */
export function getGateway(): BillingGateway | null {
  return null;
}
