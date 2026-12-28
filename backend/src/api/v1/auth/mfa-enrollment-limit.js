const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 20;
const MAX_BUCKETS = 10000;
const buckets = new Map();

/** Called only after the backend verifies the token signature. */
function consumeEnrollmentLimit(userId) {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetAt) buckets.delete(key);
  }
  const key = String(userId);
  let bucket = buckets.get(key);
  if (!bucket) {
    if (buckets.size >= MAX_BUCKETS) return false;
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, bucket);
  }
  if (bucket.count >= MAX_REQUESTS) return false;
  bucket.count += 1;
  return true;
}

function clearEnrollmentLimitsForTests() {
  if (process.env.NODE_ENV === 'test') buckets.clear();
}

module.exports = { consumeEnrollmentLimit, clearEnrollmentLimitsForTests };
