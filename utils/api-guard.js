/**
 * API security & resilience helpers:
 * - Sliding-window rate limiting
 * - Indexer circuit breaker
 * - SSRF-safe URL validation for upstream .torrent downloads
 */

const rateLimitStore = new Map();
const circuitStore = new Map();

const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 3 * 60 * 1000; // 3 minutes

const DEFAULT_ALLOWED_CACHE_HOSTS = new Set(['itorrents.org', 'torrage.info', 'btcache.me']);

/**
 * Lightweight sliding-window rate limiter keyed by client IP / bucket.
 */
export function checkRateLimit(key = 'unknown', { maxRequests = 30, windowMs = 60_000, now = Date.now() } = {}) {
  const bucketKey = String(key || 'unknown');
  let entry = rateLimitStore.get(bucketKey);

  if (!entry) {
    entry = [];
  }

  const cutoff = now - windowMs;
  const recent = entry.filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    rateLimitStore.set(bucketKey, recent);
    const resetAt = recent[0] + windowMs;
    return { allowed: false, remaining: 0, resetAt };
  }

  recent.push(now);
  rateLimitStore.set(bucketKey, recent);

  if (rateLimitStore.size > 2000) {
    const firstKey = rateLimitStore.keys().next().value;
    rateLimitStore.delete(firstKey);
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - recent.length),
    resetAt: recent[0] + windowMs,
  };
}

export function resetRateLimitsForTest() {
  rateLimitStore.clear();
}

/**
 * Circuit breaker helpers for Jackett indexers.
 */
export function isIndexerTripped(indexerId, now = Date.now()) {
  const state = circuitStore.get(indexerId);
  if (!state || !state.openUntil) return false;
  if (now >= state.openUntil) {
    // Half-open: allow next attempt
    circuitStore.set(indexerId, { failures: 0, openUntil: 0, lastLatencyMs: state.lastLatencyMs || 0 });
    return false;
  }
  return true;
}

export function recordIndexerSuccess(indexerId, latencyMs = 0) {
  circuitStore.set(indexerId, { failures: 0, openUntil: 0, lastLatencyMs: latencyMs });
}

export function recordIndexerFailure(indexerId, now = Date.now()) {
  const prev = circuitStore.get(indexerId) || { failures: 0, openUntil: 0, lastLatencyMs: 0 };
  const failures = prev.failures + 1;
  const openUntil = failures >= CIRCUIT_FAILURE_THRESHOLD ? now + CIRCUIT_OPEN_MS : 0;
  circuitStore.set(indexerId, { failures, openUntil, lastLatencyMs: prev.lastLatencyMs });
  return { failures, tripped: openUntil > 0 };
}

export function getIndexerCircuitState(indexerId) {
  return circuitStore.get(indexerId) || { failures: 0, openUntil: 0, lastLatencyMs: 0 };
}

export function resetCircuitBreakersForTest() {
  circuitStore.clear();
}

/**
 * Check if a hostname resolves syntactically to a private, loopback, or link-local IP.
 */
function isPrivateOrLoopbackHost(hostname) {
  const h = (hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h === '0.0.0.0' || h === '::1' || h.endsWith('.local')) return true;

  // IPv4 literal check
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (a === 127) return true; // Loopback
    if (a === 10) return true; // Private 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
    if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata
    if (a === 0) return true;
  }

  // IPv6 private/link-local prefixes
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;

  return false;
}

/**
 * Validate whether an upstream download URL is allowed (SSRF protection).
 * Only permits configured Jackett origins (even if local/internal) and known public torrent caches.
 */
export function isAllowedDownloadUrl(urlStr, allowedOriginsOrHosts = []) {
  if (!urlStr || typeof urlStr !== 'string') return false;

  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const normalizedAllowedOrigins = new Set();
  const normalizedAllowedHosts = new Set(DEFAULT_ALLOWED_CACHE_HOSTS);

  for (const item of allowedOriginsOrHosts) {
    if (!item || typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    try {
      const u = trimmed.includes('://') ? new URL(trimmed) : new URL(`https://${trimmed}`);
      normalizedAllowedOrigins.add(u.origin.toLowerCase());
      normalizedAllowedHosts.add(u.hostname.toLowerCase());
    } catch {
      normalizedAllowedHosts.add(trimmed.toLowerCase());
    }
  }

  // Explicitly configured Jackett origins (such as http://127.0.0.1:9117) are permitted by exact origin
  if (normalizedAllowedOrigins.has(parsed.origin.toLowerCase())) {
    return true;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (isPrivateOrLoopbackHost(hostname)) {
    return false;
  }

  if (normalizedAllowedHosts.has(hostname)) {
    return true;
  }

  for (const allowedHost of normalizedAllowedHosts) {
    if (!isPrivateOrLoopbackHost(allowedHost) && hostname.endsWith(`.${allowedHost}`)) {
      return true;
    }
  }

  return false;
}

export function extractClientIp(request) {
  const forwarded = request?.headers?.get?.('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request?.headers?.get?.('x-real-ip') || 'unknown';
}
