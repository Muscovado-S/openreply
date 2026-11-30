# Troubleshooting

How to find out where a comment stopped when a campaign did not answer it. Work through the checks in order. Each one tells you whether the comment got past that stage.

A comment goes through four stages:

1. **Meta delivers it.** Meta sends a webhook to `/api/webhook`. If the webhook is missed, the polling reconciler in the worker reads recent comments from the Graph API instead.
2. **OpenReply accepts it.** The webhook is matched to a connected account and saved as a `WebhookEvent` row, and a job is queued.
3. **The worker matches it.** The worker compares the comment against the account's active campaigns.
4. **The worker sends.** The public reply and the DM go out, and the result is saved as a `DmLog` row. These rows are what the DM Logs page shows.

## Where to look

| Place | What it tells you |
| --- | --- |
| `/api/health` | Whether the database, Redis, the queue and the worker heartbeat are healthy. If `worker.healthy` is false, nothing is sent, even though webhooks still arrive. |
| **DM Logs** page | One row per comment that matched a campaign, with its status and error. |
| **Diagnostics** page | Worker health, queue counts, worker alerts, DM failures and skips, failed webhooks, token refresh failures and the operational event timeline. |
| `WebhookEvent` table | Every webhook OpenReply accepted for a connected account, with its raw payload. |
| `DmLog` table | The same rows as DM Logs, plus fields the page does not show, such as `attempts`, `publicReplySentAt` and `dmDeliveryUnconfirmed`. |
| `OperationalEvent` table | Worker crashes, rejected webhook signatures and the polling reconciler's sweep logs. |
| Web app logs (Vercel) | Whether Meta sent a `POST /api/webhook` at all. |
| Worker logs (Railway or your host) | Lines starting with `[DM Worker]`, including Meta API errors. |

## A comment got no reply

### 1. Is the worker running?

Open `/api/health`. If `worker.healthy` is false, start the worker or fix its connection to Redis first. Nothing else on this page matters until the worker is healthy.

### 2. Did a DM Logs row appear?

Find the comment on the DM Logs page.

