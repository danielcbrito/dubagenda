import { describe, it, expect } from 'vitest';
import { secureOtp } from '../../supabase/functions/_shared/otp-security';

describe('cryptographic signup OTP', () => {
  it('keeps six digits at both boundaries', () => {
    expect(secureOtp((b) => { b[0] = 0; return b; })).toBe('100000');
    expect(secureOtp((b) => { b[0] = 899_999; return b; })).toBe('999999');
  });
  it('rejects biased values before using the next random value', () => {
    let calls = 0;
    const code = secureOtp((b) => { b[0] = calls++ === 0 ? 0xffff_ffff : 123; return b; });
    expect(code).toBe('100123');
    expect(calls).toBe(2);
  });
});