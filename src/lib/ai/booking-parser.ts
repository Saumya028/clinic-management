// =============================================
// AI Booking Parser
// Calls OpenRouter (LLM) to extract structured
// booking intent from a raw WhatsApp message.
// =============================================

import { z } from 'zod';

// ---------------------------------------------------------------------------
// Output schema — strictly validated before leaving this module
// ---------------------------------------------------------------------------

export const extractionSchema = z.object({
  isAppointmentIntent: z.boolean(),
  patientName: z.string().optional(),
  requestedDate: z.string().optional(), // YYYY-MM-DD
  requestedTime: z.string().optional(), // HH:MM  (24-hour)
  specialtyOrDoctor: z.string().optional(),
  rawNotes: z.string().optional(),
});

export type ExtractionResult = z.infer<typeof extractionSchema>;

// ---------------------------------------------------------------------------
// Safe fallback — returned whenever we cannot parse or LLM call fails
// ---------------------------------------------------------------------------

const NOT_AN_INTENT: ExtractionResult = {
  isAppointmentIntent: false,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Format today's date as YYYY-MM-DD so the LLM can resolve relative phrases
 * like "tomorrow" or "next Monday" correctly.
 */
function getTodayISO(): string {
  return new Date().toISOString().split('T')[0];
}

/**
 * Extract the first JSON object from an LLM response string.
 * LLMs sometimes wrap JSON in markdown fences (```json ... ```) — this handles that.
 */
function extractJSON(raw: string): string | null {
  // Strip markdown code fences if present
  const fenceMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) return fenceMatch[1].trim();

  // Try to find a bare JSON object
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) return jsonMatch[0];

  return null;
}

// ---------------------------------------------------------------------------
// Core parser function
// ---------------------------------------------------------------------------

/**
 * Parse a raw WhatsApp message body into a structured booking intent.
 *
 * @param messageBody  The raw text the patient sent (e.g. "I want to see Dr. Smith tomorrow at 10am")
 * @returns            A validated ExtractionResult object. Always safe to use — never throws.
 */
export async function parseBookingIntent(messageBody: string): Promise<ExtractionResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    console.error('[booking-parser] OPENROUTER_API_KEY is not set — cannot call LLM.');
    return NOT_AN_INTENT;
  }

  const today = getTodayISO();
  const dayOfWeek = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  // ── System Prompt ──────────────────────────────────────────────────────────
  // Tightly instructed to produce ONLY a JSON object matching our schema.
  // We give it today's date so it can resolve relative date expressions.
  const systemPrompt = `You are an AI assistant for a medical clinic's WhatsApp booking bot.
Your ONLY job is to extract appointment-booking information from a patient's message.

Today's date: ${today} (${dayOfWeek})

You MUST respond with ONLY a raw JSON object — no markdown, no explanation, no code fences.

The JSON must conform to this exact schema:
{
  "isAppointmentIntent": boolean,       // true if the message is about booking/scheduling/rescheduling an appointment
  "patientName": string | undefined,     // patient's name if they mentioned it (omit key if not found)
  "requestedDate": string | undefined,  // YYYY-MM-DD resolved from relative phrases like "tomorrow", "next Monday" (omit if unclear)
  "requestedTime": string | undefined,  // HH:MM in 24-hour format (convert "10am" → "10:00", "2:30pm" → "14:30") (omit if unclear)
  "specialtyOrDoctor": string | undefined, // doctor name or specialty mentioned (e.g. "cardiologist", "Dr. Sharma") (omit if not found)
  "rawNotes": string | undefined        // any other relevant context from the message (reason for visit, symptoms, etc.)
}

Rules:
- isAppointmentIntent must be true ONLY if the patient is clearly trying to book, schedule, or reschedule an appointment.
- General inquiries, greetings, or other messages should have isAppointmentIntent: false.
- If isAppointmentIntent is false, all other fields should be omitted.
- NEVER make up data that was not in the message. Use undefined for missing fields.
- Resolve relative dates correctly using today's date (${today}).
- Output ONLY the JSON object. Any additional text will break the system.`;

  const userMessage = `Patient message: "${messageBody}"`;

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
        'X-Title': process.env.NEXT_PUBLIC_APP_NAME || 'Clinic Management',
      },
      body: JSON.stringify({
        // Gemini Flash 1.5 — fast, cheap, excellent at structured JSON extraction
        model: 'google/gemini-flash-1.5',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
        temperature: 0.1,       // Low temperature for deterministic, factual output
        max_tokens: 512,        // JSON will never be larger than this
        response_format: { type: 'json_object' }, // Force JSON mode where supported
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`[booking-parser] OpenRouter API error ${response.status}:`, errorBody);
      return NOT_AN_INTENT;
    }

    const completion = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message: string };
    };

    // Check for API-level error in the body
    if (completion.error) {
      console.error('[booking-parser] OpenRouter returned error:', completion.error.message);
      return NOT_AN_INTENT;
    }

    const rawContent = completion.choices?.[0]?.message?.content;

    if (!rawContent) {
      console.error('[booking-parser] OpenRouter returned empty content.');
      return NOT_AN_INTENT;
    }

    // Extract and parse JSON from the model's response
    const jsonString = extractJSON(rawContent);
    if (!jsonString) {
      console.error('[booking-parser] Could not find JSON in LLM response:', rawContent);
      return NOT_AN_INTENT;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonString);
    } catch {
      console.error('[booking-parser] JSON.parse failed on:', jsonString);
      return NOT_AN_INTENT;
    }

    // Validate against our Zod schema
    const validated = extractionSchema.safeParse(parsed);
    if (!validated.success) {
      console.error('[booking-parser] Zod validation failed:', validated.error.flatten());
      return NOT_AN_INTENT;
    }

    return validated.data;

  } catch (err) {
    // Network errors, timeouts, etc.
    console.error('[booking-parser] Unexpected error calling OpenRouter:', err);
    return NOT_AN_INTENT;
  }
}
