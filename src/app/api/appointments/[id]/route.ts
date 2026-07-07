import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { updateAppointmentSchema } from '@/lib/validators/appointment';

// GET /api/appointments/:id — single appointment with full details
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = createAdminClient();

    const { data: appointment, error } = await supabase
      .from('appointments')
      .select(`
        *,
        patients!inner ( * ),
        doctors!inner ( *, users!inner ( id, full_name, email, avatar_url, phone ) )
      `)
      .eq('id', id)
      .is('deleted_at', null)
      .single();

    if (error || !appointment) {
      return NextResponse.json(
        { success: false, error: 'Appointment not found' },
        { status: 404 }
      );
    }

    // Fetch consultation if exists
    const { data: consultation } = await supabase
      .from('consultations')
      .select(`
        *,
        prescriptions ( *, prescription_items ( * ) )
      `)
      .eq('appointment_id', id)
      .maybeSingle();

    return NextResponse.json({
      success: true,
      data: { ...appointment, consultation },
    });
  } catch (err) {
    console.error('GET /api/appointments/:id error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch appointment' },
      { status: 500 }
    );
  }
}

// PATCH /api/appointments/:id — update appointment (status, reschedule, cancel)
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const parsed = updateAppointmentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const updateData: Record<string, unknown> = { ...parsed.data };

    // Set timestamps based on status transitions
    if (parsed.data.status) {
      switch (parsed.data.status) {
        case 'arrived':
          updateData.arrived_at = new Date().toISOString();
          break;
        case 'in_consultation':
          updateData.consultation_started_at = new Date().toISOString();
          break;
        case 'completed':
          updateData.completed_at = new Date().toISOString();
          break;
      }
    }

    // Fetch old data for audit
    const { data: oldAppointment } = await supabase
      .from('appointments')
      .select('status, appointment_date, appointment_time')
      .eq('id', id)
      .single();

    const { data: appointment, error } = await supabase
      .from('appointments')
      .update(updateData)
      .eq('id', id)
      .select(`
        id, appointment_date, appointment_time, end_time, status, reason, notes, cancelled_reason,
        arrived_at, consultation_started_at, completed_at, booked_via, created_at,
        patients!inner ( id, full_name, phone ),
        doctors!inner ( id, specialization, users!inner ( full_name ) )
      `)
      .single();

    if (error) throw error;

    // Audit log
    const userId = req.headers.get('x-user-id');
    if (userId) {
      await supabase.from('audit_logs').insert({
        user_id: userId,
        action: `appointment.${parsed.data.status ? 'status_change' : 'update'}`,
        entity_type: 'appointment',
        entity_id: id,
        old_data: oldAppointment,
        new_data: updateData,
      });
    }

    return NextResponse.json({ success: true, data: appointment });
  } catch (err) {
    console.error('PATCH /api/appointments/:id error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to update appointment' },
      { status: 500 }
    );
  }
}
