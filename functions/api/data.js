// GET  /api/data   任何人都能读（内容本来就公开）
// POST /api/data   必须带 Authorization: Bearer <LOVE_TOKEN>
// 整份网站配置以一个 JSON 存在 D1 的 love_doc 表里（只有 id = 1 这一行）

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS'
    }
  });
}

export function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-max-age': '86400'
    }
  });
}

function authorized(request, env) {
  const auth = request.headers.get('authorization') || '';
  return !!env.LOVE_TOKEN && auth === 'Bearer ' + env.LOVE_TOKEN;
}

export async function onRequestGet({ env }) {
  try {
    const row = await env.DB
      .prepare('SELECT data, updated_at, updated_by FROM love_doc WHERE id = 1')
      .first();
    if (!row) return json({ data: {}, updatedAt: null, updatedBy: '' });
    let data = {};
    try { data = JSON.parse(row.data || '{}'); } catch (e) { data = {}; }
    return json({ data, updatedAt: row.updated_at, updatedBy: row.updated_by || '' });
  } catch (e) {
    return json({ error: 'db_error', message: String((e && e.message) || e) }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!authorized(request, env)) return json({ error: 'unauthorized' }, 401);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }

  const payload = body && body.data;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return json({ error: 'no_data' }, 400);
  }

  const text = JSON.stringify(payload);
  // D1 单行有大小上限，留足余量
  if (text.length > 900000) return json({ error: 'too_large', size: text.length }, 413);

  const by = String((body && body.by) || '').slice(0, 40);
  const now = new Date().toISOString();

  try {
    await env.DB.prepare(
      'INSERT INTO love_doc (id, data, updated_at, updated_by) VALUES (1, ?, ?, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by'
    ).bind(text, now, by).run();
  } catch (e) {
    return json({ error: 'db_error', message: String((e && e.message) || e) }, 500);
  }

  return json({ ok: true, updatedAt: now, size: text.length });
}