- **There is a row.** The comment arrived and matched a campaign. Go to [Reading a DM Logs row](#reading-a-dm-logs-row).
- **There is no row.** Either the comment never reached OpenReply, or it reached it but matched no campaign. Continue with step 3.

### 3. Did the comment reach OpenReply?

Check the `WebhookEvent` table for a row created around the time of the comment, and look for the comment ID or text in its `payload`.

- **A row is there.** The comment arrived, but no active campaign matched it. Go to step 4.
- **No row, but the web app logs show a `POST /api/webhook` at that time.** OpenReply received the webhook but dropped it. Check:
  - The **Diagnostics** timeline for "Webhook signature verification failed". This means neither `FACEBOOK_APP_SECRET` nor `INSTAGRAM_APP_SECRET` is the secret of the app that signs the webhooks. Instagram Login apps sign with the Instagram app secret, Unified login apps with the app secret under App settings, Basic.
  - Whether the account in the payload's `entry[].id` is connected in Settings. Webhooks for accounts that are not connected are ignored without a row. If the account was connected with a very old build, see [the account ID trap](setup.md#the-account-id-trap-informational).
- **No request at all.** Meta did not send the webhook. Go to [Meta is not sending anything](#meta-is-not-sending-anything).

### 4. Why did no campaign match?

A comment only creates a DM Logs row when a campaign matches it. Check that:

- The campaign is active.
- The campaign is bound to this post, or is set to any post. A comment on an ad is matched against the post the ad was created from.
- The comment contains one of the campaign's keywords. With whole-word matching on, `TEST` does not match `TESTING`.
- The comment was not written by the connected account itself. OpenReply ignores the account's own comments on purpose, because Instagram rejects a private reply to yourself. Always test from a second account.

## It works with my test account but not for real commenters

The usual cause is the app's access level, not OpenReply.

- **The app is still in Development mode.** In Development mode Meta does not deliver real comment webhooks, and the Graph API also returns an empty comment list (`data: []`) without any error, even when the post shows comments. The polling reconciler then finds nothing either, so the comment leaves no trace anywhere. Publish the app ([Step 9](setup.md#step-9-publish-the-app)). Reported in issue #64.
- **The app has only Standard Access.** A published app without App Review still acts only for accounts that have a role on the app. See [Publishing is not Advanced Access](setup.md#publishing-is-not-advanced-access-every-account-still-needs-a-role-on-the-app) and [Letting other people use your instance](setup.md#letting-other-people-use-your-instance).

## Meta is not sending anything

If the web app logs show no `POST /api/webhook` when a comment is posted:

- The app is not published. See [Step 9](setup.md#step-9-publish-the-app).
- The webhook callback URL is not your primary domain. Meta does not reliably follow the redirect from a non-primary domain. See [Step 8](setup.md#step-8-configure-the-webhook).
- The `comments` field is not subscribed on the webhook, or the account shows "Webhook pending" in Settings. Connect the account again.
- The commenting account has no role on the app and the app has no Advanced Access.

The console **Test** button in the Meta dashboard sends events even in Development mode, so a working test only proves that the URL and verify token are right.

## Reading a DM Logs row

| Status | Meaning | What to do |
| --- | --- | --- |
| Sent | The DM was sent. | If the commenter says nothing arrived, check their message requests folder. |
| Failed | Meta refused the send. The row shows Meta's error. | See [Common errors](#common-errors). The worker retries a failed comment up to 3 times. |
| Pending | The worker is still processing the comment, or is holding it for a later send slot. The error column says which ("Waiting for its send slot", "retry scheduled"). | Wait. If it stays pending, check `/api/health` and the worker logs. |
| Rate limited | The DM was skipped because the hourly cap was reached or Instagram was throttling the account. | If it happens often, space your DMs out (see `COMMENT_DM_MAX_PER_HOUR` in [setup](setup.md#environment-variables)). |
| Plan limit | The workspace reached its monthly DM limit. | Raise the limit or wait for the next month. |
| Dedup | Another campaign already sent this comment's DM. Instagram allows only one private reply per comment. | Make sure only one campaign matches the comment if you expect a specific DM. |

Open the row for its error message, or read `errorMessage` in the `DmLog` table.

## Common errors

| Error | Cause | Fix |
| --- | --- | --- |
| `Unsupported request - method type: get [code=100]` | The account has no role on the app. | [Publishing is not Advanced Access](setup.md#publishing-is-not-advanced-access-every-account-still-needs-a-role-on-the-app). |
| `The action is invalid since it's not the thread owner [code=100 sub=2534037]` | Another DM tool still owns the conversation, so button taps fail. | [Migrating from ManyChat](setup.md#migrating-from-manychat-or-another-dm-tool-give-openreply-control-of-conversations). |
| `No Instagram account is assigned to this login` or `code=100 sub=33` | The Unified login configuration is missing `business_management`. | [Apps that only offer Unified login](setup.md#apps-that-only-offer-unified-login), step 2. |
| `No Instagram access token available` | The account's token is missing or could not be read. | Connect the account again. Make sure `ENCRYPTION_KEY` is the same on the web app and the worker. |
| Token refresh failures on the Diagnostics page | The token expired or was revoked. | Connect the account again. Instagram Login tokens need the daily refresh cron (`CRON_SECRET`). Unified login tokens cannot be refreshed. |

## Reporting an issue

If you are still stuck, open an issue with:

- How the account is connected: direct Meta with Instagram Login, direct Meta with Unified login, or Zernio.
- Whether the app is published.
- What the checks above showed: whether a `POST /api/webhook` arrived, whether a `WebhookEvent` row exists, and the DM Logs status and error.

Remove access tokens, secrets and commenters' personal data from anything you paste.
