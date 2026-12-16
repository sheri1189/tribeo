import { supabase } from '@/lib/supabase';

export type Product = 'season_pass' | 'plus_monthly';
export type Price = { product: Product; currency: string; amount_cents: number };
export type Entitlements = { plus: boolean; season_id: string | null; season_pass: boolean; pass_required: boolean; mock: boolean };

export interface PaymentProvider {
  purchase(product: Product, seasonId?: string): Promise<void>;
}

/** Sandbox: the database grants the entitlement, and only while `app_config.payments_mock` is on. */
export const mockProvider: PaymentProvider = {
  async purchase(product, seasonId) {
    const { error } = await supabase.rpc('mock_purchase', { p_product: product, p_season: seasonId });
    if (error) throw new Error(error.message);
  },
};

/**
 * RevenueCat (Circle Plus) and hosted checkout (Season Pass) plug in here once configured. Real purchases are granted
 * by provider webhooks, never by the app.
 */
export function paymentProvider(mock: boolean): PaymentProvider {
  if (mock) return mockProvider;
  return { purchase: () => Promise.reject(new Error('purchases_unavailable')) };
}

export const formatPrice = (p: Pick<Price, 'currency' | 'amount_cents'>, locale?: string) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: p.currency }).format(p.amount_cents / 100);
