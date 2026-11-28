import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.115.0';
import { json } from '../_shared/server.ts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const shortText = (value: unknown, max: number) => typeof value === 'string' && value.trim().length <= max ? value.trim() : '';

export async function circleAction(admin: SupabaseClient, userId: string, body: Record<string, unknown>, isAllowed: (text: string) => Promise<boolean>) {
  async function checked<T>(operation: PromiseLike<{ data: T; error: unknown }>) {
    const { data, error } = await operation;
    if (error) throw error;
    return data;
  }
  const { action } = body;
  const membership = await checked(admin.from('premium_circle_members').select('circle_id')
    .eq('user_id', userId).maybeSingle());

  if (action === 'circle_create' || action === 'circle_join') {
    if (membership) return json({ error: 'Leave your current circle before joining another.' }, 409);
    const alias = shortText(body.alias, 32);
    const label = shortText(body.name, 60);
    const code = shortText(body.code, 36);
    if (!alias || (action === 'circle_create' ? !label : !uuid.test(code))) {
      return json({ error: 'Enter a display name and valid circle details.' }, 400);
    }
    if (!await isAllowed(action === 'circle_create' ? `${alias}\n${label}` : alias)) {
      return json({ error: 'Choose a different display name or circle name.' }, 422);
    }
    const result = await checked(action === 'circle_create'
      ? admin.rpc('create_premium_circle', { p_user: userId, p_name: label, p_alias: alias })
      : admin.rpc('join_premium_circle', { p_user: userId, p_code: code, p_alias: alias }));
    if (result === false) return json({ error: 'This invitation is unavailable or you already joined a circle.' }, 409);
    return json({ saved: true });
  }

  if (!membership) return action === 'circle_read'
    ? json({ circle: null, posts: [] }) : json({ error: 'Join a circle first.' }, 404);
  const circleId = membership.circle_id;
  const circle = await checked(admin.from('premium_circles').select('name,owner_id,invite_code').eq('id', circleId).maybeSingle());
  if (!circle) return json({ error: 'This circle is unavailable.' }, 404);
  const owner = circle.owner_id === userId;

  if (action === 'circle_read') {
    const [members, posts, blocks] = await Promise.all([
      checked(admin.from('premium_circle_members').select('user_id,alias').eq('circle_id', circleId)),
      checked(admin.from('premium_circle_posts').select('id,author_id,text,created_at').eq('circle_id', circleId)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(40)),
      checked(admin.from('premium_circle_blocks').select('user_id,blocked_id')
        .or(`user_id.eq.${userId},blocked_id.eq.${userId}`)),
    ]);
    if (!members || !posts || !blocks) throw new Error('Circle feed unavailable.');
    const aliases = new Map(members.map(member => [member.user_id, member.alias]));
    if (!aliases.has(userId)) return json({ circle: null, posts: [] });
    const excluded = new Set(blocks.map(block => block.user_id === userId ? block.blocked_id : block.user_id));
    return json({
      circle: { name: circle.name, owner, inviteCode: owner ? circle.invite_code : null },
      posts: posts.filter(post => aliases.has(post.author_id) && !excluded.has(post.author_id)).reverse().map(post => ({
        id: post.id, text: post.text, time: post.created_at, alias: aliases.get(post.author_id),
        mine: post.author_id === userId, removable: owner || post.author_id === userId,
      })),
    });
  }
  if (action === 'circle_leave') {
    if (owner) return json({ error: 'Close your circle to remove its shared feed.' }, 403);
    await checked(admin.from('premium_circle_members').delete().eq('circle_id', circleId).eq('user_id', userId));
    return json({ saved: true });
  }
  if (action === 'circle_close') {
    if (!owner || body.confirmed !== true) return json({ error: 'Only the owner can confirm closing this circle.' }, 403);
    await checked(admin.from('premium_circles').delete().eq('id', circleId).eq('owner_id', userId));
    return json({ saved: true });
  }
  if (action === 'circle_rotate') {
    if (!owner) return json({ error: 'Only the owner can replace the invitation.' }, 403);
    await checked(admin.from('premium_circles').update({ invite_code: crypto.randomUUID() }).eq('id', circleId).eq('owner_id', userId));
    return json({ saved: true });
  }
  if (action === 'circle_post') {
    const text = shortText(body.text, 400);
    const id = shortText(body.id, 36);
    if (!text || !uuid.test(id)) return json({ error: 'Write a check-in of 1 to 400 characters.' }, 400);
    const existing = await checked(admin.from('premium_circle_posts').select('id').eq('id', id)
      .eq('circle_id', circleId).eq('author_id', userId).maybeSingle());
    if (existing) return json({ saved: true });
    if (!await isAllowed(text)) return json({ error: 'Edit your check-in before sharing it.' }, 422);
    const posted = await checked(admin.from('premium_circle_posts').upsert({ id, circle_id: circleId, author_id: userId, text },
      { onConflict: 'id', ignoreDuplicates: true }).select('id').maybeSingle());
    if (!posted && !await checked(admin.from('premium_circle_posts').select('id').eq('id', id)
      .eq('circle_id', circleId).eq('author_id', userId).maybeSingle())) return json({ error: 'Could not save this check-in. Edit and try again.' }, 409);
    return json({ saved: true });
  }

  if (action === 'circle_remove_post' || action === 'circle_report' || action === 'circle_block') {
    const postId = shortText(body.id, 36);
    if (!uuid.test(postId)) return json({ error: 'Choose a valid post.' }, 400);
    const post = await checked(admin.from('premium_circle_posts').select('id,author_id,text')
      .eq('id', postId).eq('circle_id', circleId).maybeSingle());
    if (!post) return json({ error: 'This post is no longer available.' }, 404);
    if (action === 'circle_remove_post') {
      if (!owner && post.author_id !== userId) return json({ error: 'You can only remove your own check-ins.' }, 403);
      await checked(admin.from('premium_circle_posts').delete().eq('id', postId).eq('circle_id', circleId));
    } else {
      if (post.author_id === userId) return json({ error: 'Choose another member’s post.' }, 400);
      if (action === 'circle_report') {
        await checked(admin.from('premium_circle_reports').upsert({
          post_id: post.id, reporter_id: userId, author_id: post.author_id, text: post.text,
        }, { onConflict: 'post_id,reporter_id', ignoreDuplicates: true }));
      } else {
        await checked(admin.from('premium_circle_blocks').upsert({ user_id: userId, blocked_id: post.author_id },
          { onConflict: 'user_id,blocked_id', ignoreDuplicates: true }));
      }
    }
    return json({ saved: true });
  }
  return json({ error: 'Unknown circle action.' }, 400);
}
