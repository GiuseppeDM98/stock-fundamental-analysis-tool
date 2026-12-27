import { describe, it, expect } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { plainRouteError, routeErrorStatus } from "@/lib/ai/error-status";

// Builds the SDK's own typed error for a status, the way the client raises it.
function apiError(status: number, type: string) {
  return Anthropic.APIError.generate(status, { type: "error", error: { type, message: "x" } }, undefined, new Headers());
}

describe("plainRouteError", () => {
  const FALLBACK = "It failed because of an error. Try again.";

  it("never answers the error's own text: the route's sentence for a database or SDK failure", () => {
    expect(plainRouteError(new Error("SQLITE_BUSY: database is locked"), FALLBACK)).toBe(FALLBACK);
    expect(plainRouteError(apiError(400, "invalid_request_error"), FALLBACK)).toBe(FALLBACK);
    expect(plainRouteError("not an error", FALLBACK)).toBe(FALLBACK);
  });

  it("says the provider is busy or unreachable in a fixed sentence", () => {
    expect(plainRouteError(apiError(429, "rate_limit_error"), FALLBACK)).toMatch(/provider is busy/);
    expect(plainRouteError(apiError(529, "overloaded_error"), FALLBACK)).toMatch(/provider is busy/);
    expect(plainRouteError(new Anthropic.APIConnectionError({ message: "socket hang up" }), FALLBACK)).toMatch(/connection to the AI provider/);
  });

  it("says the key is missing or refused, where trying again cannot help", () => {
    expect(plainRouteError(apiError(401, "authentication_error"), FALLBACK)).toMatch(/API key is missing or was refused/);
    expect(plainRouteError(apiError(403, "permission_error"), FALLBACK)).toMatch(/API key is missing or was refused/);
    // What the SDK throws before any request when no key is set.
    expect(plainRouteError(new Error("Could not resolve authentication method. Expected either apiKey or authToken to be set."), FALLBACK)).toMatch(/API key is missing or was refused/);
  });

  it("keeps the quote adapter's own messages, Yahoo's rate limit included, not taken for the AI provider's", () => {
    expect(plainRouteError(new Error("Yahoo Finance rate limit reached. Retry in 30-60 seconds."), FALLBACK)).toBe("Yahoo Finance rate limit reached. Retry in 30-60 seconds.");
    expect(plainRouteError(new Error("Ticker not found or unavailable on Yahoo Finance."), FALLBACK)).toBe("Ticker not found or unavailable on Yahoo Finance.");
  });
});

describe("routeErrorStatus", () => {
  it("answers 503 to the provider's 429, whatever its message says", () => {
    const error = apiError(429, "rate_limit_error");
    expect(error).toBeInstanceOf(Anthropic.RateLimitError);
    expect(routeErrorStatus(error)).toBe(503);
  });

  it("answers 503 to a provider overload or server error", () => {
    expect(routeErrorStatus(apiError(529, "overloaded_error"))).toBe(503);
    expect(routeErrorStatus(apiError(500, "api_error"))).toBe(503);
  });

  it("answers 400 to a provider client error", () => {
    expect(routeErrorStatus(apiError(400, "invalid_request_error"))).toBe(400);
  });

  it("keeps the Yahoo adapter's rate-limit error at 503 and anything else at 400", () => {
    expect(routeErrorStatus(new Error("Yahoo Finance rate limit reached. Retry in 30-60 seconds."))).toBe(503);
    expect(routeErrorStatus(new Error("Ticker not found"))).toBe(400);
    expect(routeErrorStatus("not an error")).toBe(400);
  });
});
