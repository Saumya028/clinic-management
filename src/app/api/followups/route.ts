// =============================================
// Follow-ups Queue API
// GET /api/followups
//
// Returns a paginated list of active follow-up
// records with full patient + doctor context,
// ordered by urgency (overdue first, then soonest).
// =============================================

import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

// ---------------------------------------------------------------------------
// Response shape — strict TypeScript, no `any`
// ---------------------------------------------------------------------------

export interface FollowupQueueItem {
  id: string;
  followupDate: string;          // YYYY-MM-DD
  isOverdue: boolean;
  daysUntilFollowup: number;     // negative = overdue
  reason: string | null;
  notes: string | null;
  status: 'scheduled' | 'completed' | 'cancelled';

  patient: {
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  };

  doctor: {
    id: string;
    fullName: string;
    specialization: string | null;
  };

  lastAppointment: {
    id: string;
    date: string;                // YYYY-MM-DD (last seen date)
    time: string;
  } | null;
}

// ---------------------------------------------------------------------------
// GET /api/followups
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(req.url);

    const status = searchParams.get('status') || 'scheduled';
    const page   = Math.max(1, parseInt(searchParams.get('page')  || '1', 10));
    const limit  = Math.min(50, parseInt(searchParams.get('limit') || '25', 10));
    const offset = (page - 1) * limit;

    // Scope to doctor if caller is a doctor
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

    // ── Build query ───────────────────────────────────────────────────────
    // We join:
    //   followups → patients (patient details)
    //   followups → doctors  → users (doctor name + specialization)
    //   followups → appointments (last seen date via appointment_id)
    let query = supabase
      .from('followups')
      .select(
        `
          id,
          followup_date,
          reason,
          notes,
          status,
          patients!inner (
            id,
            full_name,
            phone,
            email
          ),
          doctors!inner (
            id,
            specialization,
            users!inner (
              id,
              full_name
            )
          ),
          appointments:appointments!followups_appointment_id_fkey (
            id,
            appointment_date,
            appointment_time
          )
        `,
        { count: 'exact' }
      )
      .eq('status', status)
      .order('followup_date', { ascending: true })   // soonest / most overdue first
      .range(offset, offset + limit - 1);

    if (scopedDoctorId) {
      query = query.eq('doctor_id', scopedDoctorId);
    }

    const { data: rows, error, count } = await query;

    if (error) throw error;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // ── Shape the response ────────────────────────────────────────────────
    const items: FollowupQueueItem[] = (rows ?? []).map((row) => {
      const followupDateObj = new Date(`${row.followup_date}T00:00:00`);
      const diffMs = followupDateObj.getTime() - today.getTime();
      const daysUntilFollowup = Math.round(diffMs / (1000 * 60 * 60 * 24));

      // Supabase returns nested objects as single objects for !inner joins
      const patientData = row.patients as unknown as {
        id: string;
        full_name: string;
        phone: string;
        email: string | null;
      };

      const doctorData = row.doctors as unknown as {
        id: string;
        specialization: string | null;
        users: { id: string; full_name: string };
      };

      // appointments join is optional (appointment_id can be null in schema)
      const apptData = row.appointments as unknown as {
        id: string;
        appointment_date: string;
        appointment_time: string;
      } | null;

      return {
        id: row.id as string,
        followupDate: row.followup_date as string,
        isOverdue: daysUntilFollowup < 0,
        daysUntilFollowup,
        reason: (row.reason as string | null),
        notes: (row.notes as string | null),
        status: row.status as FollowupQueueItem['status'],

        patient: {
          id: patientData.id,
          fullName: patientData.full_name,
          phone: patientData.phone,
          email: patientData.email,
        },

        doctor: {
          id: doctorData.id,
          fullName: doctorData.users.full_name,
          specialization: doctorData.specialization,
        },

        lastAppointment: apptData
          ? {
              id: apptData.id,
              date: apptData.appointment_date,
              time: apptData.appointment_time,
            }
          : null,
      };
    });

    return NextResponse.json({
      success: true,
      data: items,
      pagination: {
        page,
        limit,
        total: count ?? 0,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    });

  } catch (err) {
    console.error('[GET /api/followups] error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch follow-up queue' },
      { status: 500 }
    );
  }
}
