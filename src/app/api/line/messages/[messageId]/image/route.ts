import { can } from '@/lib/permissions';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';

/**
 * The image a sent LINE message carried, for the inbox thread. Served from
 * the private line-bills bucket through the user's own session, so RLS
 * decides access; a stable URL, so the thread's 15-second refresh does not
 * reload it. A stored image never changes, hence the long private cache.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ messageId: string }> },
) {
  const profile = await getCurrentProfile();
  if (!can(profile?.role, 'tenants:write')) return new Response('Forbidden', { status: 403 });

  const { messageId } = await params;
  const supabase = await createClient();
  const { data: message } = await supabase
    .from('line_messages')
    .select('image_path')
    .eq('id', messageId)
    .maybeSingle();
  if (!message?.image_path) return new Response('Not found', { status: 404 });

  const { data: image } = await supabase.storage.from('line-bills').download(message.image_path);
  if (!image) return new Response('Not found', { status: 404 });

  return new Response(image, {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400, immutable' },
  });
}
