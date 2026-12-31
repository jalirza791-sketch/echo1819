import { requireAdmin } from './_auth.js';
export async function onRequestGet({ request, env }) {
  try { await requireAdmin(request, env); } catch (e) { return Response.json({ error: e.message }, { status: 401 }); }
  if (!env.DB) return Response.json({ error: 'D1 binding DB is missing' }, { status: 503 });
  const { results = [] } = await env.DB.prepare("SELECT id, title, content, source, status, created_at FROM stories WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100").all();
  return Response.json({ stories: results }, { headers: { 'Cache-Control': 'no-store' } });
}
export async function onRequestPatch({ request, env }) {
  try { await requireAdmin(request, env); } catch (e) { return Response.json({ error: e.message }, { status: 401 }); }
  if (!env.DB) return Response.json({ error: 'D1 binding DB is missing' }, { status: 503 });
  let body; try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const id = Number(body.id);
  const action = body.action;
  if (!Number.isSafeInteger(id) || id < 1 || !['approve', 'reject'].includes(action)) return Response.json({ error: 'Invalid action' }, { status: 400 });
  const story = await env.DB.prepare('SELECT id, title, content, source FROM stories WHERE id = ? AND status = ?').bind(id, 'pending').first();
  if (!story) return Response.json({ error: 'Pending story not found' }, { status: 404 });
  if (action === 'approve') {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO memorials (name, description, event_date, source, approved) VALUES (?, ?, ?, ?, 1)').bind(story.title, story.content, '', story.source),
      env.DB.prepare("UPDATE stories SET status = 'approved' WHERE id = ?").bind(id)
    ]);
  } else {
    await env.DB.prepare("UPDATE stories SET status = 'rejected' WHERE id = ?").bind(id).run();
  }
  return Response.json({ ok: true, status: action === 'approve' ? 'approved' : 'rejected' });
}
