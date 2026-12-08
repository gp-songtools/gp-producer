// GP Producer: RunPod download relay (a Cloudflare Worker).
// RunPod's video server only lets RunPod's own website download its files, so GP Producer cannot fetch a finished lip-sync video by itself.
// This Worker fetches it for the app and hands it back. It only fetches https links on runpod.ai or runpod.io, and only answers the
// GP Producer site. Deploy it once (Cloudflare dashboard: Workers & Pages, Create, Hello World, Edit code, paste this, Deploy), then
// paste its workers.dev address into GP Producer's Settings.

const ALLOWED_ORIGINS = ['https://gp-songtools.github.io', 'http://localhost:5173', 'http://localhost:4173'];

const isRunpodLink = (u) => u.protocol === 'https:' && /(^|\.)runpod\.(ai|io)$/.test(u.hostname);

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const allowed = ALLOWED_ORIGINS.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': allowed ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Expose-Headers': 'Content-Length, Content-Type',
      Vary: 'Origin',
    };
    const say = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return say(405, { error: 'GET only' });
    if (!allowed) return say(403, { error: 'This relay only answers GP Producer.' });

    const params = new URL(request.url).searchParams;
    if (params.has('check')) return say(200, { relay: 'gp-producer-runpod', ok: true });
    let target;
    try {
      target = new URL(params.get('url') || '');
    } catch {
      return say(400, { error: 'Give the RunPod video link as ?url=' });
    }
    if (!isRunpodLink(target)) return say(400, { error: 'Only RunPod links (runpod.ai, runpod.io) are relayed.' });

    const r = await fetch(target.toString(), { redirect: 'follow' });
    if (!r.ok) return say(r.status, { error: `RunPod answered ${r.status}` });
    return new Response(r.body, {
      status: 200,
      headers: { ...cors, 'Content-Type': r.headers.get('Content-Type') || 'video/mp4', ...(r.headers.get('Content-Length') ? { 'Content-Length': r.headers.get('Content-Length') } : {}) },
    });
  },
};
