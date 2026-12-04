// GET /api/photo/<name>  从 KV 读出照片并直接返回二进制
// 照片本身不需要口令：文件名是随机串，不知道名字就猜不到

export async function onRequestGet({ params, env }) {
  const name = String(params.name || '');
  if (!/^[A-Za-z0-9_-]{6,80}\.[A-Za-z0-9]{2,5}$/.test(name)) {
    return new Response('bad name', { status: 400 });
  }

  let obj;
  try {
    obj = await env.PHOTOS.getWithMetadata(name, { type: 'arrayBuffer' });
  } catch (e) {
    return new Response('kv error', { status: 500 });
  }
  if (!obj || !obj.value) return new Response('not found', { status: 404 });

  const ct = (obj.metadata && obj.metadata.ct) || 'image/jpeg';
  return new Response(obj.value, {
    headers: {
      'content-type': ct,
      'cache-control': 'public, max-age=31536000, immutable',
      'access-control-allow-origin': '*'
    }
  });
}
