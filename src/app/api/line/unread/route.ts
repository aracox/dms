import { can } from '@/lib/permissions';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';

/**
 * Unread incoming LINE messages from real tenants, for the sidebar badge.
 * A GET route rather than a Server Action so background polling never queues
 * behind (or ahead of) the user's own saves. 0 for anyone who cannot open the
 * inbox, including a lapsed session -- a badge is not worth a redirect.
 */
export async function GET() {
  const profile = await getCurrentProfile();
  if (!can(profile?.role, 'tenants:write')) return Response.json({ count: 0 });

  const supabase = await createClient();
  const { count } = await supabase
    .from('line_messages')
    .select('id', { count: 'exact', head: true })
    .eq('direction', 'in')
    .eq('is_test', false)
    .is('read_at', null);

  return Response.json({ count: count ?? 0 }, { headers: { 'Cache-Control': 'no-store' } });
}
