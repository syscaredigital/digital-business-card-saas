# Releases on the Namecheap VPS

The Verify application workflow builds the existing Dockerfile. Successful pushes to main publish that tested image at ghcr.io/syscaredigital/digital-business-card-saas:<full-commit>. Pull requests run verification. Protect main and review changes that can enter the image.

On the new VPS, install Git and run bash deploy/namecheap-release/install.sh from a reviewed checkout. Root's Docker client needs read access to the package. For private packages, use docker login ghcr.io with a read:packages token associated with a user who can read that package. The timer uses the host's Docker credentials; GitHub Actions has no VPS login.

1. Merge the release setup and wait for the publish job on main.
2. Run syncecard-release preview and visit the password-protected preview domain. Check the new feature and existing card links. The first GitHub release replaces an image built from the old host's source archive, so compare any production-specific changes with the selected commit.
3. Run syncecard-release production FULL_PREVIEWED_COMMIT. Check the production homepage and /ready.
4. Enable automatic releases with systemctl enable --now syncecard-release.timer. View runs with journalctl -u syncecard-release.service. Pause future automatic updates with systemctl disable --now syncecard-release.timer.

The timer polls main every five minutes. If the image has not been published, it retries on the next run. Preview and production share a release lock. The production deployment uses app-db.env and app-runtime.env under /opt/syncecard/production; preview settings come from its dedicated container. Both retain their existing upload mounts. Only application containers rotate. Replacement briefly interrupts requests. A failed startup restores the old container; a previous container is retained after successful rotation. Application rollback cannot undo changes to data.

For a schema change, automatic deployment stops at the read-only migration check. Review pending SQL, back up database and uploads, and rehearse the exact commit's migrations on the preview database. Schedule a write pause for production, apply the reviewed migrations with node database/migrate.js using the candidate image and the production database settings, verify the ledger, then release the candidate. Never seed an existing customer database. A rollback after a schema change needs an application-compatible database or a tested recovery procedure. A future change to container mounts, runtime variables or the notification worker also needs an explicit host configuration update.

If a server restart interrupts rotation, inspect the relevant app, -previous, and -next containers before retrying. Keep the last working container and persistent volumes. Do not remove the Caddy container; it serves production HTTPS.
