import { createClient } from '@supabase/supabase-js'
import { noStoreFetch } from '@/lib/supabase'

/** The caller, when the database says they hold the admin role (is_admin(), asked as them). Any failure is a no. */
export async function requireAdminFromAuthHeader(req: Request) {
  const m = (req.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)
  if (!m) return null
  try {
    const asCaller = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false }, global: { fetch: noStoreFetch, headers: { Authorization: `Bearer ${m[1]}` } } }
    )
    const { data, error } = await asCaller.auth.getUser(m[1])
    if (error || !data?.user) return null
    const { data: admin, error: rpcError } = await asCaller.rpc('is_admin')
    return !rpcError && admin === true ? data.user : null
  } catch {
    return null
  }
}
