// =============================================
// WhatsApp Webhook Handler
// POST: Receives and processes inbound WhatsApp
//       messages from Meta Cloud API.
// GET:  Handles Meta's one-time webhook
//       verification handshake.
// =============================================

import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { parseBookingIntent } from '@/lib/ai/booking-parser';
import { runBookingOrchestration } from '@/lib/booking/orchestrator';
import { sendWhatsAppMessage } from '@/lib/communications/whatsapp';
import type { WhatsAppWebhookPayload } from '@/types';

// ---------------------------------------------------------------------------
// GET — Meta Webhook Verification Handshake
// ---------------------------------------------------------------------------
// Meta sends a GET request to this URL when you first configure the webhook
// in the Meta Developer Portal. We must respond with hub.challenge if the
// hub.verify_token matches our env variable.
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);

  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === 'subscribe' && token === verifyToken && challenge) {
    console.info('[whatsapp-webhook] Verification handshake successful.');
    // Must return the challenge as plain text (not JSON) with 200 OK
    return new NextResponse(challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    });
  }

  console.warn('[whatsapp-webhook] Verification failed. mode:', mode, '| token match:', token === verifyToken);
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

// ---------------------------------------------------------------------------
// HMAC Signature Validation
// ---------------------------------------------------------------------------
// Meta signs every webhook POST with SHA-256 HMAC using your App Secret.
// Validating this prevents spoofed requests from third parties.
// Reference: https://developers.facebook.com/docs/messenger-platform/webhooks#validate-payloads
// ---------------------------------------------------------------------------

