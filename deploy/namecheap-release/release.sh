#!/usr/bin/env bash
# Installed as /usr/local/sbin/syncecard-release on the new VPS.
set -Eeuo pipefail
umask 077

target=${1:-}
case "$target" in preview|production|auto) ;; *) echo "Usage: syncecard-release preview|production|auto [main-commit]" >&2; exit 2;; esac
repo=https://github.com/syscaredigital/digital-business-card-saas.git
image=ghcr.io/syscaredigital/digital-business-card-saas
state=/opt/syncecard/production
cd "$state"
exec 9>/run/lock/syncecard-release.lock
flock -n 9 || { echo "Another release is running"; exit 1; }
sha=$(git ls-remote --exit-code "$repo" refs/heads/main | cut -f1)
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
if [[ -n ${2:-} && $2 != "$sha" ]]; then
  echo "main changed. Preview its current commit before promoting." >&2
  exit 1
fi
if [[ $target == auto && -f deployed-commit && $(<deployed-commit) == "$sha" ]] &&
   [[ $(docker inspect -f '{{index .Config.Labels "org.syncecard.release"}} {{.State.Health.Status}}' syncecard-prod-app) == "$sha healthy" ]]; then
  exit 0
fi
docker pull "$image:$sha"
id=$(docker image inspect -f '{{.Id}}' "$image:$sha")
proxy=syncecard-preview-caddy
work=$(mktemp -d /run/syncecard-release.XXXXXX)
trap 'rm -rf "$work"' EXIT

deploy() (
  set -Eeuo pipefail
  local stage=$1 net name url
  local -a nets settings
  if [[ $stage == production ]]; then
    net=syncecard-prod-outbound
    name=syncecard-prod-app
    url=https://syncecard.com
    nets=(--network name=syncecard-prod-net --network "name=$net,gw-priority=1")
    settings=(--env-file "$state/app-db.env" --env-file "$state/app-runtime.env")
  else
    net=syncecard-preview-net
    name=syncecard-preview-app
    url=https://vps-preview.syncecard.com
    nets=(--network "$net")
    # Read only from the dedicated preview container. Never print its secrets.
    docker inspect -f '{{json .Config.Env}}' "$name" |
      python3 -c 'import json,sys
for item in json.load(sys.stdin):
    if item.partition("=")[0] in ("PATH","NODE_VERSION","YARN_VERSION"): continue
    if "\n" in item or "\r" in item: sys.exit("Unsupported multiline environment value")
    print(item)' > "$work/preview.env"
    settings=(--env-file "$work/preview.env")
  fi
  local trust
  trust=$(docker inspect -f "{{with index .NetworkSettings.Networks \"$net\"}}{{.IPAddress}}{{end}}" "$proxy")
  [[ -n $trust ]]
  settings+=(-e "TRUST_PROXY=$trust" -e "PUBLIC_APP_URL=$url")
  if [[ $(docker inspect -f '{{.Image}}' "$name") == "$id" ]]; then
    docker exec "$proxy" wget -qO /dev/null "http://$name:5000/ready"
    return
  fi
  # Verify checksums on the existing DB; schema-changing releases require a planned migration.
  docker run --rm "${nets[@]}" "${settings[@]}" --entrypoint node "$id" database/migrate.js --verify
  local previous="$name-previous" candidate="$name-next"
  if docker inspect "$candidate" >/dev/null 2>&1; then
    echo "Previous rollout interrupted; inspect $candidate before retrying." >&2; exit 1
  fi
  docker create --name "$candidate" --restart unless-stopped --init     --label "org.syncecard.release=$sha" "${nets[@]}" "${settings[@]}"     --volumes-from "$name" "$id" >/dev/null
  # Rotation begins only after the candidate was created successfully.
  if docker inspect "$previous" >/dev/null 2>&1; then
    [[ $(docker inspect -f '{{.State.Running}}' "$previous") == false ]]
    docker rm "$previous" >/dev/null
  fi
  local old_id new_id
  old_id=$(docker inspect -f '{{.Id}}' "$name")
  new_id=$(docker inspect -f '{{.Id}}' "$candidate")
  rollback() {
    local rc=$?
    trap - EXIT
    if (( rc != 0 )); then
      echo "Release failed; restoring $stage container." >&2
      docker rm -f "$new_id" >/dev/null || true
      if [[ $(docker inspect -f '{{.Name}}' "$old_id") != "/$name" ]]; then
        docker rename "$old_id" "$name"
      fi
      docker start "$old_id" >/dev/null
    fi
    exit "$rc"
  }
  trap rollback EXIT
  docker stop -t 45 "$old_id" >/dev/null
  docker rename "$old_id" "$previous"
  docker rename "$new_id" "$name"
  docker start "$new_id" >/dev/null
  for attempt in {1..30}; do
    if docker exec "$proxy" wget -qO /dev/null "http://$name:5000/ready"; then
      if [[ $stage != production ]] || curl -fsS --max-time 5           --resolve syncecard.com:443:127.0.0.1 https://syncecard.com/ready >/dev/null; then
        echo "$stage ready at $sha"; return 0
      fi
    fi
    sleep 2
  done
  echo "$name failed readiness" >&2
  exit 1
)
# Preview always exercises the candidate first. Manual promotion pins the reviewed main SHA.
deploy preview
if [[ $target == preview ]]; then echo "Preview commit: $sha"; exit 0; fi
if [[ $target == production && -z ${2:-} ]]; then echo "Supply the previewed commit SHA for production."; exit 2; fi
deploy production
printf '%s\n' "$sha" > "$state/deployed-commit.tmp"
mv "$state/deployed-commit.tmp" "$state/deployed-commit"
