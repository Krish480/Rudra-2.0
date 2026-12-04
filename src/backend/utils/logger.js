/**
 * Lightweight, dependency-free structured logger for Rudra 2.0
 */

export function generateRequestId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID().substring(0, 8)
    : Math.random().toString(36).substring(2, 10);
}

function log(level, message, metadata = {}) {
  // Deep sanitization to prevent accidental secret leakage in logs
  const safeMeta = { ...metadata };
  const sensitiveKeys = ['password', 'token', 'authorization', 'cookie', 'secret', 'apikey'];
  
  for (const key of Object.keys(safeMeta)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      safeMeta[key] = "[REDACTED]";
    }
    // Prevent logging of massive objects/arrays that could crash the logger or contain unexpected PII
    if (typeof safeMeta[key] === 'object' && safeMeta[key] !== null) {
        safeMeta[key] = "[OBJECT]";
    }
  }

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...safeMeta,
  };
  
  if (level === "ERROR" || level === "WARN") {
    console.error(JSON.stringify(entry));
  } else if (level === "INFO") {
    console.info(JSON.stringify(entry));
  } else {
    console.debug(JSON.stringify(entry));
  }
}

export const logger = {
  info: (msg, meta) => log("INFO", msg, meta),
  warn: (msg, meta) => log("WARN", msg, meta),
  error: (msg, meta) => log("ERROR", msg, meta),
  debug: (msg, meta) => process.env.NODE_ENV !== "production" && log("DEBUG", msg, meta),
  generateRequestId,
};
