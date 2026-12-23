#!/bin/sh
# The only command of the read-only `marker` SSH account (deploy/sshd-marker.conf): every log line of one
# submission, from the API, the judge and the review worker. `ssh marker@<host> 42` prints those of 42.
set -eu
id=$(printf '%s' "${SSH_ORIGINAL_COMMAND:-${1:-}}" | tr -cd '0-9')
if [ -z "$id" ]; then
  echo 'usage: ssh marker@<host> <submission id>' >&2
  exit 2
fi
{
  journalctl -q -o cat -t leetkob-api
  journalctl -q -o cat -u leetkob-judge -u leetkob-review
} | grep -E "\"submissionId\":$id[,}]" || echo "no log line for submission $id" >&2
