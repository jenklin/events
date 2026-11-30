#!/usr/bin/env bash
# Fails when a password is written in a tracked file. Rules and reasons: .gitleaks-written-logins.toml
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
command -v gitleaks >/dev/null || { echo "gitleaks is required (brew install gitleaks)"; exit 2; }
CFG="$PWD/.gitleaks-written-logins.toml"
T="$(mktemp -d)"
scan() { gitleaks detect --no-git --source "$1" --config "$CFG" --redact --no-banner --exit-code 9 "${@:2}"; }

# First prove the rules still catch each shape, so a broken rule cannot pass quietly.
n=0
for line in 'Password: `Correct-%s`' 'ops@example.com / Horse%s' "crypt('battery%s', gen_salt('bf'))" "if (password === 'Staple%s') {" 'SITE_PASSWORD=Pass%sWord'; do
  n=$((n + 1)); mkdir "$T/$n"
  # shellcheck disable=SC2059
  printf "$line\n" 2026 > "$T/$n/sample.md"
  set +e; scan "$T/$n" >/dev/null 2>&1; rc=$?; set -e
  [ "$rc" = 9 ] || { echo "self-test failed: rule shape $n was not caught (exit $rc)"; exit 3; }
done
mkdir "$T/clean"; printf 'const password = process.env.TEST_PASSWORD;\nPassword: [password removed]\nif (typeof body.password === "string") {\n' > "$T/clean/sample.md"
scan "$T/clean" >/dev/null 2>&1 || { echo "self-test failed: a clean file was flagged"; exit 3; }

# Then the files git tracks (staged content included), never ignored files such as .env.
mkdir "$T/tree"
git checkout-index -a --prefix="$T/tree/"
scan "$T/tree" --verbose || { echo "A password is written above (value hidden). Remove it and change it wherever it is used."; exit 1; }
echo "no written passwords"
