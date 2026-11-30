const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { url } = await req.json()
    const u = new URL(String(url).replace(/^webcal:\/\//i, 'https://'))
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('bad url')
    const r = await fetch(u.toString(), { headers: { 'User-Agent': 'calendar-fetch/1.0', Accept: 'text/calendar,*/*' }, redirect: 'follow' })
    const text = await r.text()
    if (!r.ok) return new Response(JSON.stringify({ error: `Calendar server returned ${r.status}` }), { status: 502, headers: { ...cors, 'Content-Type': 'application/json' } })
    if (text.length > 8_000_000) throw new Error('calendar too large')
    return new Response(JSON.stringify({ text }), { headers: { ...cors, 'Content-Type': 'application/json' } })
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as Error).message || e) }), { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } })
  }
})
