import { describe, it, expect } from 'vitest';
import { isOwnedRecord, isBoundCheckout, isInternalCredential, isSameShop, trustedReturnOrigin } from '../../supabase/functions/_shared/security-policy';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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

describe('plan charge receiver', () => {
  it('charges a plan only to a professional of the shop that sells it', () => {
    expect(isSameShop('shop-a', 'shop-a')).toBe(true);
    expect(isSameShop('shop-a', 'shop-b')).toBe(false);
    expect(isSameShop(null, null)).toBe(false);
    expect(isSameShop('', '')).toBe(false);
  });
});

describe('support assistant tools', () => {
  const source = readFileSync(resolve(__dirname, '../../supabase/functions/ai-support-chat/index.ts'), 'utf8');
  const toolNames = [...source.matchAll(/^      name: "([a-z_]+)"/gm)].map((match) => match[1]);

  it('offers no free-form database reading, writing or SQL', () => {
    expect(toolNames.length).toBeGreaterThan(0);
    for (const banned of ['consultar_tabela', 'atualizar_dados', 'executar_sql', 'listar_estrutura_banco']) {
      expect(toolNames).not.toContain(banned);
    }
    expect(source).not.toMatch(/\.unsafe\(/);
  });
  it('runs every tool for the signed-in customer and answers visitors without the assistant', () => {
    expect(source).toContain("user_id: actor.id");
    expect(source).toContain("requiresLogin: true");
    expect(source).toContain(".eq('id', conversationId).eq('user_id', user.id)");
  });
});
