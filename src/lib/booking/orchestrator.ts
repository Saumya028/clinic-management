// =============================================
// Booking Orchestrator
// Stateless business logic layer that takes a
// validated ExtractionResult and executes the
// full booking workflow end-to-end.
// =============================================

import { createAdminClient } from '@/lib/supabase/admin';
import { formatPhoneE164 } from '@/lib/utils';
import type { ExtractionResult } from '@/lib/ai/booking-parser';
import type { Patient, Doctor, DoctorWithUser } from '@/types';

// ---------------------------------------------------------------------------
// Return type
// ---------------------------------------------------------------------------

export interface OrchestrationResult {
  success: boolean;
  message: string;          // Human-readable reply text to send back to the patient
  missingFields?: string[]; // Which fields we need clarification on
  appointmentId?: string;
  bookingDetails?: {
    patientName: string;
    doctorName: string;
    date: string;           // Human-readable, e.g. "Tuesday, July 15, 2026"
    time: string;           // Human-readable, e.g. "10:00 AM"
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Convert a YYYY-MM-DD string to a human-readable date string.
 * e.g. "2026-07-15" → "Tuesday, 15 July 2026"
 */
function formatDateHuman(isoDate: string): string {
  try {
    const date = new Date(`${isoDate}T00:00:00`);
    return date.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return isoDate;
  }
}

/**
 * Convert HH:MM (24h) to 12-hour display format.
 * e.g. "14:30" → "2:30 PM"
 */
function formatTimeHuman(time: string): string {
  try {
    const [hoursStr, minsStr] = time.split(':');
    const hours = parseInt(hoursStr, 10);
    const mins = parseInt(minsStr, 10);
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${mins.toString().padStart(2, '0')} ${period}`;
  } catch {
    return time;
  }
}

/**
 * Calculate end time given a start time (HH:MM) and duration in minutes.
 */
function addMinutesToTime(time: string, minutes: number): string {
  const [hoursStr, minsStr] = time.split(':');
  const totalMinutes = parseInt(hoursStr, 10) * 60 + parseInt(minsStr, 10) + minutes;
  const endHours = Math.floor(totalMinutes / 60) % 24;
  const endMins = totalMinutes % 60;
  return `${endHours.toString().padStart(2, '0')}:${endMins.toString().padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Step 1 — Patient & Contact Upsert
// ---------------------------------------------------------------------------

/**
 * Find or create a patient and their whatsapp_contacts entry.
 * The phone number (E.164) is the universal key that links everything.
 *
 * Returns the patient record, creating one if it doesn't exist.
 */
async function upsertPatientAndContact(
  supabase: ReturnType<typeof createAdminClient>,
  fromPhone: string,         // Raw phone from Meta webhook (e.g. "919876543210" without +)
  profileName: string | null // WhatsApp display name from the webhook payload
): Promise<Patient | null> {
  // Normalize to E.164 (the patients table uses this format)
  // Meta sends phone without the + prefix, e.g. "919876543210"
  const normalizedPhone = fromPhone.startsWith('+')
    ? fromPhone
    : formatPhoneE164(fromPhone);

  // wa_id is the WhatsApp ID (digits only, no +)
  const waId = normalizedPhone.replace(/^\+/, '');

  // ── 1a. Look up existing whatsapp_contact ──────────────────────────────
  const { data: existingContact } = await supabase
    .from('whatsapp_contacts')
    .select('id, patient_id, phone')
    .eq('wa_id', waId)
    .maybeSingle();

  if (existingContact?.patient_id) {
    // Contact and patient both exist — just update last_message_at
    await supabase
      .from('whatsapp_contacts')
      .update({ last_message_at: new Date().toISOString() })
      .eq('id', existingContact.id);

    const { data: patient } = await supabase
      .from('patients')
      .select('*')
      .eq('id', existingContact.patient_id)
      .single();

    return patient as Patient | null;
  }

  // ── 1b. Check if a patient row exists by phone (booked via dashboard before) ──
  const { data: existingPatient } = await supabase
    .from('patients')
    .select('*')
    .eq('phone', normalizedPhone)
    .maybeSingle();

  let patient: Patient;

  if (existingPatient) {
    patient = existingPatient as Patient;
  } else {
    // ── 1c. Create a new minimal patient record ───────────────────────────
    const newName = profileName?.trim() || 'Unknown Patient';

    const { data: created, error: patientError } = await supabase
      .from('patients')
      .insert({
        phone: normalizedPhone,
        full_name: newName,
      })
      .select('*')
      .single();

    if (patientError || !created) {
      console.error('[orchestrator] Failed to create patient:', patientError);
      return null;
    }

    patient = created as Patient;
  }

  // ── 1d. Upsert the whatsapp_contacts row ─────────────────────────────────
  if (existingContact) {
    // Contact exists but patient_id was null — link it now
    await supabase
      .from('whatsapp_contacts')
      .update({
        patient_id: patient.id,
        last_message_at: new Date().toISOString(),
      })
      .eq('id', existingContact.id);
  } else {
    // Brand-new contact
    await supabase
      .from('whatsapp_contacts')
      .insert({
        patient_id: patient.id,
        wa_id: waId,
        phone: normalizedPhone,
        profile_name: profileName,
        last_message_at: new Date().toISOString(),
      });
  }

  return patient;
}

// ---------------------------------------------------------------------------
// Step 2 — Doctor Resolution
// ---------------------------------------------------------------------------

/**
 * Find a doctor by fuzzy-matching the extracted specialtyOrDoctor string
 * against both `doctors.specialization` and `users.full_name`.
 *
 * Returns the first available doctor that matches, or null.
 */
async function resolveDoctor(
  supabase: ReturnType<typeof createAdminClient>,
  specialtyOrDoctor: string
): Promise<(Doctor & { user: DoctorWithUser['user'] }) | null> {
  const term = specialtyOrDoctor.trim();

  // Try matching on specialization first
  const { data: bySpecialty } = await supabase
    .from('doctors')
    .select(`
      id, user_id, specialization, qualification, license_number,
      experience_years, consultation_fee, bio, is_available,
      working_hours, slot_duration_minutes, created_at, updated_at,
      users!inner ( id, full_name, email, avatar_url, role, is_active )
    `)
    .ilike('specialization', `%${term}%`)
    .eq('is_available', true)
    .limit(1);

  if (bySpecialty && bySpecialty.length > 0) {
    return bySpecialty[0] as unknown as Doctor & { user: DoctorWithUser['user'] };
  }

  // Fall back to matching on user's full_name
  const { data: byName } = await supabase
    .from('doctors')
    .select(`
      id, user_id, specialization, qualification, license_number,
      experience_years, consultation_fee, bio, is_available,
      working_hours, slot_duration_minutes, created_at, updated_at,
      users!inner ( id, full_name, email, avatar_url, role, is_active )
    `)
    .ilike('users.full_name', `%${term}%`)
    .eq('is_available', true)
    .limit(1);

  if (byName && byName.length > 0) {
    return byName[0] as unknown as Doctor & { user: DoctorWithUser['user'] };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Step 3 — Slot Conflict Check
// ---------------------------------------------------------------------------

/**
 * Checks whether a specific doctor/date/time slot is already taken.
 * Returns true if the slot is free, false if it's occupied.
 */
async function isSlotAvailable(
  supabase: ReturnType<typeof createAdminClient>,
  doctorId: string,
  date: string,   // YYYY-MM-DD
  time: string    // HH:MM
): Promise<boolean> {
  const { data: conflict } = await supabase
    .from('appointments')
    .select('id')
    .eq('doctor_id', doctorId)
    .eq('appointment_date', date)
    .eq('appointment_time', time)
    .not('status', 'in', '("cancelled","no_show")')
    .is('deleted_at', null)
    .maybeSingle();

  return !conflict;
}

// ---------------------------------------------------------------------------
// Step 4 — Log Message to whatsapp_messages
// ---------------------------------------------------------------------------

async function logInboundMessage(
  supabase: ReturnType<typeof createAdminClient>,
  waId: string,
  messageBody: string,
  rawPayload: Record<string, unknown>
): Promise<void> {
  try {
    // Get the contact id
    const { data: contact } = await supabase
      .from('whatsapp_contacts')
      .select('id')
      .eq('wa_id', waId)
      .maybeSingle();

    if (!contact) return;

    await supabase.from('whatsapp_messages').insert({
      contact_id: contact.id,
      direction: 'inbound',
      message_type: 'text',
      content: messageBody,
      status: 'delivered',
      raw_payload: rawPayload,
    });
  } catch (err) {
    // Non-fatal — logging failure should never block the booking flow
    console.error('[orchestrator] Failed to log inbound message:', err);
  }
}

// ---------------------------------------------------------------------------
// Main Orchestrator
// ---------------------------------------------------------------------------

/**
 * Run the full booking orchestration pipeline.
 *
 * @param fromPhone    Raw phone number from the WhatsApp webhook (e.g. "919876543210")
 * @param profileName  WhatsApp profile name from the webhook contacts array
 * @param parsed       Validated ExtractionResult from the AI booking parser
 * @param rawPayload   Full raw message payload for audit logging
 *
 * @returns An OrchestrationResult describing what happened and what to reply.
 */
export async function runBookingOrchestration(
  fromPhone: string,
  profileName: string | null,
  parsed: ExtractionResult,
  rawPayload: Record<string, unknown> = {}
): Promise<OrchestrationResult> {
  const supabase = createAdminClient();

  // ── Guard: Not a booking intent ──────────────────────────────────────────
  if (!parsed.isAppointmentIntent) {
    return {
      success: false,
      message:
        `Hello! 👋 Welcome to *${process.env.NEXT_PUBLIC_APP_NAME || 'our clinic'}*.\n\n` +
        `I can help you book an appointment. Just send me a message like:\n` +
        `_"I'd like to see a cardiologist tomorrow at 10 AM"_ 🗓️\n\n` +
        `Or include the doctor's name, date, and time and I'll take care of the rest!`,
    };
  }

  // ── Step 1: Patient & Contact Upsert ─────────────────────────────────────
  const patient = await upsertPatientAndContact(supabase, fromPhone, profileName);

  if (!patient) {
    return {
      success: false,
      message:
        `Sorry, we encountered a technical issue registering your details. ` +
        `Please call us directly or try again shortly. 🙏`,
    };
  }

  // Log the inbound message (non-blocking)
  const waId = fromPhone.replace(/^\+/, '');
  void logInboundMessage(supabase, waId, parsed.rawNotes || '', rawPayload);

  // ── Step 2: Identify missing fields ──────────────────────────────────────
  const missing: string[] = [];
  if (!parsed.requestedDate) missing.push('date');
  if (!parsed.requestedTime) missing.push('time');

  if (missing.length > 0) {
    const missingText = missing.join(' and ');
    const doctorLine = parsed.specialtyOrDoctor
      ? `with *${parsed.specialtyOrDoctor}* `
      : '';

    return {
      success: false,
      missingFields: missing,
      message:
        `Hi ${patient.full_name.split(' ')[0]}! 😊 I'd love to book your appointment ${doctorLine}` +
        `but I need a bit more info.\n\n` +
        `Could you please share the *${missingText}* you'd prefer?\n\n` +
        `Example: _"15th July at 10 AM"_ 📅`,
    };
  }

  // At this point requestedDate and requestedTime are guaranteed non-null
  const appointmentDate = parsed.requestedDate!;
  const appointmentTime = parsed.requestedTime!;

  // ── Step 3: Validate date is not in the past ──────────────────────────────
  const requestedDateObj = new Date(`${appointmentDate}T${appointmentTime}:00`);
  if (requestedDateObj < new Date()) {
    return {
      success: false,
      message:
        `Oops! 🙁 It looks like *${formatDateHuman(appointmentDate)}* at *${formatTimeHuman(appointmentTime)}* is in the past.\n\n` +
        `Could you share a future date and time? I'll get that booked right away! 📅`,
    };
  }

  // ── Step 4: Doctor Resolution ─────────────────────────────────────────────
  let doctor: (Doctor & { user: DoctorWithUser['user'] }) | null = null;

  if (parsed.specialtyOrDoctor) {
    doctor = await resolveDoctor(supabase, parsed.specialtyOrDoctor);
  }

  // If still no doctor, assign any available doctor (first-available fallback)
  if (!doctor) {
    const { data: anyDoctor } = await supabase
      .from('doctors')
      .select(`
        id, user_id, specialization, qualification, license_number,
        experience_years, consultation_fee, bio, is_available,
        working_hours, slot_duration_minutes, created_at, updated_at,
        users!inner ( id, full_name, email, avatar_url, role, is_active )
      `)
      .eq('is_available', true)
      .limit(1);

    if (anyDoctor && anyDoctor.length > 0) {
      doctor = anyDoctor[0] as unknown as Doctor & { user: DoctorWithUser['user'] };
    }
  }

  if (!doctor) {
    return {
      success: false,
      message:
        `We're sorry, no doctors are currently available for appointments. ` +
        `Please call us directly and we'll help you book. 🙏`,
    };
  }

  // ── Step 5: Slot Availability Check ──────────────────────────────────────
  const slotFree = await isSlotAvailable(supabase, doctor.id, appointmentDate, appointmentTime);

  if (!slotFree) {
    // Suggest an hour later as a polite alternative
    const suggestedTime = addMinutesToTime(appointmentTime, 60);
    return {
      success: false,
      message:
        `Unfortunately *${formatTimeHuman(appointmentTime)}* on *${formatDateHuman(appointmentDate)}* ` +
        `with *Dr. ${doctor.user.full_name}* is already booked. 😔\n\n` +
        `Would *${formatTimeHuman(suggestedTime)}* work instead? ` +
        `Or let me know your preferred time and I'll check availability!`,
    };
  }

  // ── Step 6: Create the Appointment ───────────────────────────────────────
  const endTime = addMinutesToTime(appointmentTime, doctor.slot_duration_minutes || 15);

  const { data: appointment, error: apptError } = await supabase
    .from('appointments')
    .insert({
      patient_id: patient.id,
      doctor_id: doctor.id,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      end_time: endTime,
      reason: parsed.rawNotes || null,
      notes: 'Booked via WhatsApp AI bot',
      status: 'scheduled',
      booked_via: 'whatsapp',
    })
    .select('id')
    .single();

  if (apptError || !appointment) {
    console.error('[orchestrator] Failed to create appointment:', apptError);
    return {
      success: false,
      message:
        `We encountered an error saving your appointment. ` +
        `Please try again or call us directly. Sorry for the inconvenience! 🙏`,
    };
  }

  // ── Step 7: Audit Log ─────────────────────────────────────────────────────
  void supabase.from('audit_logs').insert({
    user_id: null,
    action: 'appointment.create.whatsapp',
    entity_type: 'appointment',
    entity_id: appointment.id,
    new_data: {
      patient_id: patient.id,
      doctor_id: doctor.id,
      date: appointmentDate,
      time: appointmentTime,
      booked_via: 'whatsapp',
    },
  });

  // ── Step 8: Return success ────────────────────────────────────────────────
  const doctorName = `Dr. ${doctor.user.full_name}`;
  const humanDate = formatDateHuman(appointmentDate);
  const humanTime = formatTimeHuman(appointmentTime);

  return {
    success: true,
    appointmentId: appointment.id,
    bookingDetails: {
      patientName: patient.full_name,
      doctorName,
      date: humanDate,
      time: humanTime,
    },
    message:
      `✅ *Appointment Confirmed!*\n\n` +
      `Here are your booking details:\n` +
      `👤 *Patient:* ${patient.full_name}\n` +
      `🩺 *Doctor:* ${doctorName}\n` +
      `📅 *Date:* ${humanDate}\n` +
      `🕐 *Time:* ${humanTime}\n\n` +
      `Please arrive 10 minutes early. If you need to reschedule or cancel, just send us a message!\n\n` +
      `_${process.env.NEXT_PUBLIC_APP_NAME || 'HealthFirst Clinic'} — We care for you_ 🏥`,
  };
}
