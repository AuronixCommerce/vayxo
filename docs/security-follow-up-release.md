# Security follow-up release checklist

This change closes three identified issues: the public profile directory could contain optional birthdates; alternate direct-chat IDs could sidestep a block; clients could forge reply counts or read the old global counter map. No production records were inspected or migrated during the audit.

## Coordinated release

1. Verify the current production revision, validate the preview build, and compare every changed rules namespace against the live Firebase rules. Preserve all unrelated namespaces (including `tickets`) because the database is shared. Obtain explicit release authorization.
2. Publish the tested rules. The new rules prevent clients from adding or modifying birthdays in public profiles, allow a legacy value to remain unchanged until migrated, and permit an owner to remove it. The new owner-only profile path supports atomic migration. Old app builds cannot write old counts; posting still works. For a short interval old feed counts may appear as zero until refreshed.
3. Before deploying the new app, in a coordinated maintenance window, identify and approve only the actual VAYROX account UIDs. Run `node --experimental-strip-types scripts/migrate-vayrox-birthdays.mjs --dry-run <approved UID> [...]`. This reads only narrowly scoped fields, no birthday values or UIDs are printed. Review aggregate conflicts/invalid/missing-profile counts before any write. If approved, run `--apply` with the exact same list, with the new rules already live and before enabling any new clients. Do not run on unknown or other-project accounts. Existing records must be migrated for the historical exposure to be closed; a user's profile editor can move that user's own value when saved. No claim of removal of legacy exposure until verified. Never overwrite conflicting private values; resolve with account owner.
4. Verify no legacy birthdays remain on the approved account list, then merge and confirm production readiness; smoke-test profile editor, existing/new direct chat and blocks on synthetic accounts, reply counts, edits, and server delete. Do not use real private conversations for testing. If a legacy direct conversation lacks the expected initiator/recipient fields, it is read-only for send/preview controls pending verified migration. Historical orphan reply-index entries may need a separate narrowly scoped integrity repair; do not infer they exist in production.
5. Roll forward if an issue appears; do not loosen the root rules. If preview/build fails keep the last known good app. Re-test actual account workflows with explicit owner permission; no moderation writes against real users.

## Reproduce locally

Use a disposable demo project and emulators only:

```sh
npx firebase-tools@14.22.0 emulators:exec --config qa.firebase.json --only auth,database --project demo-vayrox-qa 'node --experimental-strip-types scripts/check-birthday-privacy-emulator.mjs && node scripts/check-dm-rules-emulator.mjs && node scripts/check-post-rules-emulator.mjs'
node --experimental-strip-types scripts/check-post-deletion.mjs
npx tsc --noEmit
```

The fixture scripts use local URLs only. No production data, credentials, or endpoints are needed.
