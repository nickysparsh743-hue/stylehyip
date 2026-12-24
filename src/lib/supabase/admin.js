import 'server-only';

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl) {
  throw new Error('NEXT_PUBLIC_SUPABASE_URL is missing.');
}

if (!serviceRoleKey) {
  throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing.');
}

export function createSupabaseAdminClient() {
  const projectRef = new URL(supabaseUrl).hostname.split('.')[0];
  const keyParts = serviceRoleKey.split('.');
  if (keyParts.length === 3) {
    let claims;
    try {
      claims = JSON.parse(Buffer.from(keyParts[1], 'base64url').toString('utf8'));
    } catch {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY is not a valid API key.');
    }
    if (claims.role !== 'service_role' || (claims.ref && claims.ref !== projectRef)) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY must be a service-role key for the configured Supabase project.');
    }
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}