// =============================================
// Dashboard Analytics & Stats API
// GET /api/dashboard/stats
//
// Returns a rich payload used by both the main
// dashboard and the full Reports page.
// Role-scoped: doctors see only their own data.
// =============================================

import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

// ---------------------------------------------------------------------------
// Response type definitions (strict — no `any`)
// ---------------------------------------------------------------------------

interface MonthlyTrendPoint {
  month: string;       // e.g. "Jan", "Feb" …
  monthNumber: number; // 1–12
  total: number;
  completed: number;
  cancelled: number;
}

interface SpecialtyDistributionPoint {
  specialty: string;
  count: number;
  percentage: number;
}

interface StatsResponse {
  // ── Overview Cards ──────────────────────────────────────────────────────
  todayAppointments: number;
  completedToday: number;
  waitingPatients: number;
  inConsultation: number;
  cancelledToday: number;
  totalPatients: number;
  upcomingAppointments: number;

  // ── Derived Rates ───────────────────────────────────────────────────────
  cancellationRateToday: number;   // percentage, 0–100
  completionRateToday: number;     // percentage, 0–100

  // ── Monthly Trends (current calendar year) ──────────────────────────────
  monthlyTrends: MonthlyTrendPoint[];

  // ── Specialty Distribution ───────────────────────────────────────────────
  specialtyDistribution: SpecialtyDistributionPoint[];

  // ── Follow-up Counter ────────────────────────────────────────────────────
  pendingFollowups: number;  // upcoming or overdue, status='scheduled'

  // ── Additional context ───────────────────────────────────────────────────
  newPatientsThisMonth: number;
  avgDailyAppointmentsThisMonth: number;
}

// ---------------------------------------------------------------------------
// Helper: YYYY-MM-DD date string for N days from now
// ---------------------------------------------------------------------------
function dateOffsetISO(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().split('T')[0];
}

// ---------------------------------------------------------------------------
// Helper: short month name from month number (1-based)
// ---------------------------------------------------------------------------
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

