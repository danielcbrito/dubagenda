/** Rules shared by request guards and their tests. No environment or network access. */
export function isOwnedRecord(actorId: string, ownerId: unknown): boolean {
  return !!actorId && typeof ownerId === 'string' && actorId === ownerId;
}

export function isBoundCheckout(actorId: string, checkoutOwner: unknown, recordOwner: unknown): boolean {
  return isOwnedRecord(actorId, checkoutOwner) && isOwnedRecord(actorId, recordOwner);
}

export function isInternalCredential(provided: string | null, expected: string | undefined): boolean {
  return !!expected && !!provided && provided === expected;
}

export function trustedReturnOrigin(): string {
  return 'https://dubagenda.lovable.app';
}