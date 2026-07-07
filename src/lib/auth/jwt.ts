import { SignJWT, jwtVerify, type JWTPayload as JoseJWTPayload } from 'jose';
import type { JWTPayload } from '@/types';

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'fallback-secret-change-in-production'
);
const JWT_ISSUER = process.env.JWT_ISSUER || 'healthfirst-clinic';
const JWT_EXPIRY = process.env.JWT_EXPIRY || '8h';
const JWT_REFRESH_EXPIRY = process.env.JWT_REFRESH_EXPIRY || '7d';

/**
 * Sign a new access token.
 * Contains user identity and role — used for all authenticated API calls.
 */
export async function signAccessToken(payload: {
  sub: string;
  email: string;
  role: string;
  name: string;
  doctor_id?: string;
}): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer(JWT_ISSUER)
    .setExpirationTime(JWT_EXPIRY)
    .sign(JWT_SECRET);
}

/**
 * Sign a refresh token (longer-lived, used only to rotate access tokens).
 */
export async function signRefreshToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId, type: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer(JWT_ISSUER)
    .setExpirationTime(JWT_REFRESH_EXPIRY)
    .sign(JWT_SECRET);
}

/**
 * Verify and decode a JWT token.
 * Returns the payload if valid, null if expired/invalid.
 */
export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET, {
      issuer: JWT_ISSUER,
    });
    return payload as unknown as JWTPayload;
  } catch {
    return null;
  }
}

/**
 * Verify a refresh token specifically.
 * Returns the user ID if valid.
 */
export async function verifyRefreshToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET, {
      issuer: JWT_ISSUER,
    });

    if ((payload as JoseJWTPayload & { type?: string }).type !== 'refresh') {
      return null;
    }

    return payload.sub || null;
  } catch {
    return null;
  }
}