// ---------------------------------------------------------------------------
// GET /api/dashboard/stats
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const supabase = createAdminClient();

    const today = new Date().toISOString().split('T')[0];
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1; // 1-based

    const yearStart = `${currentYear}-01-01`;
    const yearEnd   = `${currentYear}-12-31`;
    const monthStart = `${currentYear}-${String(currentMonth).padStart(2, '0')}-01`;

    // ── Determine doctor scope ────────────────────────────────────────────
    const userRole = req.headers.get('x-user-role');
    const userId   = req.headers.get('x-user-id');
    let scopedDoctorId: string | null = null;

    if (userRole === 'doctor' && userId) {
      const { data: doctor } = await supabase
        .from('doctors')
        .select('id')
        .eq('user_id', userId)
        .single();
      scopedDoctorId = doctor?.id ?? null;
    }

    // ── Fetch all data concurrently for maximum efficiency ────────────────
    const [
      todayApptsResult,
      totalPatientsResult,
      upcomingResult,
      pendingFollowupsResult,
      yearApptsResult,
      specialtyResult,
      newPatientsResult,
    ] = await Promise.all([

      // 1. Today's appointments with status breakdown
      (() => {
        let q = supabase
          .from('appointments')
          .select('id, status', { count: 'exact' })
          .eq('appointment_date', today)
          .is('deleted_at', null);
        if (scopedDoctorId) q = q.eq('doctor_id', scopedDoctorId);
        return q;
      })(),

      // 2. Total active patients
      supabase
        .from('patients')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true)
        .is('deleted_at', null),

      // 3. Upcoming appointments (next 7 days)
      (() => {
        let q = supabase
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .gt('appointment_date', today)
          .lte('appointment_date', dateOffsetISO(7))
          .in('status', ['scheduled', 'confirmed'])
          .is('deleted_at', null);
        if (scopedDoctorId) q = q.eq('doctor_id', scopedDoctorId);
        return q;
      })(),

      // 4. Pending follow-ups (upcoming or overdue, not yet completed)
      (() => {
        let q = supabase
          .from('followups')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'scheduled');
        if (scopedDoctorId) q = q.eq('doctor_id', scopedDoctorId);
        return q;
      })(),

      // 5. All appointments in the current year — for monthly trends
      // We fetch only the date + status columns to keep the payload small
      (() => {
        let q = supabase
          .from('appointments')
          .select('appointment_date, status')
          .gte('appointment_date', yearStart)
          .lte('appointment_date', yearEnd)
          .is('deleted_at', null);
        if (scopedDoctorId) q = q.eq('doctor_id', scopedDoctorId);
        return q;
      })(),

      // 6. Specialty distribution — join doctors → users for specialization
      // We count consultations per doctor-specialty combination
      (() => {
        let q = supabase
          .from('consultations')
          .select(`
            id,
            doctors!inner ( specialization )
          `);
        if (scopedDoctorId) q = q.eq('doctor_id', scopedDoctorId);
        return q;
      })(),

      // 7. New patients registered this calendar month
      supabase
        .from('patients')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', monthStart)
        .eq('is_active', true)
        .is('deleted_at', null),
    ]);

    // ── Process today's appointments ──────────────────────────────────────
    const todayAppts = todayApptsResult.data ?? [];
    const todayTotal = todayApptsResult.count ?? 0;

    const completedToday   = todayAppts.filter((a) => a.status === 'completed').length;
    const waitingPatients  = todayAppts.filter((a) =>
      ['scheduled', 'confirmed', 'arrived'].includes(a.status)
    ).length;
    const inConsultation   = todayAppts.filter((a) => a.status === 'in_consultation').length;
    const cancelledToday   = todayAppts.filter((a) =>
      ['cancelled', 'no_show'].includes(a.status)
    ).length;

    const cancellationRateToday = todayTotal > 0
      ? Math.round((cancelledToday / todayTotal) * 100)
      : 0;
    const completionRateToday = todayTotal > 0
      ? Math.round((completedToday / todayTotal) * 100)
      : 0;

    // ── Build monthly trends (all 12 months of the current year) ──────────
    // Initialise all 12 buckets so months with 0 appointments still appear
    const monthBuckets: Record<number, MonthlyTrendPoint> = {};
    for (let m = 1; m <= 12; m++) {
      monthBuckets[m] = {
        month: MONTH_NAMES[m - 1],
        monthNumber: m,
        total: 0,
        completed: 0,
        cancelled: 0,
      };
    }

    for (const appt of yearApptsResult.data ?? []) {
      // appointment_date is "YYYY-MM-DD" — extract month from the string
      const monthNum = parseInt(appt.appointment_date.slice(5, 7), 10);
      if (!monthBuckets[monthNum]) continue;
      monthBuckets[monthNum].total++;
      if (appt.status === 'completed') monthBuckets[monthNum].completed++;
      if (appt.status === 'cancelled' || appt.status === 'no_show') {
        monthBuckets[monthNum].cancelled++;
      }
    }

    const monthlyTrends = Object.values(monthBuckets);

    // Average daily appointments for the current month
    const currentMonthTotal = monthBuckets[currentMonth]?.total ?? 0;
    const daysElapsed = new Date().getDate(); // day-of-month
    const avgDailyAppointmentsThisMonth = daysElapsed > 0
      ? Math.round((currentMonthTotal / daysElapsed) * 10) / 10
      : 0;

    // ── Build specialty distribution ──────────────────────────────────────
    const specialtyCountMap: Record<string, number> = {};
    const consultationRows = specialtyResult.data ?? [];

    for (const row of consultationRows) {
      // The join shape from Supabase: row.doctors is an object (single doctor)
      const doctorData = row.doctors as unknown as { specialization: string | null } | null;
      const specialty = doctorData?.specialization?.trim() || 'General';
      specialtyCountMap[specialty] = (specialtyCountMap[specialty] ?? 0) + 1;
    }

    const totalConsultations = consultationRows.length;
    const specialtyDistribution: SpecialtyDistributionPoint[] = Object.entries(specialtyCountMap)
      .map(([specialty, count]) => ({
        specialty,
        count,
        percentage: totalConsultations > 0
          ? Math.round((count / totalConsultations) * 100)
          : 0,
      }))
      .sort((a, b) => b.count - a.count) // highest first
      .slice(0, 8); // cap at 8 specialties for chart legibility

    // ── Assemble final response ───────────────────────────────────────────
    const responsePayload: StatsResponse = {
      todayAppointments: todayTotal,
      completedToday,
      waitingPatients,
      inConsultation,
      cancelledToday,
      totalPatients: totalPatientsResult.count ?? 0,
      upcomingAppointments: upcomingResult.count ?? 0,
      cancellationRateToday,
      completionRateToday,
      monthlyTrends,
      specialtyDistribution,
      pendingFollowups: pendingFollowupsResult.count ?? 0,
      newPatientsThisMonth: newPatientsResult.count ?? 0,
      avgDailyAppointmentsThisMonth,
    };

    return NextResponse.json({ success: true, data: responsePayload });

  } catch (err) {
    console.error('[GET /api/dashboard/stats] error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch dashboard stats' },
      { status: 500 }
    );
  }
}
