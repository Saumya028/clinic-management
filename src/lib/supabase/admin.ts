import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Create a Supabase admin client with the service_role key.
 *
 * IMPORTANT: This client bypasses Row Level Security (RLS).
 * Only use in server-side contexts (API routes, webhooks, cron jobs).
 * NEVER expose or import this in client components.
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables'
    );
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
