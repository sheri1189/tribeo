import { formatPrice, paymentProvider } from '@/features/payments/provider';

describe('payments', () => {
  it('formats prices from minor units', () => {
    expect(formatPrice({ currency: 'USD', amount_cents: 1499 }, 'en-US')).toBe('$14.99');
  });
  it('cannot purchase when no real provider is configured', async () => {
    await expect(paymentProvider(false).purchase('plus_monthly')).rejects.toThrow('purchases_unavailable');
  });
});
