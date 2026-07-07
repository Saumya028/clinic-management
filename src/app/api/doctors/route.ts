import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

// GET /api/doctors — list available doctors (for booking dropdowns)
export async function GET() {
  try {
    const supabase = createAdminClient();

    const { data: doctors, error } = await supabase
      .from('doctors')
      .select(`
        id, specialization, qualification, experience_years, consultation_fee,
        is_available, slot_duration_minutes, working_hours,
        users!inner ( id, full_name, email, avatar_url, phone )
      `)
      .eq('is_available', true)
      .order('users(full_name)', { ascending: true });

    if (error) throw error;

    return NextResponse.json({ success: true, data: doctors });
  } catch (err) {
    console.error('GET /api/doctors error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch doctors' },
      { status: 500 }
    );
  }
}
