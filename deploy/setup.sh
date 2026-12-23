#!/usr/bin/env bash
# Prepares a fresh Ubuntu 24.04 server; safe to run again. Run as root:
#   setup.sh <dns-name> [deploy-key.pub]
# Then put the model key in /etc/leetkob/model.env by hand and run deploy.sh. With a public key, the
# matching private key (a GitHub secret) can run `deploy.sh main --model-env-on-stdin` and nothing
# else, so each deployment from GitHub also writes model.env (README, "Deployment").
set -euo pipefail

SITE=${1:?usage: setup.sh <dns-name>}
NODE_VERSION=v22.23.4
REPO=https://github.com/xyberr81/CSC13114-AWAD-FinalProject.git

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq docker.io docker-compose-v2 docker-buildx git curl xz-utils openssl
systemctl enable --now docker

if [ "$(node --version 2>/dev/null || true)" != "$NODE_VERSION" ]; then
  tmp=$(mktemp -d)
  case $(uname -m) in
    x86_64) file=node-$NODE_VERSION-linux-x64.tar.xz ;;
    *) echo "unsupported architecture" >&2 && exit 1 ;;
  esac
  curl -fsSL "https://nodejs.org/dist/$NODE_VERSION/$file" -o "$tmp/$file"
  curl -fsSL "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  (cd "$tmp" && grep " $file\$" SHASUMS256.txt | sha256sum -c -)
  tar -xJf "$tmp/$file" -C /usr/local --strip-components=1
  rm -r "$tmp"
fi

for user in leetkob-judge leetkob-review; do
  id "$user" >/dev/null 2>&1 || useradd --system --shell /usr/sbin/nologin "$user"
done

[ -d /opt/leetkob/.git ] || git clone "$REPO" /opt/leetkob

# Generated once, readable by root only: systemd and Docker Compose read them, the services do not.
install -d -m 700 /etc/leetkob
umask 077
if [ ! -e /etc/leetkob/postgres.env ]; then
  password=$(openssl rand -hex 24)
  printf 'POSTGRES_USER=leetkob\nPOSTGRES_PASSWORD=%s\nPOSTGRES_DB=leetkob\n' "$password" \
    >/etc/leetkob/postgres.env
  printf 'DATABASE_URL=postgres://leetkob:%s@db:5432/leetkob\nJWT_SECRET=%s\n' \
    "$password" "$(openssl rand -hex 32)" >/etc/leetkob/api.env
  printf 'DATABASE_URL=postgres://leetkob:%s@127.0.0.1:5432/leetkob\n' \
    "$password" >/etc/leetkob/worker.env
fi
printf 'SITE_ADDRESS=%s\n' "$SITE" >/etc/leetkob/caddy.env
[ -e /etc/leetkob/model.env ] || printf 'LLM_PROVIDER=anthropic\nLLM_MODEL=claude-haiku-5-5\nLLM_API_KEY=\n' \
  >/etc/leetkob/model.env

DEPLOY_KEY=${2:-}
if [ -n "$DEPLOY_KEY" ]; then
  key=$(cat "$DEPLOY_KEY")
  case $key in
    ssh-ed25519\ *) ;;
    *) echo "$DEPLOY_KEY: expected one ssh-ed25519 public key" >&2 && exit 1 ;;
  esac
  id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/sh deploy
  printf 'deploy ALL=(root) NOPASSWD: /opt/leetkob/deploy/deploy.sh main --model-env-on-stdin\n' >/etc/sudoers.d/.leetkob-deploy
  visudo -cqf /etc/sudoers.d/.leetkob-deploy
  chmod 440 /etc/sudoers.d/.leetkob-deploy
  mv /etc/sudoers.d/.leetkob-deploy /etc/sudoers.d/leetkob-deploy
  # Whatever the client asks for, this key runs the deployment of main: no shell, no forwarding.
  # Its standard input is the model settings.
  install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
  printf 'restrict,command="sudo -n /opt/leetkob/deploy/deploy.sh main --model-env-on-stdin" %s\n' "$key" \
    >/home/deploy/.ssh/authorized_keys
  chown deploy:deploy /home/deploy/.ssh/authorized_keys
fi

# The markers' read-only log account (PA5.md §3): it can only run deploy/marker-logs.sh, from the
# checkout that deploy.sh keeps up to date. Its password is set by hand with `passwd marker`; until
# then it cannot log in.
id marker >/dev/null 2>&1 || useradd --create-home --shell /bin/sh marker
usermod -aG systemd-journal marker
marker_conf=/etc/ssh/sshd_config.d/50-marker.conf
if ! cmp -s /opt/leetkob/deploy/sshd-marker.conf "$marker_conf"; then
  install -m 644 /opt/leetkob/deploy/sshd-marker.conf "$marker_conf"
  # A file sshd rejects, or a Match block that reaches another user, is taken out again before sshd
  # reads it, and SSH keeps the configuration it had.
  if ! sshd -t ||
    ! sshd -T -C user=marker,host=localhost,addr=127.0.0.1 | grep -q 'marker-logs.sh' ||
    sshd -T -C user=root,host=localhost,addr=127.0.0.1 | grep -q 'marker-logs.sh'; then
    rm -f "$marker_conf"
    echo "$marker_conf: rejected by sshd, removed" >&2
    exit 1
  fi
  systemctl try-reload-or-restart ssh
fi

echo "Ready. Fill in /etc/leetkob/model.env, then run /opt/leetkob/deploy/deploy.sh"
