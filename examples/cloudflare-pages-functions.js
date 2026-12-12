/**
 * Cloudflare Pages Functions 示例：网站留言 → D1 落库 → 企业微信群机器人推送
 *
 * 文件位置：functions/api/inquiries.js  → 路由 /api/inquiries
 * 需要的绑定：D1 数据库 DB，环境密钥 WECOM_KEY（wrangler pages secret put WECOM_KEY）
 * 关键点：入库成功就先返回，推送交给 waitUntil，推送失败绞不影响留言本身。
 */

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const clip = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

/** 企业微信群机器人：不校验来源 IP，一条 POST 进群 */
async function pushWecom(key, text) {
  if (!key) return false;
  const res = await fetch(`https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=${key}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ msgtype: 'text', text: { content: text } }),
    signal: AbortSignal.timeout(5000),
  });
  const out = await res.json().catch(() => ({ errcode: -1 }));
  if (out.errcode !== 0) console.warn('wecom push failed', out.errcode, out.errmsg);
  return out.errcode === 0;
}

function formatInquiry(row) {
  return [
    `新留言 · ${row.product_name || '未指定产品'}`,
    `姓名：${row.name}`,
    row.company ? `公司：${row.company}` : '',
    row.country ? `国家：${row.country}` : '',
    `邮箱：${row.email}`,
    row.whatsapp ? `WhatsApp：${row.whatsapp}` : '',
    `需求：${row.message}`,
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 2000); // 企微 text 上限 2048 字节，留余量
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: 'DB_NOT_BOUND' }, 500);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'BAD_JSON' }, 400);
  }

  const row = {
    product_name: clip(body.product_name, 120),
    name: clip(body.name, 80),
    company: clip(body.company, 120),
    country: clip(body.country, 80),
    email: clip(body.email, 160),
    whatsapp: clip(body.whatsapp, 60),
    message: clip(body.message, 2000),
  };
  if (!row.name) return json({ error: 'NAME_REQUIRED' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(row.email)) return json({ error: 'EMAIL_INVALID' }, 400);

  try {
    const res = await env.DB.prepare(
      'INSERT INTO inquiries (product_name, name, company, country, email, whatsapp, message) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(
        row.product_name, row.name, row.company,
        row.country, row.email, row.whatsapp, row.message
      )
      .run();

    const job = pushWecom(env.WECOM_KEY, formatInquiry(row)).catch(() => false);
    if (waitUntil) waitUntil(job); else await job;

    return json({ ok: true, id: res.meta?.last_row_id ?? null });
  } catch (err) {
    return json({ error: 'INQUIRY_FAILED', detail: String(err?.message || err) }, 500);
  }
}
