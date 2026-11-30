// Best-effort, per-instance rate limiter for serverless handlers.
// It slows brute-force and spam on a warm instance. It is not a substitute
// for an edge limit (Vercel Firewall or Upstash) if abuse becomes real.
const buckets = new Map();
export function clientIp(req) {
  return String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
}
export function rateLimited(req, name, limit, windowMs = 60_000) {
  const now = Date.now();
  const key = `${name}:${clientIp(req)}`;
  if (buckets.size > 5000) for (const [k, v] of buckets) if (now > v.resetAt) buckets.delete(k);
  const entry = buckets.get(key);
  if (!entry || now > entry.resetAt) { buckets.set(key, { count: 1, resetAt: now + windowMs }); return false; }
  entry.count += 1;
  return entry.count > limit;
}
