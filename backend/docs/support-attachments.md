# Customer support images: rollout and operations

This path accepts one JPEG, PNG, or WebP image per customer message, with an
optional caption. It does not send email. The app does not retain the supplied
filename. Message logs and list responses carry no image data or object paths.
Only the customer who owns the conversation and verified staff with
`support.read` can fetch image bytes from the BTCBOX API. The server uses its
existing Supabase service credential; neither that credential nor public or
signed object URLs are sent to clients. Downloads are private and not cached.

## Rollout

1. Review `backend/supabase/operations/support-attachments-bucket.sql` and run it
   in an approved staging project. Inspect **all** existing `storage.objects`
   policies, including permissive policies that apply across buckets. No regular
   authenticated or anonymous identity may list, read, or write this bucket.
2. Verify staging using only approved test customers and staff, and local
   fixtures for anonymous/no-permission isolation. Confirm file sanitization,
   successful reads by authorized participants, and ordinary text sends while
   attachments are unavailable.
3. Only following release approval, provision the production bucket with
   identical settings. Enable new uploads using the server-only environment
   flag `BTCBOX_SUPPORT_ATTACHMENTS_ENABLED=1`. Do not expose this credential
   or flag in a browser environment. The capability endpoint independently
   checks bucket privacy and limits before displaying the upload control.
4. To pause **new uploads**, unset the flag and redeploy. Text messaging remains
   independent; authorized reads of already-stored images remain available.

## Retention and limits

The maximum decoded image size is 700 KiB; the existing API adapter retains its
1 MiB JSON limit. Raster headers and dimensions are checked before upload. Each
account may commit up to 30 image messages per 24-hour window, independently of
text sends. The normal customer/staff history windows still apply. Attachment
objects referenced by messages trimmed from the retained thread are removed on
a best-effort basis after database commit.

An interruption after upload or an ambiguous database reply can leave a
private, unreferenced object. Operators should reconcile periodically using the
Storage API: compare private object keys against current
`users[*].support_messages[*].attachment.object_key` references, exclude every
referenced key, and remove only unreferenced objects more than 24 hours old.
Review a dry run before cleanup. Do not delete rows through the Storage SQL
tables directly; do not log filenames, attachments, or signed URLs. The feature
must stay off if the bucket privacy and data-retention procedure are not ready.

References: [private bucket rules](https://supabase.com/docs/guides/storage/buckets/fundamentals)
and [authenticated downloads](https://supabase.com/docs/guides/storage/serving/downloads).
