import { safeSignInCallback } from "@/lib/sign-in-confirmation";

/**
 * The confirm page's button posts here. A 303 sends the browser on to the
 * Auth.js callback with a GET, which spends the token and signs the user in.
 * The Location is a relative path, so it stays on whatever host the user is
 * on, including behind a reverse proxy. Anything that is not a same-site
 * Auth.js callback goes back to /login.
 */
export async function POST(request: Request): Promise<Response> {
  let callback: string | null = null;
  try {
    const form = await request.formData();
    callback = safeSignInCallback(form.get("callback"));
  } catch {
    callback = null;
  }

  return new Response(null, {
    status: 303,
    headers: {
      Location: callback ?? "/login",
      "Cache-Control": "no-store",
    },
  });
}
