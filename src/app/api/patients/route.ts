import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { z } from 'zod';
import { formatPhoneE164 } from '@/lib/utils';

const patientSchema = z.object({
  full_name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().min(10, 'Invalid phone number'),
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

// GET /api/patients — list/search patients
export async function GET(req: NextRequest) {
  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(req.url);

    const query = searchParams.get('q') || '';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
    const limit = Math.min(50, parseInt(searchParams.get('limit') || '20'));
    const offset = (page - 1) * limit;

    let dbQuery = supabase
      .from('patients')
      .select(
        'id, full_name, phone, email, date_of_birth, gender, blood_group, city, is_active, created_at',
        { count: 'exact' }
      )
      .eq('is_active', true)
      .is('deleted_at', null)
      .order('full_name', { ascending: true })
      .range(offset, offset + limit - 1);

    if (query) {
      dbQuery = dbQuery.or(
        `full_name.ilike.%${query}%,phone.ilike.%${query}%,email.ilike.%${query}%`
      );
    }

    const { data: patients, error, count } = await dbQuery;

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: patients,
      pagination: {
        page,
        limit,
        total: count ?? 0,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    });
  } catch (err) {
    console.error('GET /api/patients error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch patients' },
      { status: 500 }
    );
  }
}

// POST /api/patients — create patient
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = patientSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const data = parsed.data;

    // Format phone to E.164
    const phone = formatPhoneE164(data.phone);

    // Check if patient with this phone already exists
    const { data: existing } = await supabase
      .from('patients')
      .select('id, full_name, phone')
      .eq('phone', phone)
      .single();

    if (existing) {
      return NextResponse.json(
        { success: false, error: 'A patient with this phone number already exists', existing },
        { status: 409 }
      );
    }

    const { data: patient, error } = await supabase
      .from('patients')
      .insert({
        full_name: data.full_name,
        phone,
        email: data.email || null,
        date_of_birth: data.date_of_birth || null,
        gender: data.gender || null,
        blood_group: data.blood_group || null,
        address: data.address || null,
        city: data.city || null,
        emergency_contact_name: data.emergency_contact_name || null,
        emergency_contact_phone: data.emergency_contact_phone || null,
        medical_history: data.medical_history || null,
        allergies: data.allergies || null,
        notes: data.notes || null,
      })
      .select()
      .single();

    if (error) throw error;

    // Audit log
    const userId = req.headers.get('x-user-id');
    if (userId) {
      await supabase.from('audit_logs').insert({
        user_id: userId,
        action: 'patient.create',
        entity_type: 'patient',
        entity_id: patient.id,
        new_data: { full_name: patient.full_name, phone: patient.phone },
      });
    }

    return NextResponse.json({ success: true, data: patient }, { status: 201 });
  } catch (err) {
    console.error('POST /api/patients error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to create patient' },
      { status: 500 }
    );
  }
}
