import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { z } from 'zod';

const updatePatientSchema = z.object({
  full_name: z.string().min(2).optional(),
  email: z.string().email().optional().or(z.literal('')),
  date_of_birth: z.string().optional().or(z.literal('')),
  gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional(),
  blood_group: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
  city: z.string().optional().or(z.literal('')),
  emergency_contact_name: z.string().optional().or(z.literal('')),
  emergency_contact_phone: z.string().optional().or(z.literal('')),
  medical_history: z.string().optional().or(z.literal('')),
  allergies: z.string().optional().or(z.literal('')),
  notes: z.string().optional().or(z.literal('')),
});

// GET /api/patients/:id — get patient details with appointment history
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = createAdminClient();

    const { data: patient, error } = await supabase
      .from('patients')
      .select('*')
      .eq('id', id)
      .eq('is_active', true)
      .single();

    if (error || !patient) {
      return NextResponse.json(
        { success: false, error: 'Patient not found' },
        { status: 404 }
      );
    }

    // Fetch recent appointments with doctor info
    const { data: appointments } = await supabase
      .from('appointments')
      .select(`
        id, appointment_date, appointment_time, status, reason, booked_via, created_at,
        doctors!inner (
          id, specialization,
          users!inner ( full_name )
        )
      `)
      .eq('patient_id', id)
      .is('deleted_at', null)
      .order('appointment_date', { ascending: false })
      .order('appointment_time', { ascending: false })
      .limit(20);

    // Fetch recent consultations
    const { data: consultations } = await supabase
      .from('consultations')
      .select(`
        id, symptoms, diagnosis, notes, vitals, status, started_at, completed_at,
        prescriptions ( id, diagnosis_summary, pdf_url, sent_to_patient,
          prescription_items ( medicine_name, dosage, frequency, duration, timing )
        )
      `)
      .eq('patient_id', id)
      .order('started_at', { ascending: false })
      .limit(10);

    return NextResponse.json({
      success: true,
      data: {
        patient,
        appointments: appointments ?? [],
        consultations: consultations ?? [],
      },
    });
  } catch (err) {
    console.error('GET /api/patients/:id error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch patient' },
      { status: 500 }
    );
  }
}

// PATCH /api/patients/:id — update patient
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const parsed = updatePatientSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // Clean up empty strings to null
    const updateData: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(parsed.data)) {
      updateData[key] = value === '' ? null : value;
    }

    const { data: patient, error } = await supabase
      .from('patients')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, data: patient });
  } catch (err) {
    console.error('PATCH /api/patients/:id error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to update patient' },
      { status: 500 }
    );
  }
}
