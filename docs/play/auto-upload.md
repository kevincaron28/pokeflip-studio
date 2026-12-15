# Automatic Play uploads

A `v*` tag builds the signed bundle (Android workflow, `release-aab` job). When the repo secret
`PLAY_SERVICE_ACCOUNT_JSON` is set, the same job uploads it to the **production** track with a full rollout
(managed publishing is off, so it goes live after Google's review). Without the secret the job only keeps the
bundle as a run artifact, as before.

## Release notes
Before tagging, update `mobile/play/whatsnew/whatsnew-en-US` and `whatsnew-fr-CA` (the listing languages are en-US and fr-CA) (500 characters max each).
They are sent with every upload, so stale notes would ship again.

## One-time setup (owner)
1. Google Cloud console, the project linked to the Play developer account (or a new one): enable the
   **Google Play Android Developer API**.
2. IAM and admin, Service accounts: create one (e.g. `cardstead-play-upload`), then Keys, Add key, JSON. The
   file downloads once; keep it out of the repo.
3. Play Console, Users and permissions, Invite new users: the service account's email, app access to
   Cardstead, permission **Release to production, exclude devices, and use Play App Signing** (and
   "Release apps to testing tracks").
4. GitHub repo Settings, Secrets and variables, Actions, New repository secret: `PLAY_SERVICE_ACCOUNT_JSON`,
   value = the whole JSON file's text. Then delete the downloaded file or store it with the signing key.

The version code comes from the tag (v4.10.0 -> 41000), so each tag must be higher than the last upload.
