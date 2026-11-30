import { createClient } from '@supabase/supabase-js'
export const SUPABASE_URL = 'https://auhnckxqgszkvrrvttka.supabase.co'
export const supabase = createClient(SUPABASE_URL, 'sb_publishable_xhnTOeuCCnazePz6uV4GXQ_KvU67sxI', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
})
