import { describe, it, expect } from 'vitest';
import { isOwnedRecord, isBoundCheckout, isInternalCredential, trustedReturnOrigin } from '../../supabase/functions/_shared/security-policy';
import { verifiedDebtPayment } from '../../supabase/functions/_shared/cancellation-fee';

describe('security request rules', () => {
  it('rejects another customer’s record', () => {
    expect(isOwnedRecord('alice', 'bob')).toBe(false);
    expect(isOwnedRecord('alice', 'alice')).toBe(true);
    expect(isOwnedRecord('', '')).toBe(false);
  });
  it('requires both the paid checkout and its record to belong to the caller', () => {
    expect(isBoundCheckout('alice', 'bob', 'alice')).toBe(false);
    expect(isBoundCheckout('alice', 'alice', 'bob')).toBe(false);
    expect(isBoundCheckout('alice', 'alice', 'alice')).toBe(true);
  });
  it('never accepts an unset internal credential or a publishable token', () => {
    expect(isInternalCredential('publishable', undefined)).toBe(false);
    expect(isInternalCredential('publishable', 'server-secret')).toBe(false);
    expect(isInternalCredential(null, 'server-secret')).toBe(false);
    expect(isInternalCredential('server-secret', 'server-secret')).toBe(true);
  });
  it('uses the app’s return address, never a caller-selected destination', () => {
    expect(trustedReturnOrigin()).toBe('https://dubagenda.lovable.app');
  });
  it('accepts payment only when the provider confirms the exact charge and value', () => {
    expect(verifiedDebtPayment({ correlationID: 'charge-a', value: 6000, status: 'COMPLETED' }, 'charge-a', 6000)).toBe(true);
    expect(verifiedDebtPayment({ correlationID: 'charge-a', value: 6000, status: 'ACTIVE' }, 'charge-a', 6000)).toBe(false);
    expect(verifiedDebtPayment({ correlationID: 'other', value: 6000, status: 'COMPLETED' }, 'charge-a', 6000)).toBe(false);
    expect(verifiedDebtPayment({ correlationID: 'charge-a', value: 1, status: 'COMPLETED' }, 'charge-a', 6000)).toBe(false);
  });
});