import { cookies } from 'next/headers';
import { signAccessToken, signRefreshToken, verifyToken, verifyRefreshToken } from './jwt';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AuthUser, JWTPayload } from '@/types';

const ACCESS_TOKEN_COOKIE = 'hfc_access_token';
const REFRESH_TOKEN_COOKIE = 'hfc_refresh_token';

// Cookie options for security
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

/**
 * Create a new session: sets access + refresh tokens as HttpOnly cookies.
 */
export async function createSession(user: {
  id: string;
  email: string;
  role: string;
  full_name: string;
  doctor_id?: string;
}): Promise<void> {
  const accessToken = await signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.full_name,
    doctor_id: user.doctor_id,
  });

  const refreshToken = await signRefreshToken(user.id);

  const cookieStore = await cookies();

  cookieStore.set(ACCESS_TOKEN_COOKIE, accessToken, {
    ...COOKIE_OPTIONS,
    maxAge: 8 * 60 * 60, // 8 hours
  });

  cookieStore.set(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60, // 7 days
  });
}

/**
 * Get the current authenticated user from the session cookies.
 * Attempts to refresh the access token if expired but refresh token is valid.
 * Returns null if not authenticated.
 */
export async function getSession(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;

  if (accessToken) {
    const payload = await verifyToken(accessToken);
    if (payload) {
      return payloadToAuthUser(payload);
    }
  }

  // Access token missing or expired — try refresh
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refreshToken) return null;

  const userId = await verifyRefreshToken(refreshToken);
  if (!userId) return null;

  // Fetch fresh user data and create new session
  const user = await fetchUserById(userId);
  if (!user) return null;

  await createSession(user);
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    role: user.role as AuthUser['role'],
    avatar_url: user.avatar_url,
    doctor_id: user.doctor_id,
  };
}

/**
 * Destroy the current session by clearing cookies.
 */
export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_TOKEN_COOKIE);
  cookieStore.delete(REFRESH_TOKEN_COOKIE);
}

/**
 * Convert a JWT payload to an AuthUser object.
 */
function payloadToAuthUser(payload: JWTPayload): AuthUser {
  return {
    id: payload.sub,
    email: payload.email,
    full_name: payload.name,
    role: payload.role as AuthUser['role'],
    avatar_url: null,
    doctor_id: payload.doctor_id,
  };
}

/**
 * Fetch a user by ID from the database (used during token refresh).
 */
async function fetchUserById(userId: string) {
  const supabase = createAdminClient();

  const { data: user } = await supabase
    .from('users')
    .select('id, email, full_name, role, avatar_url, is_active')
    .eq('id', userId)
    .eq('is_active', true)
    .single();

  if (!user) return null;

  // If the user is a doctor, fetch their doctor_id
  let doctor_id: string | undefined;
  if (user.role === 'doctor') {
    const { data: doctor } = await supabase
      .from('doctors')
      .select('id')
      .eq('user_id', userId)
      .single();
    doctor_id = doctor?.id;
  }

  return { ...user, doctor_id };
}
