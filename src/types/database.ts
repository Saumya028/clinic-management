// =============================================
// Database Types — Mirrors the PostgreSQL schema
// =============================================

// --- Enums ---

export type UserRole = 'doctor' | 'receptionist' | 'admin';

export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'arrived'
  | 'in_consultation'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type ConsultationStatus = 'in_progress' | 'completed';

export type ReportStatus = 'pending' | 'uploaded' | 'reviewed';

export type FollowupStatus = 'scheduled' | 'completed' | 'cancelled';

export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'cancelled';

export type NotificationChannel = 'whatsapp' | 'sms' | 'email';

export type MessageDirection = 'inbound' | 'outbound';

export type MessageStatus = 'sent' | 'delivered' | 'read' | 'failed';

export type ConversationState =
  | 'idle'
  | 'greeting'
  | 'main_menu'
  | 'booking_date'
  | 'booking_time'
  | 'booking_reason'
  | 'booking_confirm'
  | 'existing_appointment'
  | 'reports_menu'
  | 'prescription_menu'
  | 'contact_clinic'
  | 'awaiting_input';

export type GenderType = 'male' | 'female' | 'other' | 'prefer_not_to_say';

// --- Table Row Types ---

export interface User {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  avatar_url: string | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Doctor {
  id: string;
  user_id: string;
  specialization: string | null;
  qualification: string | null;
  license_number: string | null;
  experience_years: number | null;
  consultation_fee: number | null;
  bio: string | null;
  is_available: boolean;
  working_hours: WorkingHours;
  slot_duration_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface Patient {
  id: string;
  phone: string;
  full_name: string;
  email: string | null;
  date_of_birth: string | null;
  gender: GenderType | null;
  blood_group: string | null;
  address: string | null;
  city: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  medical_history: string | null;
  allergies: string | null;
  notes: string | null;
  is_active: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Appointment {
  id: string;
  patient_id: string;
  doctor_id: string;
  appointment_date: string;
  appointment_time: string;
  end_time: string | null;
  status: AppointmentStatus;
  reason: string | null;
  notes: string | null;
  booked_via: 'dashboard' | 'whatsapp';
  cancelled_reason: string | null;
  arrived_at: string | null;
  consultation_started_at: string | null;
  completed_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Consultation {
  id: string;
  appointment_id: string;
  doctor_id: string;
  patient_id: string;
  symptoms: string | null;
  diagnosis: string | null;
  notes: string | null;
  vitals: Vitals;
  status: ConsultationStatus;
  started_at: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Prescription {
  id: string;
  consultation_id: string;
  doctor_id: string;
  patient_id: string;
  diagnosis_summary: string | null;
  additional_instructions: string | null;
  pdf_url: string | null;
  pdf_generated_at: string | null;
  sent_to_patient: boolean;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PrescriptionItem {
  id: string;
  prescription_id: string;
  medicine_name: string;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  timing: string | null;
  instructions: string | null;
  sort_order: number;
  created_at: string;
}

export interface Report {
  id: string;
  patient_id: string;
  appointment_id: string | null;
  doctor_id: string | null;
  title: string;
  description: string | null;
  file_url: string | null;
  file_name: string | null;
  file_type: string | null;
  file_size_bytes: number | null;
  status: ReportStatus;
  doctor_remarks: string | null;
  reviewed_at: string | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Followup {
  id: string;
  patient_id: string;
  doctor_id: string;
  appointment_id: string | null;
  consultation_id: string | null;
  followup_date: string;
  reason: string | null;
  notes: string | null;
  status: FollowupStatus;
  reminder_sent: boolean;
  new_appointment_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface WhatsAppContact {
  id: string;
  patient_id: string | null;
  wa_id: string;
  phone: string;
  profile_name: string | null;
  is_opted_in: boolean;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WhatsAppMessage {
  id: string;
  contact_id: string;
  wa_message_id: string | null;
  direction: MessageDirection;
  message_type: string;
  content: string | null;
  media_url: string | null;
  template_name: string | null;
  context_message_id: string | null;
  status: MessageStatus;
  error_code: string | null;
  error_message: string | null;
  raw_payload: Record<string, unknown> | null;
  created_at: string;
}

export interface ConversationSession {
  id: string;
  contact_id: string;
  patient_id: string | null;
  current_state: ConversationState;
  state_data: Record<string, unknown>;
  expires_at: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotificationQueueItem {
  id: string;
  patient_id: string;
  channel: NotificationChannel;
  template_name: string | null;
  message_content: string | null;
  message_data: Record<string, unknown>;
  status: NotificationStatus;
  scheduled_at: string;
  sent_at: string | null;
  error_message: string | null;
  retry_count: number;
  max_retries: number;
  created_at: string;
  updated_at: string;
}

export interface ReminderLog {
  id: string;
  appointment_id: string | null;
  followup_id: string | null;
  patient_id: string;
  reminder_type: string;
  channel: NotificationChannel;
  sent_at: string;
  status: NotificationStatus;
  created_at: string;
}

export interface AuditLog {
  id: string;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface ClinicSettings {
  id: string;
  clinic_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  logo_url: string | null;
  working_hours: WorkingHours;
  appointment_slot_minutes: number;
  reminder_config: ReminderConfig;
  whatsapp_enabled: boolean;
  created_at: string;
  updated_at: string;
}

// --- Composite / Utility Types ---

export interface WorkingHours {
  monday: DaySchedule | null;
  tuesday: DaySchedule | null;
  wednesday: DaySchedule | null;
  thursday: DaySchedule | null;
  friday: DaySchedule | null;
  saturday: DaySchedule | null;
  sunday: DaySchedule | null;
}

export interface DaySchedule {
  start: string; // HH:mm
  end: string;   // HH:mm
}

export interface Vitals {
  bp?: string;
  temperature?: string;
  pulse?: string;
  weight?: string;
  height?: string;
  spo2?: string;
  respiratory_rate?: string;
  [key: string]: string | undefined;
}

export interface ReminderConfig {
  '24h': boolean;
  '2h': boolean;
  '30min': boolean;
}

// --- Join / View Types (for API responses) ---

export interface DoctorWithUser extends Doctor {
  user: Omit<User, 'password_hash'>;
}

export interface AppointmentWithDetails extends Appointment {
  patient: Patient;
  doctor: DoctorWithUser;
}

export interface ConsultationWithDetails extends Consultation {
  appointment: Appointment;
  patient: Patient;
  doctor: DoctorWithUser;
  prescription?: Prescription & { items: PrescriptionItem[] };
}

export interface PatientWithAppointments extends Patient {
  appointments: AppointmentWithDetails[];
  upcoming_appointment?: AppointmentWithDetails;
}

export interface PrescriptionWithItems extends Prescription {
  items: PrescriptionItem[];
  doctor: DoctorWithUser;
  patient: Patient;
}
