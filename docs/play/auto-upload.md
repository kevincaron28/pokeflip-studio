# Automatic Play uploads

A `v*` tag builds the signed bundle (Android workflow, `release-aab` job). When the repo secret
`PLAY_SERVICE_ACCOUNT_JSON` is set, the same job uploads it to the **internal testing** track, which only the
testers on that list see. Without the secret the job only keeps the bundle as a run artifact, as before. The job
prints the version code and SHA-256 of the signed bundle on the run's page.

No tag reaches the public by itself (Kevin, 2026-12-26: private test first). After the phone check, and on the
owner's yes, promote that same bundle in Play Console: Testing, Internal testing, **Promote release**, Production.
Do not build it again: Play refuses a version code it already has.

## Release notes
Before tagging, update `mobile/play/whatsnew/whatsnew-en-US` and `whatsnew-fr-CA` (the listing languages are en-US and fr-CA) (500 characters max each).
They are sent with every upload, so stale notes would ship again.

## One-time setup (owner)
1. Google Cloud console, the project linked to the Play developer account (or a new one): enable the
   **Google Play Android Developer API**.
2. IAM and admin, Service accounts: create one (e.g. `cardstead-play-upload`), then Keys, Add key, JSON. The
   file downloads once; keep it out of the repo.
3. Play Console, Users and permissions, Invite new users: the service account's email, app access to
   Cardstead, permission **Release apps to testing tracks** only.
4. GitHub repo Settings, Secrets and variables, Actions, New repository secret: `PLAY_SERVICE_ACCOUNT_JSON`,
   value = the whole JSON file's text. Then delete the downloaded file or store it with the signing key.

The version code comes from the tag (v4.10.0 -> 41000), so each tag must be higher than the last upload.
