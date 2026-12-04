// POST /api/upload  必须带 Authorization: Bearer <LOVE_TOKEN>
// 表单字段 file = 图片文件，照片存进 KV，返回可直接用 <img src> 的相对地址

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

export async function onRequestPost({ request, env }) {
  const auth = request.headers.get('authorization') || '';
  if (!env.LOVE_TOKEN || auth !== 'Bearer ' + env.LOVE_TOKEN) {
    return json({ error: 'unauthorized' }, 401);
  }

  let form;
  try { form = await request.formData(); } catch (e) {
    return json({ error: 'bad_form' }, 400);
  }

  const file = form.get('file');
  if (!file || typeof file === 'string') return json({ error: 'no_file' }, 400);
  if (file.size > 8 * 1024 * 1024) return json({ error: 'too_large', size: file.size }, 413);

  const buf = await file.arrayBuffer();
  const rawExt = String(file.name || '').split('.').pop().toLowerCase();
  const ext = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'jpg';
  const name = 'p_' + crypto.randomUUID().replace(/-/g, '') + '.' + ext;

  try {
    await env.PHOTOS.put(name, buf, {
      metadata: { ct: file.type || 'image/jpeg', size: buf.byteLength }
    });
  } catch (e) {
    return json({ error: 'kv_error', message: String((e && e.message) || e) }, 500);
  }

  return json({ url: '/api/photo/' + name, name, size: buf.byteLength });
}
