/** Unbiased six-digit OTP, generated only from the platform's cryptographic source. */
export function secureOtp(random: (target: Uint32Array<ArrayBuffer>) => Uint32Array<ArrayBuffer> = (target) => crypto.getRandomValues(target)): string {
  const range = 900_000;
  const limit = Math.floor(0x1_0000_0000 / range) * range;
  const buffer = new Uint32Array(1);
  do { random(buffer); } while (buffer[0]! >= limit);
  return String(100_000 + buffer[0]! % range);
}