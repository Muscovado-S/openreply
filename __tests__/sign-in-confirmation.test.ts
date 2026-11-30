import { describe, expect, it, vi } from "vitest";
import type { EmailConfig } from "next-auth/providers/email";
import {
  safeSignInCallback,
  toConfirmSignInUrl,
  withSignInConfirmation,
} from "@/lib/sign-in-confirmation";
import { POST } from "../app/confirm-sign-in/continue/route";

const CALLBACK =
  "https://app.example.com/api/auth/callback/resend?callbackUrl=%2Fdashboard&token=abc123&email=you%40example.com";
const CALLBACK_PATH =
  "/api/auth/callback/resend?callbackUrl=%2Fdashboard&token=abc123&email=you%40example.com";

function postForm(fields: Record<string, string>): Request {
  return new Request("https://app.example.com/confirm-sign-in/continue", {
    method: "POST",
    body: new URLSearchParams(fields),
  });
}

describe("magic link confirmation", () => {
  it("points the emailed link at the confirm page, not the callback", () => {
    const url = new URL(toConfirmSignInUrl(CALLBACK));

    expect(url.origin).toBe("https://app.example.com");
    expect(url.pathname).toBe("/confirm-sign-in");
    expect(url.searchParams.get("callback")).toBe(CALLBACK_PATH);
  });

  it("only accepts same-site Auth.js callbacks", () => {
    expect(safeSignInCallback(CALLBACK_PATH)).toBe(CALLBACK_PATH);
    expect(safeSignInCallback("https://evil.example/api/auth/callback/resend")).toBeNull();
    expect(safeSignInCallback("//evil.example/api/auth/callback/resend")).toBeNull();
    expect(safeSignInCallback("/dashboard")).toBeNull();
    expect(safeSignInCallback(undefined)).toBeNull();
  });

  it("keeps the provider's own sender and only swaps the link", async () => {
    const send = vi.fn();
    const provider = { id: "resend", sendVerificationRequest: send } as unknown as EmailConfig;
    const params = {
      identifier: "you@example.com",
      url: CALLBACK,
      token: "abc123",
    } as unknown as Parameters<EmailConfig["sendVerificationRequest"]>[0];

    await withSignInConfirmation(provider).sendVerificationRequest(params);

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: "you@example.com",
        url: toConfirmSignInUrl(CALLBACK),
      })
    );
  });

  it("sends the confirmed sign-in on to the callback with a relative 303", async () => {
    const response = await POST(postForm({ callback: CALLBACK_PATH }));

    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe(CALLBACK_PATH);
  });

  it("sends anything that is not a same-site callback back to /login", async () => {
    for (const callback of ["https://evil.example/", "//evil.example/x", "/dashboard"]) {
      const response = await POST(postForm({ callback }));
      expect(response.status).toBe(303);
      expect(response.headers.get("Location")).toBe("/login");
    }
    const empty = await POST(postForm({}));
    expect(empty.headers.get("Location")).toBe("/login");
  });
});
