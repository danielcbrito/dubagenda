export type BookingPixProvider = 'mercadopago' | 'woovi';

/** Never fall back to the platform or to a different provider's account. */
export function selectBookingPixProvider(
  account: { status: string; provider: string } | null,
  hasMercadoPagoToken: boolean,
  hasWooviCredential: boolean,
): BookingPixProvider | null {
  if (account?.status !== 'approved') return null;
  if (account.provider === 'mercadopago' && hasMercadoPagoToken) return 'mercadopago';
  if (account.provider === 'woovi' && hasWooviCredential) return 'woovi';
  return null;
}

export class BookingPixAccountError extends Error {
  readonly code = 'BARBER_PIX_ACCOUNT_UNAVAILABLE';
}
/** Titular da conta principal Woovi da plataforma: para ele, a credencial principal é a própria conta. */
export const MAIN_WOOVI_ACCOUNT_BARBER_ID = '767c51a7-7323-4933-8fc5-9a666f6baa7c';

/**
 * Credencial Woovi do recebedor. A credencial própria sempre vence; a principal só é
 * devolvida ao titular dela, nunca a outro profissional (sem fallback para terceiros).
 */
export function resolveWooviCredential(
  barberId: string,
  ownCredential: string | null | undefined,
  mainCredential: string | null | undefined,
): string | null {
  const own = ownCredential?.trim();
  if (own) return own;
  if (barberId !== MAIN_WOOVI_ACCOUNT_BARBER_ID) return null;
  return mainCredential?.trim() || null;
}