async function validateHmacSignature(
  rawBody: string,
  signatureHeader: string | null
): Promise<boolean> {
  const appSecret = process.env.WHATSAPP_APP_SECRET;

  // In development (no secret configured), skip validation and warn
  if (!appSecret) {
    console.warn(
      '[whatsapp-webhook] WHATSAPP_APP_SECRET not set — HMAC validation skipped. ' +
      'This is insecure in production!'
    );
    return true;
  }

  if (!signatureHeader) {
    console.warn('[whatsapp-webhook] Missing x-hub-signature-256 header.');
    return false;
  }

  // The header format is "sha256=<hex_digest>"
  const [algorithm, expectedHex] = signatureHeader.split('=', 2);
  if (algorithm !== 'sha256' || !expectedHex) {
    console.warn('[whatsapp-webhook] Malformed x-hub-signature-256 header:', signatureHeader);
    return false;
  }

  try {
    // Import the secret as a crypto key
    const encoder = new TextEncoder();
    const keyData = encoder.encode(appSecret);
    const messageData = encoder.encode(rawBody);

    const key = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const signature = await crypto.subtle.sign('HMAC', key, messageData);

    // Convert the computed signature to a hex string
    const computedHex = Array.from(new Uint8Array(signature))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    // Constant-time comparison to prevent timing attacks
    if (computedHex.length !== expectedHex.length) return false;

    let mismatch = 0;
    for (let i = 0; i < computedHex.length; i++) {
      mismatch |= computedHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
    }

    return mismatch === 0;
  } catch (err) {
    console.error('[whatsapp-webhook] HMAC computation failed:', err);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Status Update Handler
// ---------------------------------------------------------------------------
// Meta sends status updates (sent, delivered, read, failed) as part of the
// same webhook payload. We update our whatsapp_messages table accordingly.
// ---------------------------------------------------------------------------

async function handleStatusUpdate(
  supabase: ReturnType<typeof createAdminClient>,
  status: {
    id: string;            // Meta's message ID (wa_message_id in our table)
    status: 'sent' | 'delivered' | 'read' | 'failed';
    timestamp: string;
    recipient_id: string;
    errors?: Array<{ code: number; title: string }>;
  }
): Promise<void> {
  try {
    const updatePayload: Record<string, unknown> = {
      status: status.status,
    };

    if (status.errors && status.errors.length > 0) {
      updatePayload.error_code = String(status.errors[0].code);
      updatePayload.error_message = status.errors[0].title;
    }

    await supabase
      .from('whatsapp_messages')
      .update(updatePayload)
      .eq('wa_message_id', status.id);

  } catch (err) {
    // Non-fatal — status updates are best-effort
    console.error('[whatsapp-webhook] Failed to update message status:', err);
  }
}

// ---------------------------------------------------------------------------
// POST — Main Inbound Message Handler
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest): Promise<NextResponse> {
  // ── 1. Read raw body (needed for HMAC validation before JSON parsing) ────
  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    console.error('[whatsapp-webhook] Failed to read request body.');
    // Return 200 to prevent Meta from retrying a malformed body
    return NextResponse.json({ status: 'error' }, { status: 200 });
  }

  // ── 2. Validate HMAC Signature ───────────────────────────────────────────
  const signatureHeader = req.headers.get('x-hub-signature-256');
  const isValid = await validateHmacSignature(rawBody, signatureHeader);

  if (!isValid) {
    console.warn('[whatsapp-webhook] HMAC validation failed — rejecting request.');
    // Return 403 for truly invalid signatures (not a Meta retry scenario)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
  }

  // ── 3. Parse JSON payload ────────────────────────────────────────────────
  let payload: WhatsAppWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as WhatsAppWebhookPayload;
  } catch {
    console.error('[whatsapp-webhook] Failed to parse JSON payload:', rawBody.slice(0, 200));
    return NextResponse.json({ status: 'ok' }, { status: 200 });
  }

  // ── 4. Verify this is a WhatsApp payload ─────────────────────────────────
  if (payload.object !== 'whatsapp_business_account') {
    // Not a WhatsApp event — could be other Meta products on the same app
    return NextResponse.json({ status: 'ignored' }, { status: 200 });
  }

  const supabase = createAdminClient();

  // ── 5. Process each entry + change ───────────────────────────────────────
  // Meta may batch multiple entries in a single webhook call
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== 'messages') continue;

      const value = change.value;

      // ── 5a. Handle delivery status updates (sent/delivered/read/failed) ──
      if (value.statuses && value.statuses.length > 0) {
        for (const status of value.statuses) {
          // Fire-and-forget — never block the main flow
          void handleStatusUpdate(supabase, status);
        }
      }

      // ── 5b. Handle inbound messages ──────────────────────────────────────
      if (!value.messages || value.messages.length === 0) continue;

      for (const message of value.messages) {
        // We only handle text messages for AI booking
        if (message.type !== 'text' || !message.text?.body) {
          console.info(`[whatsapp-webhook] Skipping non-text message type: ${message.type}`);
          continue;
        }

        const fromPhone = message.from;            // e.g. "919876543210" (no +)
        const messageBody = message.text.body.trim();
        const profileName = value.contacts?.[0]?.profile?.name ?? null;

        console.info(
          `[whatsapp-webhook] Inbound message from ${fromPhone}: "${messageBody.slice(0, 80)}"`
        );

        // ── 5c. Process the booking in a non-blocking async IIFE ───────────
        // We must return 200 to Meta ASAP (within 15 seconds) to avoid retries.
        // The actual processing runs in the background. Failures here will NOT
        // cause Meta to retry (which could cause duplicate bookings).
        void (async () => {
          try {
            // Step A: Parse the intent using AI
            const parsed = await parseBookingIntent(messageBody);

            console.info(
              `[whatsapp-webhook] AI parsed intent for ${fromPhone}:`,
              JSON.stringify(parsed)
            );

            // Step B: Run the booking orchestration
            const result = await runBookingOrchestration(
              fromPhone,
              profileName,
              parsed,
              // Store a sanitized version of the raw payload for audit purposes
              {
                from: fromPhone,
                messageId: message.id,
                timestamp: message.timestamp,
                profileName,
              }
            );

            // Step C: Send the reply back to the patient
            await sendWhatsAppMessage(fromPhone, result.message);

            if (result.success && result.appointmentId) {
              console.info(
                `[whatsapp-webhook] ✅ Appointment ${result.appointmentId} created for ${fromPhone}.`
              );
            }
          } catch (err) {
            // Last-resort catch — this should NEVER fire if our sub-modules
            // handle errors correctly, but we guard against it anyway.
            console.error(
              `[whatsapp-webhook] 🔥 Unhandled error in booking pipeline for ${fromPhone}:`,
              err
            );

            // Attempt to send a fallback error message — also wrapped in try/catch
            try {
              await sendWhatsAppMessage(
                fromPhone,
                `We're sorry — something went wrong on our end. Please call us directly and we'll sort this out right away. 🙏`
              );
            } catch {
              // If even the fallback fails, there's nothing more we can do
            }
          }
        })();
      }
    }
  }

  // ── 6. Always return 200 immediately ─────────────────────────────────────
  // Meta requires a 200 response within 15 seconds. The actual booking logic
  // runs asynchronously after we've already returned this response.
  return NextResponse.json({ status: 'ok' }, { status: 200 });
}
