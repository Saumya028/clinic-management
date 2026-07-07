import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from './jwt';
import type { AuthUser, JWTPayload } from '@/types';

/**
 * Middleware to protect API routes.
 * Verifies the access token from cookies and attaches the user to the request.
 * 
 * Usage in route handlers:
 * ```ts
 * import { withAuth, withRole } from '@/lib/auth/middleware';
 * 
 * export async function GET(req: NextRequest) {
 *   const authResult = await withAuth(req);
 *   if (authResult instanceof NextResponse) return authResult;
 *   const user = authResult;
 *   // ... use user
 * }
 * ```
 */
export async function withAuth(
  req: NextRequest
): Promise<AuthUser | NextResponse> {
  const token = req.cookies.get('hfc_access_token')?.value;

  if (!token) {
    return NextResponse.json(
      { success: false, error: 'Authentication required' },
      { status: 401 }
    );
  }

  const payload = await verifyToken(token);

  if (!payload) {
    return NextResponse.json(
      { success: false, error: 'Invalid or expired token' },
      { status: 401 }
    );
  }

  return payloadToUser(payload);
}

/**
 * Middleware to enforce role-based access control.
 * Pass allowed roles; returns 403 if user's role doesn't match.
 *
 * Usage:
 * ```ts
 * const authResult = await withRole(req, ['doctor', 'admin']);
 * if (authResult instanceof NextResponse) return authResult;
 * const user = authResult;
 * ```
 */
export async function withRole(
  req: NextRequest,
  allowedRoles: string[]
): Promise<AuthUser | NextResponse> {
  const result = await withAuth(req);

  if (result instanceof NextResponse) {
    return result;
  }

  if (!allowedRoles.includes(result.role)) {
    return NextResponse.json(
      { success: false, error: 'Insufficient permissions' },
      { status: 403 }
    );
  }

  return result;
}

function payloadToUser(payload: JWTPayload): AuthUser {
  return {
    id: payload.sub,
    email: payload.email,
    full_name: payload.name,
    role: payload.role as AuthUser['role'],
    avatar_url: null,
    doctor_id: payload.doctor_id,
  };
}
