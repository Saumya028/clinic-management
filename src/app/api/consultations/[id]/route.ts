import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { updateConsultationSchema } from '@/lib/validators/consultation';

// GET /api/consultations/:id — get consultation with full details
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = createAdminClient();

    const { data: consultation, error } = await supabase
      .from('consultations')
      .select(`
        *,
        appointments!inner (
          id, appointment_date, appointment_time, status, reason,
          patients!inner ( * )
        ),
        doctors!inner ( *, users!inner ( id, full_name, email, avatar_url ) ),
        prescriptions ( *, prescription_items ( * ) )
      `)
      .eq('id', id)
      .single();

    if (error || !consultation) {
      return NextResponse.json(
        { success: false, error: 'Consultation not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: consultation });
  } catch (err) {
    console.error('GET /api/consultations/:id error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch consultation' },
      { status: 500 }
    );
  }
}

// PATCH /api/consultations/:id — update consultation (vitals, diagnosis, complete)
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const parsed = updateConsultationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const updateData: Record<string, unknown> = {};

    if (parsed.data.symptoms !== undefined) updateData.symptoms = parsed.data.symptoms;
    if (parsed.data.diagnosis !== undefined) updateData.diagnosis = parsed.data.diagnosis;
    if (parsed.data.notes !== undefined) updateData.notes = parsed.data.notes;
    if (parsed.data.vitals) updateData.vitals = parsed.data.vitals;

    if (parsed.data.status === 'completed') {
      updateData.status = 'completed';
      updateData.completed_at = new Date().toISOString();
    }

    const { data: consultation, error } = await supabase
      .from('consultations')
      .update(updateData)
      .eq('id', id)
      .select('*, appointments!inner ( id )')
      .single();

    if (error) throw error;

    // If completing consultation, also complete the appointment
    if (parsed.data.status === 'completed' && consultation) {
      await supabase
        .from('appointments')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        .eq('id', consultation.appointments.id);
    }

    // Audit log
    const userId = req.headers.get('x-user-id');
    if (userId) {
      await supabase.from('audit_logs').insert({
        user_id: userId,
        action: parsed.data.status === 'completed' ? 'consultation.complete' : 'consultation.update',
        entity_type: 'consultation',
        entity_id: id,
        new_data: updateData,
      });
    }

    return NextResponse.json({ success: true, data: consultation });
  } catch (err) {
    console.error('PATCH /api/consultations/:id error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to update consultation' },
      { status: 500 }
    );
  }
}
