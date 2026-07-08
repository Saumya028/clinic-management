// =============================================
// WhatsApp Cloud API Client
// Typed wrapper around the Meta WhatsApp Cloud API.
// All functions are fire-and-forget safe — errors
// are logged but never thrown upstream.
// =============================================

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface MetaTextMessage {
  messaging_product: 'whatsapp';
  recipient_type: 'individual';
  to: string;
  type: 'text';
  text: {
    body: string;
    preview_url: boolean;
  };
}

interface MetaAPIErrorDetail {
  message: string;
  type: string;
  code: number;
  fbtrace_id: string;
}

interface MetaAPIResponse {
  messages?: Array<{ id: string }>;
  contacts?: Array<{ wa_id: string }>;
  error?: MetaAPIErrorDetail;
}

// ---------------------------------------------------------------------------
// Config helpers
// ---------------------------------------------------------------------------

/**
 * Build the full endpoint URL for the Meta Cloud API.
 */
function getApiUrl(): string {
  const version = process.env.WHATSAPP_API_VERSION || 'v21.0';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!phoneNumberId) {
    throw new Error('[whatsapp] WHATSAPP_PHONE_NUMBER_ID is not configured.');
  }

  return `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;
}

/**
 * Returns the Bearer token header value.
 */
function getAuthHeader(): string {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!token) {
    throw new Error('[whatsapp] WHATSAPP_ACCESS_TOKEN is not configured.');
  }
  return `Bearer ${token}`;
}

/**
 * Normalize a phone number to the format Meta expects (digits only, no +).
 * e.g. "+919876543210" → "919876543210"
 */
function normalizeToWaId(phone: string): string {
  return phone.replace(/^\+/, '').replace(/\D/g, '');
}

// ---------------------------------------------------------------------------
// Core low-level sender
// ---------------------------------------------------------------------------

/**
 * Send a plain text WhatsApp message to a phone number.
 *
 * This is the low-level primitive. Use the higher-level helpers below
 * (sendBookingConfirmation, sendBookingClarification, sendBookingError)
 * for user-facing messages.
 *
 * @param to    Recipient phone in E.164 or wa_id format (e.g. "+919876543210" or "919876543210")
 * @param body  Message text — supports WhatsApp markdown (*bold*, _italic_, ~strikethrough~)
 *
 * @returns The Meta message ID if sent successfully, or null on failure.
 */
export async function sendWhatsAppMessage(to: string, body: string): Promise<string | null> {
  const waId = normalizeToWaId(to);

  let apiUrl: string;
  let authHeader: string;

  try {
    apiUrl = getApiUrl();
    authHeader = getAuthHeader();
  } catch (configError) {
    console.error('[whatsapp] Configuration error:', configError);
    return null;
  }

  const payload: MetaTextMessage = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: waId,
    type: 'text',
    text: {
      body,
      preview_url: false,
    },
  };

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const json = (await response.json()) as MetaAPIResponse;

    if (!response.ok || json.error) {
      console.error(
        `[whatsapp] Failed to send message to ${waId}. ` +
        `Status: ${response.status}. Error:`,
        json.error
      );
      return null;
    }

    const messageId = json.messages?.[0]?.id ?? null;
    console.info(`[whatsapp] Message sent to ${waId}. ID: ${messageId}`);
    return messageId;

  } catch (err) {
    // Network errors, DNS failures, etc.
    console.error(`[whatsapp] Network error sending to ${waId}:`, err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// High-level message composers
// ---------------------------------------------------------------------------

/**
 * Send a booking confirmation message with full appointment details.
 * Uses WhatsApp markdown for a clean, scannable layout.
 */
export async function sendBookingConfirmation(
  to: string,
  details: {
    patientName: string;
    doctorName: string;
    date: string;  // Human-readable, e.g. "Tuesday, 15 July 2026"
    time: string;  // Human-readable, e.g. "10:00 AM"
  }
): Promise<string | null> {
  const clinicName = process.env.NEXT_PUBLIC_APP_NAME || 'HealthFirst Clinic';

  const body =
    `✅ *Appointment Confirmed!*\n\n` +
    `Here are your booking details:\n` +
    `👤 *Patient:* ${details.patientName}\n` +
    `🩺 *Doctor:* ${details.doctorName}\n` +
    `📅 *Date:* ${details.date}\n` +
    `🕐 *Time:* ${details.time}\n\n` +
    `Please arrive 10 minutes early. To reschedule or cancel, just message us!\n\n` +
    `_${clinicName} — We care for you_ 🏥`;

  return sendWhatsAppMessage(to, body);
}

/**
 * Send a polite clarification request when the patient's message
 * was missing required fields (date and/or time).
 */
export async function sendBookingClarification(
  to: string,
  context: {
    firstName?: string;
    missingFields: string[];  // e.g. ['date', 'time']
    specialtyOrDoctor?: string;
  }
): Promise<string | null> {
  const greeting = context.firstName ? `Hi ${context.firstName}! 😊` : `Hello! 😊`;
  const missingText = context.missingFields.join(' and ');
  const doctorLine = context.specialtyOrDoctor
    ? `with *${context.specialtyOrDoctor}* `
    : '';

  const body =
    `${greeting} I'd love to book your appointment ${doctorLine}` +
    `but I need a bit more information.\n\n` +
    `Could you please share the *${missingText}* you'd prefer? 📅\n\n` +
    `Example: _"I'd like to come on the 15th at 10 AM"_`;

  return sendWhatsAppMessage(to, body);
}

