import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseJsonBody,
  validateEmail,
  validatePositiveInt,
  validateSameOrigin,
  validateString,
  validateUsername,
} from "@backend/middleware/validation";

function makeReq({ method = "POST", headers = {}, body = "{}" } = {}) {
  const headerMap = new Map(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)])
  );
  return {
    method,
    headers: {
      get: (name) => headerMap.get(name.toLowerCase()) ?? null,
    },
    json: async () => JSON.parse(body),
  };
}

describe("validation middleware", () => {
  describe("validateSameOrigin", () => {
    it("allows matching Origin and Host", () => {
      const req = makeReq({
        method: "POST",
        headers: { host: "localhost:3000", origin: "http://localhost:3000" },
      });
      assert.equal(validateSameOrigin(req), true);
    });

    it("allows matching Origin and X-Forwarded-Host", () => {
      const req = makeReq({
        method: "PATCH",
        headers: {
          host: "internal:3000",
          "x-forwarded-host": "rudra.example.com, proxy.local",
          origin: "https://rudra.example.com",
        },
      });
      assert.equal(validateSameOrigin(req), true);
    });

    it("rejects mismatched Origin", () => {
      const req = makeReq({
        method: "POST",
        headers: { host: "localhost:3000", origin: "https://evil.example.com" },
      });
      assert.equal(validateSameOrigin(req), false);
    });

    it("falls back to matching Referer when Origin is absent", () => {
      const req = makeReq({
        method: "DELETE",
        headers: { host: "localhost:3000", referer: "http://localhost:3000/profile" },
      });
      assert.equal(validateSameOrigin(req), true);
    });

    it("rejects mismatched Referer when Origin is absent", () => {
      const req = makeReq({
        method: "PUT",
        headers: { host: "localhost:3000", referer: "https://attacker.test/csrf" },
      });
      assert.equal(validateSameOrigin(req), false);
    });

    it("rejects state-changing requests missing both Origin and Referer", () => {
      for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
        const req = makeReq({ method, headers: { host: "localhost:3000" } });
        assert.equal(validateSameOrigin(req), false, `Expected ${method} without Origin/Referer to fail`);
      }
    });

    it("rejects requests missing Host header", () => {
      const req = makeReq({ method: "POST", headers: { origin: "http://localhost:3000" } });
      assert.equal(validateSameOrigin(req), false);
    });

    it("allows GET requests without Origin/Referer when Host is present", () => {
      const req = makeReq({ method: "GET", headers: { host: "localhost:3000" } });
      assert.equal(validateSameOrigin(req), true);
    });
  });

  describe("parseJsonBody", () => {
    it("parses valid JSON object within size limit", async () => {
      const req = makeReq({
        headers: { "content-length": "25" },
        body: JSON.stringify({ message: "hello" }),
      });
      const res = await parseJsonBody(req);
      assert.deepEqual(res.data, { message: "hello" });
      assert.equal(res.errorResponse, undefined);
    });

    it("rejects payloads exceeding 64KB with 413", async () => {
      const req = makeReq({
        headers: { "content-length": String(64 * 1024 + 1) },
        body: "{}",
      });
      const res = await parseJsonBody(req);
      assert.equal(res.errorResponse.status, 413);
    });

    it("rejects arrays and primitives with 400", async () => {
      const arrReq = makeReq({ body: "[1, 2, 3]" });
      const arrRes = await parseJsonBody(arrReq);
      assert.equal(arrRes.errorResponse.status, 400);

      const primReq = makeReq({ body: '"just a string"' });
      const primRes = await parseJsonBody(primReq);
      assert.equal(primRes.errorResponse.status, 400);
    });

    it("rejects malformed JSON with 400", async () => {
      const req = makeReq({ body: "{bad json" });
      const res = await parseJsonBody(req);
      assert.equal(res.errorResponse.status, 400);
    });
  });

  describe("validatePositiveInt & validateString", () => {
    it("validates positive integers only", () => {
      assert.equal(validatePositiveInt(1), 1);
      assert.equal(validatePositiveInt("42"), 42);
      assert.equal(validatePositiveInt(0), null);
      assert.equal(validatePositiveInt(-5), null);
      assert.equal(validatePositiveInt(3.14), null);
      assert.equal(validatePositiveInt(null), null);
    });

    it("trims and enforces string bounds", () => {
      assert.equal(validateString("  hello  ", { minLength: 1, maxLength: 10 }), "hello");
      assert.equal(validateString("   ", { minLength: 1 }), null);
      assert.equal(validateString("abcdef", { minLength: 1, maxLength: 5 }), null);
      assert.equal(validateString(12345, { minLength: 1 }), null);
    });

    it("validates usernames (3-30 alphanumeric/underscore)", () => {
      assert.equal(validateUsername("  Rudra_2  "), "Rudra_2");
      assert.equal(validateUsername("ab"), null);
      assert.equal(validateUsername("bad user!"), null);
      assert.equal(validateUsername("a".repeat(31)), null);
    });

    it("validates and normalizes email addresses", () => {
      assert.equal(validateEmail("  User.Name@Gmail.COM "), "user.name@gmail.com");
      assert.equal(validateEmail("not-an-email"), null);
      assert.equal(validateEmail("a..b@gmail.com"), null);
      assert.equal(validateEmail("a@b.c"), null);
    });
  });
});
