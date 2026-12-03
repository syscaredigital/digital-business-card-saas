#!/usr/bin/env bash
set -euo pipefail
[[ $(id -u) == 0 ]]
docker inspect syncecard-prod-app syncecard-preview-app syncecard-preview-caddy >/dev/null
source_dir=$(cd "$(dirname "$0")" && pwd)
bash -n "$source_dir/release.sh"
install -m 0750 "$source_dir/release.sh" /usr/local/sbin/syncecard-release
cat >/etc/systemd/system/syncecard-release.service <<'UNIT'
[Unit]
Description=Deploy verified SyncEcard main image
After=docker.service network-online.target
Requires=docker.service
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/syncecard-release auto
TimeoutStartSec=15min
UNIT
cat >/etc/systemd/system/syncecard-release.timer <<'UNIT'
[Unit]
Description=Check GitHub for a verified SyncEcard release
[Timer]
OnActiveSec=1min
OnUnitInactiveSec=5min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
echo "Release command installed. Preview and promote your first release before enabling the timer."
