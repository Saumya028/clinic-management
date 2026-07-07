import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createAppointmentSchema } from '@/lib/validators/appointment';

// GET /api/appointments — list appointments with filters
export async function GET(req: NextRequest) {
  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(req.url);

    const date = searchParams.get('date');
    const status = searchParams.get('status');
    const doctorId = searchParams.get('doctor_id');
    const patientId = searchParams.get('patient_id');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
    const limit = Math.min(50, parseInt(searchParams.get('limit') || '20'));
    const offset = (page - 1) * limit;

    // If role is doctor, scope to their appointments
    const userRole = req.headers.get('x-user-role');
    const userId = req.headers.get('x-user-id');
    let scopedDoctorId = doctorId;

    if (userRole === 'doctor' && userId && !doctorId) {
      const { data: doctor } = await supabase
        .from('doctors')
        .select('id')
        .eq('user_id', userId)
        .single();
      scopedDoctorId = doctor?.id ?? null;
    }

    let query = supabase
      .from('appointments')
      .select(
        `id, appointment_date, appointment_time, end_time, status, reason, notes, booked_via, created_at,
        patients!inner ( id, full_name, phone, email, gender, date_of_birth ),
        doctors!inner ( id, specialization, slot_duration_minutes,
          users!inner ( id, full_name, email, avatar_url )
        )`,
        { count: 'exact' }
      )
      .is('deleted_at', null)
      .order('appointment_date', { ascending: true })
      .order('appointment_time', { ascending: true })
      .range(offset, offset + limit - 1);

    if (date) {
      query = query.eq('appointment_date', date);
    }

    if (status) {
      const statuses = status.split(',');
      query = query.in('status', statuses);
    }

    if (scopedDoctorId) {
      query = query.eq('doctor_id', scopedDoctorId);
    }

    if (patientId) {
      query = query.eq('patient_id', patientId);
    }

    const { data: appointments, error, count } = await query;

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: appointments,
      pagination: {
        page,
        limit,
        total: count ?? 0,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    });
  } catch (err) {
    console.error('GET /api/appointments error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch appointments' },
      { status: 500 }
    );
  }
}

// POST /api/appointments — create a new appointment
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createAppointmentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const data = parsed.data;

    // Get doctor's slot duration to calculate end_time
    const { data: doctor } = await supabase
      .from('doctors')
      .select('id, slot_duration_minutes')
      .eq('id', data.doctor_id)
      .single();

    if (!doctor) {
      return NextResponse.json(
        { success: false, error: 'Doctor not found' },
        { status: 404 }
      );
    }

    // Calculate end_time
    const [hours, minutes] = data.appointment_time.split(':').map(Number);
    const endMinutes = hours * 60 + minutes + (doctor.slot_duration_minutes || 15);
    const endHours = Math.floor(endMinutes / 60);
    const endMins = endMinutes % 60;
    const endTime = `${endHours.toString().padStart(2, '0')}:${endMins.toString().padStart(2, '0')}`;

    // Check for time slot conflict
    const { data: conflict } = await supabase
      .from('appointments')
      .select('id')
      .eq('doctor_id', data.doctor_id)
      .eq('appointment_date', data.appointment_date)
      .eq('appointment_time', data.appointment_time)
      .not('status', 'in', '("cancelled","no_show")')
      .is('deleted_at', null)
      .maybeSingle();

    if (conflict) {
      return NextResponse.json(
        { success: false, error: 'This time slot is already booked' },
        { status: 409 }
      );
    }

    const { data: appointment, error } = await supabase
      .from('appointments')
      .insert({
        patient_id: data.patient_id,
        doctor_id: data.doctor_id,
        appointment_date: data.appointment_date,
        appointment_time: data.appointment_time,
        end_time: endTime,
        reason: data.reason || null,
        notes: data.notes || null,
        status: 'scheduled',
        booked_via: 'dashboard',
      })
      .select(`
        id, appointment_date, appointment_time, end_time, status, reason, notes, booked_via, created_at,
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
        action: 'appointment.create',
        entity_type: 'appointment',
        entity_id: appointment.id,
        new_data: {
          patient_id: data.patient_id,
          doctor_id: data.doctor_id,
          date: data.appointment_date,
          time: data.appointment_time,
        },
      });
    }

    return NextResponse.json({ success: true, data: appointment }, { status: 201 });
  } catch (err) {
    console.error('POST /api/appointments error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to create appointment' },
      { status: 500 }
    );
  }
}
