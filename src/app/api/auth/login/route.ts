import { NextRequest, NextResponse } from 'next/server';
import { compare } from 'bcryptjs';
import { createAdminClient } from '@/lib/supabase/admin';
import { createSession } from '@/lib/auth/session';
import { loginSchema } from '@/lib/validators/auth';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Validate input
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;

    // Fetch user by email
    const supabase = createAdminClient();
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, password_hash, full_name, role, avatar_url, is_active')
      .eq('email', email.toLowerCase())
      .single();

    if (error || !user) {
      return NextResponse.json(
        { success: false, error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    // Check if user is active
    if (!user.is_active) {
      return NextResponse.json(
        { success: false, error: 'Account has been deactivated' },
        { status: 403 }
      );
    }

    // Verify password
    const isValidPassword = await compare(password, user.password_hash);
    if (!isValidPassword) {
      return NextResponse.json(
        { success: false, error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    // If user is a doctor, fetch their doctor_id
    let doctor_id: string | undefined;
    if (user.role === 'doctor') {
      const { data: doctor } = await supabase
        .from('doctors')
        .select('id')
        .eq('user_id', user.id)
        .single();
      doctor_id = doctor?.id;
    }

    // Create session (sets HttpOnly cookies)
    await createSession({
      id: user.id,
      email: user.email,
      role: user.role,
      full_name: user.full_name,
      doctor_id,
    });

    // Update last login timestamp
    await supabase
      .from('users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', user.id);

    // Log the login in audit_logs
    await supabase.from('audit_logs').insert({
      user_id: user.id,
      action: 'auth.login',
      entity_type: 'user',
      entity_id: user.id,
      new_data: { email: user.email, role: user.role },
      ip_address: req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip'),
      user_agent: req.headers.get('user-agent'),
    });

    return NextResponse.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        avatar_url: user.avatar_url,
        doctor_id,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
