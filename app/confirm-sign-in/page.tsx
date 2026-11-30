import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";
import { LogoMark } from "@/components/site/logo";
import { siteClass } from "@/components/site/shell";
import {
  CONFIRM_SIGN_IN_ACTION_PATH,
  safeSignInCallback,
} from "@/lib/sign-in-confirmation";
import "../site.css";

export async function generateMetadata() {
  const { t } = await getI18n();
  return {
    title: t("Confirm sign-in - OpenReply"),
    description: t("Confirm that you want to sign in to OpenReply."),
  };
}

/**
 * Magic links land here. Opening the page spends nothing; the sign-in happens
 * only when the button posts the form, so a mail scanner that opens the link
 * leaves the token for the user. See lib/sign-in-confirmation.ts.
 */
export default async function ConfirmSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callback?: string }>;
}) {
  const { t } = await getI18n();
  const callback = safeSignInCallback((await searchParams).callback);

  return (
    <div className={`${siteClass} auth`}>
      <div style={{ width: "100%", maxWidth: 416 }}>
        <div className="auth-card">
          <div>
            <div className="auth-head">
              <h1 className="wordmark" style={{ fontSize: 32, lineHeight: "40px" }}>
                <LogoMark className="wordmark-mark" />
                <span>OpenReply</span>
              </h1>
              <p className="body-6">
                {callback
                  ? t("Press the button to finish signing in.")
                  : t("This sign-in link is not valid. Request a new one.")}
              </p>
            </div>

            {callback ? (
              <form method="post" action={CONFIRM_SIGN_IN_ACTION_PATH}>
                <input type="hidden" name="callback" value={callback} />
                <button type="submit" className="btn btn-primary button-md">
                  {t("Confirm sign-in")}
                </button>
              </form>
            ) : (
              <Link href="/login" className="btn btn-primary button-md">
                {t("Back to sign in")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
