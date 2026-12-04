import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter, rateLimitResponse } from "@backend/middleware/rate-limit";

describe("rate-limit middleware", () => {
  it("allows requests up to maxAttempts and blocks subsequent requests", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 3 });

    assert.equal(limiter.check("user:1").allowed, true);
    assert.equal(limiter.check("user:1").allowed, true);
    assert.equal(limiter.check("user:1").allowed, true);

    const blocked = limiter.check("user:1");
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterMs > 0 && blocked.retryAfterMs <= 60_000);

    // Different key remains independent
    assert.equal(limiter.check("user:2").allowed, true);
  });

  it("resets the window after windowMs has elapsed", (t) => {
    t.mock.timers.enable({ apis: ["Date"] });
    const limiter = createRateLimiter({ windowMs: 10_000, maxAttempts: 2 });

    assert.equal(limiter.check("k").allowed, true);
    assert.equal(limiter.check("k").allowed, true);
    assert.equal(limiter.check("k").allowed, false);

    t.mock.timers.tick(10_001);

    const afterReset = limiter.check("k");
    assert.equal(afterReset.allowed, true);
    assert.equal(afterReset.retryAfterMs, 0);
  });

  it("formats a standard 429 response with Retry-After header", async () => {
    const res = rateLimitResponse(12_300);
    assert.equal(res.status, 429);
    assert.equal(res.headers.get("Retry-After"), "13");
    const body = await res.json();
    assert.equal(body.message, "Too many requests. Please try again later.");
  });
});
