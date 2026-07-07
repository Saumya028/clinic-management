import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createPrescriptionSchema } from '@/lib/validators/prescription';

// POST /api/prescriptions — create a prescription with items
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createPrescriptionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const data = parsed.data;

    // Get consultation to extract doctor_id and patient_id
    const { data: consultation, error: consultError } = await supabase
      .from('consultations')
      .select('id, doctor_id, patient_id')
      .eq('id', data.consultation_id)
      .single();

    if (consultError || !consultation) {
      return NextResponse.json(
        { success: false, error: 'Consultation not found' },
        { status: 404 }
      );
    }

    // Create prescription
    const { data: prescription, error: prescError } = await supabase
      .from('prescriptions')
      .insert({
        consultation_id: data.consultation_id,
        doctor_id: consultation.doctor_id,
        patient_id: consultation.patient_id,
        diagnosis_summary: data.diagnosis_summary || null,
        additional_instructions: data.additional_instructions || null,
      })
      .select()
      .single();

    if (prescError) throw prescError;

    // Insert prescription items
    const items = data.items.map((item, index) => ({
      prescription_id: prescription.id,
      medicine_name: item.medicine_name,
      dosage: item.dosage || null,
      frequency: item.frequency || null,
      duration: item.duration || null,
      timing: item.timing || null,
      instructions: item.instructions || null,
      sort_order: index,
    }));

    const { data: prescriptionItems, error: itemsError } = await supabase
      .from('prescription_items')
      .insert(items)
      .select();

    if (itemsError) throw itemsError;

    // Audit log
    const userId = req.headers.get('x-user-id');
    if (userId) {
      await supabase.from('audit_logs').insert({
        user_id: userId,
        action: 'prescription.create',
        entity_type: 'prescription',
        entity_id: prescription.id,
        new_data: {
          consultation_id: data.consultation_id,
          item_count: items.length,
        },
      });
    }

    return NextResponse.json(
      { success: true, data: { ...prescription, items: prescriptionItems } },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/prescriptions error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to create prescription' },
      { status: 500 }
    );
  }
}
