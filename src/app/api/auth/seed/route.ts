import { NextResponse } from 'next/server';
import { hash } from 'bcryptjs';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * POST /api/auth/seed
 * 
 * Creates demo users for development/testing.
 * This endpoint should be disabled in production.
 * 
 * Creates:
 * - Doctor: doctor@healthfirst.com / password123
 * - Receptionist: reception@healthfirst.com / password123
 */
export async function POST() {
  // Block in production
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { success: false, error: 'Seed endpoint is disabled in production' },
      { status: 403 }
    );
  }

  const supabase = createAdminClient();

  try {
    const passwordHash = await hash('password123', 12);

    // Create doctor user
    const { data: doctorUser, error: doctorError } = await supabase
      .from('users')
      .upsert(
        {
          email: 'doctor@healthfirst.com',
          password_hash: passwordHash,
          full_name: 'Dr. Arjun Mehta',
          phone: '+919876543210',
          role: 'doctor',
          is_active: true,
        },
        { onConflict: 'email' }
      )
      .select('id')
      .single();

    if (doctorError) {
      console.error('Error creating doctor user:', doctorError);
      return NextResponse.json(
        { success: false, error: 'Failed to create doctor user', details: doctorError.message },
        { status: 500 }
      );
    }

    // Create doctor profile
    if (doctorUser) {
      const { error: profileError } = await supabase
        .from('doctors')
        .upsert(
          {
            user_id: doctorUser.id,
            specialization: 'General Medicine',
            qualification: 'MBBS, MD',
            license_number: 'MCI-12345',
            experience_years: 10,
            consultation_fee: 500,
            bio: 'Experienced general physician with a focus on preventive healthcare.',
            is_available: true,
            slot_duration_minutes: 15,
          },
          { onConflict: 'user_id' }
        );

      if (profileError) {
        console.error('Error creating doctor profile:', profileError);
      }
    }

    // Create receptionist user
    const { error: receptionError } = await supabase
      .from('users')
      .upsert(
        {
          email: 'reception@healthfirst.com',
          password_hash: passwordHash,
          full_name: 'Priya Sharma',
          phone: '+919876543211',
          role: 'receptionist',
          is_active: true,
        },
        { onConflict: 'email' }
      )
      .select('id')
      .single();

    if (receptionError) {
      console.error('Error creating receptionist user:', receptionError);
      return NextResponse.json(
        { success: false, error: 'Failed to create receptionist user', details: receptionError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Seed data created successfully',
      data: {
        doctor: {
          email: 'doctor@healthfirst.com',
          password: 'password123',
          role: 'doctor',
        },
        receptionist: {
          email: 'reception@healthfirst.com',
          password: 'password123',
          role: 'receptionist',
        },
      },
    });
  } catch (err) {
    console.error('Seed error:', err);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
