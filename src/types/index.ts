// =============================================
// Shared Application Types
// =============================================

// Re-export all database types
export * from './database';

// --- API Response Types ---

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// --- Auth Types ---

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: 'doctor' | 'receptionist' | 'admin';
  avatar_url: string | null;
  doctor_id?: string; // Only present for doctor role
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface JWTPayload {
  sub: string;          // user id
  email: string;
  role: string;
  name: string;
  doctor_id?: string;
  iat: number;
  exp: number;
  iss: string;
}

// --- Dashboard Types ---

export interface DashboardStats {
  todayAppointments: number;
  totalPatients: number;
  completedToday: number;
  waitingPatients: number;
  upcomingAppointments: number;
  cancelledToday: number;
}

export interface TimeSlot {
  time: string;       // HH:mm format
  available: boolean;
  appointment_id?: string;
}

// --- Search Types ---

export interface SearchParams {
  query: string;
  page?: number;
  limit?: number;
  filters?: Record<string, string>;
  sort?: string;
  order?: 'asc' | 'desc';
}

// --- WhatsApp Types ---

export interface WhatsAppIncomingMessage {
  from: string;          // sender phone number
  id: string;            // message id
  timestamp: string;
  type: 'text' | 'image' | 'document' | 'interactive' | 'button';
  text?: { body: string };
  image?: { id: string; mime_type: string; caption?: string };
  document?: { id: string; mime_type: string; filename?: string };
  interactive?: {
    type: 'button_reply' | 'list_reply';
    button_reply?: { id: string; title: string };
    list_reply?: { id: string; title: string; description?: string };
  };
  button?: { payload: string; text: string };
  context?: { message_id: string };
}

export interface WhatsAppWebhookPayload {
  object: string;
  entry: Array<{
    id: string;
    changes: Array<{
      value: {
        messaging_product: string;
        metadata: {
          display_phone_number: string;
          phone_number_id: string;
        };
        contacts?: Array<{
          profile: { name: string };
          wa_id: string;
        }>;
        messages?: WhatsAppIncomingMessage[];
        statuses?: Array<{
          id: string;
          status: 'sent' | 'delivered' | 'read' | 'failed';
          timestamp: string;
          recipient_id: string;
          errors?: Array<{ code: number; title: string }>;
        }>;
      };
      field: string;
    }>;
  }>;
}

export interface WhatsAppSendMessageOptions {
  to: string;
  type?: 'text' | 'template' | 'interactive' | 'image' | 'document';
  text?: { body: string; preview_url?: boolean };
  template?: {
    name: string;
    language: { code: string };
    components?: Array<Record<string, unknown>>;
  };
  interactive?: {
    type: 'button' | 'list';
    header?: { type: string; text?: string };
    body: { text: string };
    footer?: { text: string };
    action: Record<string, unknown>;
  };
  image?: { link: string; caption?: string };
  document?: { link: string; filename?: string; caption?: string };
}

// --- Notification Types ---

export interface ReminderTask {
  appointment_id: string;
  patient_id: string;
  patient_phone: string;
  patient_name: string;
  doctor_name: string;
  appointment_date: string;
  appointment_time: string;
  reminder_type: '24h' | '2h' | '30min';
}

// --- Form Types (used in UI) ---

export interface PatientFormData {
  full_name: string;
  phone: string;
  email?: string;
  date_of_birth?: string;
  gender?: string;
  blood_group?: string;
  address?: string;
  city?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  medical_history?: string;
  allergies?: string;
  notes?: string;
}

export interface AppointmentFormData {
  patient_id: string;
  doctor_id: string;
  appointment_date: string;
  appointment_time: string;
  reason?: string;
  notes?: string;
}

export interface ConsultationFormData {
  symptoms?: string;
  diagnosis?: string;
  notes?: string;
  vitals?: {
    bp?: string;
    temperature?: string;
    pulse?: string;
    weight?: string;
    height?: string;
    spo2?: string;
  };
}

export interface PrescriptionFormData {
  diagnosis_summary?: string;
  additional_instructions?: string;
  items: Array<{
    medicine_name: string;
    dosage?: string;
    frequency?: string;
    duration?: string;
    timing?: string;
    instructions?: string;
  }>;
}
