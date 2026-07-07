import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const supabase = createAdminClient();
    const today = new Date().toISOString().split('T')[0];

    const userId = req.headers.get('x-user-id');
    const userRole = req.headers.get('x-user-role');

    // Get doctor_id if role is doctor
    let doctorId: string | null = null;
    if (userRole === 'doctor' && userId) {
      const { data: doctor } = await supabase
        .from('doctors')
        .select('id')
        .eq('user_id', userId)
        .single();
      doctorId = doctor?.id ?? null;
    }

    // Build base appointment query for today
    let apptQuery = supabase
      .from('appointments')
      .select('id, status', { count: 'exact' })
      .eq('appointment_date', today)
      .is('deleted_at', null);

    if (doctorId) {
      apptQuery = apptQuery.eq('doctor_id', doctorId);
    }

    const { data: todayAppts, count: todayTotal } = await apptQuery;

    const completed = todayAppts?.filter((a) => a.status === 'completed').length ?? 0;
    const waiting = todayAppts?.filter((a) =>
      ['scheduled', 'confirmed', 'arrived'].includes(a.status)
    ).length ?? 0;
    const inConsultation = todayAppts?.filter((a) => a.status === 'in_consultation').length ?? 0;
    const cancelled = todayAppts?.filter((a) =>
      ['cancelled', 'no_show'].includes(a.status)
    ).length ?? 0;

    // Total active patients
    const { count: totalPatients } = await supabase
      .from('patients')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .is('deleted_at', null);

    // Upcoming appointments (next 7 days excluding today)
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const nextWeekStr = nextWeek.toISOString().split('T')[0];

    let upcomingQuery = supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .gt('appointment_date', today)
      .lte('appointment_date', nextWeekStr)
      .in('status', ['scheduled', 'confirmed'])
      .is('deleted_at', null);

    if (doctorId) {
      upcomingQuery = upcomingQuery.eq('doctor_id', doctorId);
    }

    const { count: upcomingCount } = await upcomingQuery;

    return NextResponse.json({
      success: true,
      data: {
        todayAppointments: todayTotal ?? 0,
        completedToday: completed,
        waitingPatients: waiting,
        inConsultation,
        cancelledToday: cancelled,
        totalPatients: totalPatients ?? 0,
        upcomingAppointments: upcomingCount ?? 0,
      },
    });
  } catch (err) {
    console.error('Dashboard stats error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch dashboard stats' },
      { status: 500 }
    );
  }
}
