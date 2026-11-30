import type { EmailConfig } from "next-auth/providers/email";

/**
 * Magic links point here instead of at the Auth.js callback. Mail security
 * scanners (Outlook Safe Links, Zoho, Mimecast, Proofpoint...) open every link
 * in an incoming email, and the callback signs in on a plain GET, so a scanner
 * used to spend the one-time token before the user clicked. The page only asks
 * the user to confirm; the token is spent when they press the button, which
 * submits a POST that scanners do not send.
 */
export const CONFIRM_SIGN_IN_PATH = "/confirm-sign-in";

/** Where the confirm button posts to. It redirects to the stored callback. */
export const CONFIRM_SIGN_IN_ACTION_PATH = "/confirm-sign-in/continue";

const AUTH_CALLBACK_PREFIX = "/api/auth/callback/";

/**
 * Turns the Auth.js callback URL into the confirm page URL. Only the callback's
 * path and query travel in the link, so the page can never be pointed at
 * another site.
 */
export function toConfirmSignInUrl(callbackUrl: string): string {
  const callback = new URL(callbackUrl);
  const confirm = new URL(CONFIRM_SIGN_IN_PATH, callback.origin);
  confirm.searchParams.set("callback", `${callback.pathname}${callback.search}`);
  return confirm.toString();
}

/**
 * Returns the callback path when it is a same-site Auth.js callback, otherwise
 * null. The prefix check also rules out protocol-relative ("//host") and
 * absolute URLs.
 */
export function safeSignInCallback(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value.startsWith(AUTH_CALLBACK_PREFIX) ? value : null;
}

/**
 * Wraps an email provider so the link it sends opens the confirm page. The
 * provider's own sender (Resend or SMTP) still builds and sends the email.
 */
export function withSignInConfirmation<P extends EmailConfig>(provider: P): P {
  const send = provider.sendVerificationRequest;
  return {
    ...provider,
    sendVerificationRequest: (params) =>
      send({ ...params, url: toConfirmSignInUrl(params.url) }),
  };
}
