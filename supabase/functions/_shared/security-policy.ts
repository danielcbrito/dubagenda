/** Rules shared by request guards and their tests. No environment or network access. */
export function isOwnedRecord(actorId: string, ownerId: unknown): boolean {
  return !!actorId && typeof ownerId === 'string' && actorId === ownerId;
}

export function isBoundCheckout(actorId: string, checkoutOwner: unknown, recordOwner: unknown): boolean {
  return isOwnedRecord(actorId, checkoutOwner) && isOwnedRecord(actorId, recordOwner);
}

/** A plan may only be charged to a professional of the shop that sells it. */
export function isSameShop(planShopId: unknown, barberShopId: unknown): boolean {
  return typeof planShopId === 'string' && planShopId.length > 0 && planShopId === barberShopId;
}

export function isInternalCredential(provided: string | null, expected: string | undefined): boolean {
  return !!expected && !!provided && provided === expected;
}

export function trustedReturnOrigin(): string {
  return 'https://dubagenda.lovable.app';
}