const path = '/api/quantum-pleas';
const site = 'https://btcquantumradar.com';

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== path) return json({ error: 'Not found' }, 404);
    const write = request.method === 'POST';
    if (!write && request.method !== 'GET') {
      return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, POST' });
    }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const allowed = local ? url.origin : site;
    const origin = request.headers.get('Origin');
    if ((write || origin !== null) && (origin !== allowed || (!local && url.origin !== 'https://api.btcquantumradar.com'))) {
      return json({ error: 'Forbidden' }, 403);
    }
    // The UI uses simple GET / bodyless POST without credentials or custom headers.
    const cors = { Vary: 'Origin', ...(origin === allowed && { 'Access-Control-Allow-Origin': allowed }) };
    try {
      const sql = write
        ? 'UPDATE quantum_pleas SET count = count + 1 WHERE id = 1 RETURNING count'
        : 'SELECT count FROM quantum_pleas WHERE id = 1';
      const row = await env.DB.prepare(sql).first();
      if (row) return json({ count: row.count }, 200, cors);
    } catch {
      // Never expose database details or invent a count on failure.
    }
    return json({ error: 'Counter unavailable' }, 503, cors);
  },
};
