import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createConsultationSchema } from '@/lib/validators/consultation';

// POST /api/consultations — start a new consultation
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createConsultationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const data = parsed.data;

    // Get appointment to extract doctor_id and patient_id
    const { data: appointment, error: apptError } = await supabase
      .from('appointments')
      .select('id, doctor_id, patient_id, status')
      .eq('id', data.appointment_id)
      .single();

    if (apptError || !appointment) {
      return NextResponse.json(
        { success: false, error: 'Appointment not found' },
        { status: 404 }
      );
    }

    // Check appointment isn't already completed/cancelled
    if (['completed', 'cancelled', 'no_show'].includes(appointment.status)) {
      return NextResponse.json(
        { success: false, error: 'Cannot start consultation for a completed or cancelled appointment' },
        { status: 400 }
      );
    }

    // Check if consultation already exists for this appointment
    const { data: existingConsultation } = await supabase
      .from('consultations')
      .select('id')
      .eq('appointment_id', data.appointment_id)
      .maybeSingle();

    if (existingConsultation) {
      return NextResponse.json({
        success: true,
        data: existingConsultation,
        message: 'Consultation already exists',
      });
    }

    // Clean vitals — remove empty strings
    const vitals: Record<string, string> = {};
    if (data.vitals) {
      for (const [key, value] of Object.entries(data.vitals)) {
        if (value && value.trim()) {
          vitals[key] = value.trim();
        }
      }
    }

    // Create consultation
    const { data: consultation, error } = await supabase
      .from('consultations')
      .insert({
        appointment_id: data.appointment_id,
        doctor_id: appointment.doctor_id,
        patient_id: appointment.patient_id,
        symptoms: data.symptoms || null,
        diagnosis: data.diagnosis || null,
        notes: data.notes || null,
        vitals: Object.keys(vitals).length > 0 ? vitals : {},
        status: 'in_progress',
      })
      .select()
      .single();

    if (error) throw error;

    // Transition appointment to in_consultation
    await supabase
      .from('appointments')
      .update({
        status: 'in_consultation',
        consultation_started_at: new Date().toISOString(),
      })
      .eq('id', data.appointment_id);

    // Audit log
    const userId = req.headers.get('x-user-id');
    if (userId) {
      await supabase.from('audit_logs').insert({
        user_id: userId,
        action: 'consultation.start',
        entity_type: 'consultation',
        entity_id: consultation.id,
        new_data: { appointment_id: data.appointment_id, patient_id: appointment.patient_id },
      });
    }

    return NextResponse.json({ success: true, data: consultation }, { status: 201 });
  } catch (err) {
    console.error('POST /api/consultations error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to start consultation' },
      { status: 500 }
    );
  }
}