/**
 * Send a slot-taken message with an alternative time suggestion.
 */
export async function sendSlotUnavailable(
  to: string,
  context: {
    doctorName: string;
    requestedDate: string;   // Human-readable
    requestedTime: string;   // Human-readable
    suggestedTime?: string;  // Human-readable alternative
  }
): Promise<string | null> {
  const suggestionLine = context.suggestedTime
    ? `Would *${context.suggestedTime}* work instead? Or let me know your preferred time and I'll check! 😊`
    : `Please share another time and I'll check availability right away!`;

  const body =
    `Sorry 😔 *${context.requestedTime}* on *${context.requestedDate}* ` +
    `with *${context.doctorName}* is already booked.\n\n` +
    suggestionLine;

  return sendWhatsAppMessage(to, body);
}

/**
 * Send a generic error/fallback message.
 * Used when the booking pipeline encounters an unrecoverable error.
 */
export async function sendBookingError(
  to: string,
  reason?: string
): Promise<string | null> {
  const clinicName = process.env.NEXT_PUBLIC_APP_NAME || 'HealthFirst Clinic';

  const body =
    `We encountered an issue processing your request. 🙏\n\n` +
    (reason ? `Reason: _${reason}_\n\n` : '') +
    `Please call us directly or try again in a few minutes.\n\n` +
    `_${clinicName} Team_`;

  return sendWhatsAppMessage(to, body);
}

/**
 * Send a welcome / intent-not-understood message.
 * Used when the AI parser determines the message is not a booking request.
 */
export async function sendWelcomeMessage(to: string): Promise<string | null> {
  const clinicName = process.env.NEXT_PUBLIC_APP_NAME || 'HealthFirst Clinic';

  const body =
    `Hello! 👋 Welcome to *${clinicName}*.\n\n` +
    `I can help you book a doctor's appointment. Just tell me:\n` +
    `• Which doctor or specialty you need\n` +
    `• Your preferred date\n` +
    `• Your preferred time\n\n` +
    `*Example:* _"I'd like to see a cardiologist tomorrow at 10 AM"_ 🗓️`;

  return sendWhatsAppMessage(to, body);
}

/**
 * Send a delivery receipt / status update log message.
 * Used for logging outbound messages after they've been sent.
 *
 * @param contactId    The whatsapp_contacts table id
 * @param waMessageId  The Meta message ID returned when the message was sent
 * @param body         The message body that was sent
 */
export async function logOutboundMessage(
  supabase: ReturnType<typeof import('@/lib/supabase/admin').createAdminClient>,
  contactId: string,
  waMessageId: string | null,
  body: string
): Promise<void> {
  try {
    await supabase.from('whatsapp_messages').insert({
      contact_id: contactId,
      wa_message_id: waMessageId,
      direction: 'outbound',
      message_type: 'text',
      content: body,
      status: waMessageId ? 'sent' : 'failed',
    });
  } catch (err) {
    // Non-fatal — logging failures should never propagate
    console.error('[whatsapp] Failed to log outbound message:', err);
  }
}
