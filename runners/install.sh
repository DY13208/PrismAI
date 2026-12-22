#!/bin/sh
# Installs the nb-studio CLI this application serves; with --runner, also installs nocobase-runner, registers this host
# with the application as a runtime and starts the runner as a user service. Usage:
#   curl -fsSL <server>/api/agents/dist/installScript | sh -s -- --token <download token> [options]
#   curl -fsSL <server>/api/agents/dist/installScript | sh -s -- --runner --server <url> --token <registration token> [options]
set -eu

usage() {
  cat <<'USAGE'
Usage: install.sh --token <token> [--server <url>] [--runner] [options]

  --token <token>         A download token (the CLI alone) or, with --runner, a registration token from "Add runtime"
  --server <url>          The application (required with --runner; otherwise defaults to the script's application)
  --runner                Also install nocobase-runner, register this host as a runtime and start it as a user service
  --prefix <dir>          Where to install nb-studio (default: ~/.local/share/nb-studio, or NOCOBASE_CLI_INSTALL_DIR)
  --bin-dir <dir>         Where to link the commands (default: ~/.local/bin, or NOCOBASE_CLI_BIN_DIR)
  --dry-run               Print what would be done, and change nothing

With --runner:
  --runner-prefix <dir>   Where to install nocobase-runner (default: ~/.local/share/nocobase-runner, or NOCOBASE_RUNNER_INSTALL_DIR)
  --name <name>           The runner's name (default: the host name)
  --label <label>         The service label (default: com.nocobase.runner, or NOCOBASE_RUNNER_SERVICE_LABEL)
  --no-service            Register only; start the runner yourself with "nocobase-runner start"
USAGE
}

cli=nb-studio
runner_cmd=nocobase-runner
server="http://127.0.0.1:13000/main"
server_explicit=0
token=""
name=""
prefix="${NOCOBASE_CLI_INSTALL_DIR:-}"
runner_prefix="${NOCOBASE_RUNNER_INSTALL_DIR:-}"
bin_dir="${NOCOBASE_CLI_BIN_DIR:-}"
label="${NOCOBASE_RUNNER_SERVICE_LABEL:-}"
runner=0
runner_only=""
service=1
dry_run=0
while [ $# -gt 0 ]; do
  case "$1" in
    --server) server="${2:-}"; server_explicit=1; shift 2 ;;
    --token) token="${2:-}"; shift 2 ;;
    --runner) runner=1; shift ;;
    --name) name="${2:-}"; runner_only="$1"; shift 2 ;;
    --prefix) prefix="${2:-}"; shift 2 ;;
    --runner-prefix) runner_prefix="${2:-}"; runner_only="$1"; shift 2 ;;
    --bin-dir) bin_dir="${2:-}"; shift 2 ;;
    --label) label="${2:-}"; runner_only="$1"; shift 2 ;;
    --no-service) service=0; runner_only="$1"; shift ;;
    --dry-run) dry_run=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done
if [ "$runner" = 1 ] && { [ "$server_explicit" = 0 ] || [ -z "$server" ]; }; then
  echo '--runner requires --server <url>. Run: curl -fsSL <server>/api/agents/dist/installScript | sh -s -- --runner --server <server> --token <registration token>' >&2
  exit 2
fi
if [ -z "$server" ] || [ -z "$token" ]; then
  usage >&2
  exit 2
fi
server="${server%/}"
prefix="${prefix:-$HOME/.local/share/$cli}"
runner_prefix="${runner_prefix:-$HOME/.local/share/$runner_cmd}"
bin_dir="${bin_dir:-$HOME/.local/bin}"

say() { printf '%s\n' "$*"; }
fail() { printf '%s install: %s\n' "$cli" "$*" >&2; exit 1; }
run() {
  if [ "$dry_run" = 1 ]; then
    say "+ $*"
  else
    "$@"
  fi
}

# The token says what it is for; the other kind fails here, before anything is installed.
case "$token" in
  fgdl_*)
    [ "$runner" = 0 ] || fail "This is a download token: it installs the $cli CLI only. To make this host a runtime, use the command from Agent management > Runtimes > Add runtime, which has --runner and a registration token."
    header="x-nocobase-download-token" ;;
  fgreg_*)
    [ "$runner" = 1 ] || fail "This is a runtime registration token: run the command with --runner, as Add runtime shows it. To install the CLI alone, use a download token."
    header="x-nocobase-registration-token" ;;
  *)
    if [ "$runner" = 1 ]; then header="x-nocobase-registration-token"; else header="x-nocobase-download-token"; fi ;;
esac
if [ "$runner" = 0 ] && [ -n "$runner_only" ]; then
  fail "$runner_only applies only with --runner."
fi

case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) fail "$cli runs on macOS and Linux, not on $(uname -s). On Windows, use WSL." ;;
esac
case "$(uname -m)" in
  arm64|aarch64) arch=arm64 ;;
  x86_64|amd64) arch=x64 ;;
  *) fail "Unsupported processor: $(uname -m)." ;;
esac
target="${NOCOBASE_CLI_TARGET:-$os-$arch}"

command -v curl >/dev/null 2>&1 || fail "curl is required."
command -v tar >/dev/null 2>&1 || fail "tar is required."
if command -v sha256sum >/dev/null 2>&1; then
  sha256() { sha256sum "$1" | cut -d ' ' -f 1; }
elif command -v shasum >/dev/null 2>&1; then
  sha256() { shasum -a 256 "$1" | cut -d ' ' -f 1; }
else
  fail "sha256sum or shasum is required to check the download."
fi

if [ "$runner" = 1 ] && ! command -v pnpm >/dev/null 2>&1; then
  printf '%s\n' "Note: pnpm is not on PATH. Runs that install a project's dependencies use it; run \"corepack enable\" (it comes with Node.js) to get it. Continuing." >&2
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT INT TERM
runner_bin="$runner_prefix/current/bin/$runner_cmd"

# Whether this host already runs an installed runner registered with this application.
registered() {
  [ -x "$runner_bin" ] && "$runner_bin" status --json 2>/dev/null | grep -F "\"server\": \"$server\"" >/dev/null
}

field() { sed -n "s/^$1=//p" "$tmp/resolve" | head -n 1; }

# Compare the HTTP origins curl uses, including non-default ports.
http_origin() {
  authority="${1#*://}"
  authority="${authority%%[/?#]*}"
  case "$authority" in ''|*@*) return 1 ;; esac
  case "$1" in
    https://*) authority="https://${authority%:443}" ;;
    http://*) authority="http://${authority%:80}" ;;
    *) return 1 ;;
  esac
  printf '%s' "$authority" | LC_ALL=C sed 'y/ABCDEFGHIJKLMNOPQRSTUVWXYZ/abcdefghijklmnopqrstuvwxyz/'
}

# curl resolves Location (including relative URLs). Check each hop before sending the product credential again.
get_product() {
  request_url="$1"
  output="$2"
  shift 2
  redirects=0
  while :; do
    response="$(curl --no-location --globoff --proto '=http,https' "$@" -o "$output" -w '%{http_code} %{redirect_url}' -H "$header: $token" -- "$request_url")" ||
      fail "Could not reach $server."
    status="${response%% *}"
    case "$status" in
      301|302|303|307|308)
        request_url="${response#* }"
        next_origin="$(http_origin "$request_url")" && [ "$next_origin" = "$server_origin" ] ||
          fail "HTTP $status: the installer requires a redirect to the same server. Check the gateway for $server."
        redirects=$((redirects + 1))
        [ "$redirects" -le 5 ] || fail "Too many redirects from $server."
        ;;
      *) printf '%s' "$status"; return ;;
    esac
  done
}
server_origin="$(http_origin "$server")" || fail "Use an HTTP(S) server URL without credentials."

# A universal package carries no Node: sets node_bin to the node on PATH when it is Node.js 24 or newer, and fails
# saying how to install one otherwise. require_node <command>.
require_node() {
  node_hint="Install Node.js 24 or newer (https://nodejs.org/en/download, or with a version manager: nvm install 24), open a new shell so that node is on PATH, and run this command again."
  node_bin="$(command -v node 2>/dev/null || true)"
  [ -n "$node_bin" ] || fail "$1 needs Node.js 24 or newer, and node is not on PATH. $node_hint"
  node_version="$("$node_bin" -p 'process.versions.node' 2>/dev/null || true)"
  case "$node_version" in
    ''|*[!0-9.]*) fail "$1 needs Node.js 24 or newer, and $node_bin does not say its version. $node_hint" ;;
  esac
  [ "${node_version%%.*}" -ge 24 ] || fail "$1 needs Node.js 24 or newer; $node_bin is $node_version. $node_hint"
}

# A package the application names on npm is installed with npm: sets npm_bin to NOCOBASE_NPM or the npm on PATH, and
# fails saying how to get one otherwise. require_npm <command>.
require_npm() {
  npm_bin="${NOCOBASE_NPM:-$(command -v npm 2>/dev/null || true)}"
  if [ -z "$npm_bin" ] || [ ! -x "$npm_bin" ]; then
    fail "$1 is installed from npm, and npm is not on PATH. npm comes with Node.js: install Node.js 24 or newer from https://nodejs.org/en/download (a version manager such as nvm installs npm too), or set NOCOBASE_NPM to its path, and run this command again."
  fi
}

# The launcher of a version installed from npm: <version>/bin/<command> starts node_modules/.bin/<command> with the
# first Node.js 24 or newer it finds, as the universal tarball's launcher does.
write_npm_launcher() {
  cat <<'LAUNCHER'
#!/bin/sh
# Starts the command of this name that npm installed, with a Node.js 24 or newer of this machine.
self="$0"
while [ -h "$self" ]; do
  link="$(readlink "$self")"
  case "$link" in
    /*) self="$link" ;;
    *) self="$(dirname "$self")/$link" ;;
  esac
done
bin="$(basename "$self")"
root="$(cd "$(dirname "$self")/.." && pwd -P)"
entry="$root/node_modules/.bin/$bin"
prefix=""
case "$(dirname "$root")" in
  */versions) prefix="$(dirname "$(dirname "$root")")" ;;
esac
usable() {
  [ -n "$1" ] && [ -x "$1" ] && "$1" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)' >/dev/null 2>&1
}
for node in "${NOCOBASE_NODE:-}" "${prefix:+$prefix/node}" "$(command -v node 2>/dev/null || true)"; do
  if usable "$node"; then exec "$node" "$entry" "$@"; fi
done
if [ -n "$prefix" ]; then
  for node in "$prefix"/versions/*/bin/node; do
    if usable "$node"; then exec "$node" "$entry" "$@"; fi
  done
fi
echo "$bin needs Node.js 24 or newer, and found none. Install it (https://nodejs.org/en/download), make sure node is on PATH, or set NOCOBASE_NODE to its path." >&2
exit 1
LAUNCHER
}

# Installs one product: install_product <command> <prefix> <mode>. Sets "installed" to what happened: "new", "kept"
# (the token was not accepted, but the CLI is installed), "used" (the token was used, by the runner registered here)
# or "missing" (the application serves no CLI; with --runner the runtime is installed without it).
install_product() {
  product="$1"
  dir="$2"
  mode="$3"
  installed=new
  status="$(get_product "$server/api/agents/dist/products/$product/targets/$target?format=env&accept=npm" "$tmp/resolve" -sS)" || exit 1
  if [ "$status" = 401 ] && [ "$runner" = 1 ] && registered; then
    installed=used
    return 0
  elif [ "$status" = 401 ] && [ "$runner" = 0 ] && [ -x "$dir/current/bin/$product" ]; then
    say "The token was not accepted (used up or expired), but $product is installed in $dir already; run \"$product update\" to update it."
    installed=kept
    return 0
  elif [ "$status" = 404 ] && [ "$runner" = 1 ] && [ "$product" = "$cli" ] && grep -F '"reason":"NOT_FOUND"' "$tmp/resolve" >/dev/null 2>&1; then
    say "$server serves no $cli CLI; installing the runtime without it."
    installed=missing
    return 0
  elif [ "$status" != 200 ]; then
    message="$(sed -n 's/.*"message":"\([^"]*\)".*/\1/p' "$tmp/resolve")"
    fail "$server answered $status: ${message:-$(cat "$tmp/resolve")}"
  fi
  kind="$(field kind)"
  version="$(field version)"
  case "$version" in
    ''|*[!0-9A-Za-z.+-]*) fail "The server named an unexpected version: $version" ;;
  esac
  universal=""
  if [ "$kind" = npm ]; then
    package="$(field package)"
    case "$package" in
      ''|*[!0-9a-z@/._~-]*) fail "The server named an unexpected npm package: $package" ;;
    esac
    require_node "$product"
    require_npm "$product"
    say "$product $version comes from npm ($package@$version) and runs on this machine's Node.js $node_version ($node_bin)."
  else
    url="$(field url)"
    checksum="$(field sha256)"
    case "$url" in
      /*) ;;
      *) fail "The server named an unexpected download: $url" ;;
    esac
    case "$checksum" in
      *[!0-9a-f]*|'') fail "The server named an unexpected checksum: $checksum" ;;
    esac
    universal="$(field universal)"
    if [ "$universal" = true ]; then
      require_node "$product"
      say "$product $version runs on this machine's Node.js $node_version ($node_bin)."
    fi
  fi

  dest="$dir/versions/$version"
  if [ -x "$dest/bin/$product" ]; then
    say "$product $version for $target is already installed in $dest."
  elif [ "$kind" = npm ]; then
    say "Installing $package@$version with npm ..."
    run rm -rf "$dest.partial"
    run mkdir -p "$dest.partial"
    # No optional dependencies: the coding tools' SDKs list one package per platform, each carrying a binary the
    # runner never starts.
    run "$npm_bin" install --prefix "$dest.partial" --no-save --no-audit --no-fund --omit=optional "$package@$version"
    if [ "$dry_run" = 0 ]; then
      [ -e "$dest.partial/node_modules/.bin/$product" ] || fail "$package@$version provides no $product command."
      mkdir -p "$dest.partial/bin"
      write_npm_launcher >"$dest.partial/bin/$product"
      chmod 755 "$dest.partial/bin/$product"
    fi
    run mv "$dest.partial" "$dest"
  else
    say "Downloading $product $version for $target from $server ..."
    if [ "$dry_run" = 1 ]; then
      say "+ download $server$url"
    else
      status="$(get_product "$server$url" "$tmp/$product.tar.gz" --progress-bar --show-error)" || exit 1
      [ "$status" = 200 ] || fail "Download of $product from $server answered $status."
      actual="$(sha256 "$tmp/$product.tar.gz")"
      [ "$actual" = "$checksum" ] || fail "The download does not match its SHA-256 (expected $checksum, got $actual)."
      say "Checksum verified."
    fi
    run rm -rf "$dest.partial"
    run mkdir -p "$dest.partial"
    run tar -xzf "$tmp/$product.tar.gz" -C "$dest.partial" --strip-components=1
    run mv "$dest.partial" "$dest"
  fi
  run ln -sfn "versions/$version" "$dir/current"
  if [ "$universal" = true ] || [ "$kind" = npm ]; then
    # The launcher's first choice, so a service that does not have this shell's PATH runs the same Node.
    run ln -sfn "$node_bin" "$dir/node"
  fi
  run mkdir -p "$bin_dir"
  run ln -sfn "$dir/current/bin/$product" "$bin_dir/$product"
  if [ "$dry_run" = 0 ]; then
    printf '{\n  "prefix": "%s",\n  "binLink": "%s",\n  "mode": "%s"\n}\n' "$dir" "$bin_dir/$product" "$mode" >"$dir/install.json"
  fi
}

# 1. The CLI.
previous_cli="$(readlink "$prefix/current" 2>/dev/null || true)"
install_product "$cli" "$prefix" cli
# Reuse the saved ACP service definitions after switching current, including every profile.
if [ "$installed" = new ] && [ "$previous_cli" != "$(readlink "$prefix/current" 2>/dev/null || true)" ]; then
  run "$prefix/current/bin/$cli" acp service restart || say "Could not restart background connections. Run $cli acp service restart to retry."
fi
reuse=0
[ "$installed" != used ] || reuse=1

if [ "$runner" = 1 ]; then
  # 2. The runner, registered with the token.
  if [ "$reuse" = 0 ]; then
    install_product "$runner_cmd" "$runner_prefix" runner
    [ "$installed" != used ] || reuse=1
  fi
  if [ "$reuse" = 1 ]; then
    # Run again with a token that was used already: keep what is installed and registered, and restart the service.
    say "The token was used already; keeping the installed runner and its registration with $server."
  else
    if [ -n "$name" ]; then set -- --name "$name"; else set --; fi
    if run "$runner_bin" register --server "$server" --token "$token" --force "$@"; then
      :
    elif registered; then
      say "The token was not accepted, but the runner on this host is already registered with $server; keeping that registration."
    else
      fail "Registration failed. Create a new command with \"Add runtime\" and run it again."
    fi
  fi

  # 3. Start it as a user service.
  if [ "$service" = 1 ]; then
    if [ -n "$label" ]; then set -- --label "$label"; else set --; fi
    run "$runner_bin" service install "$@"
    # A systemd user service stops at logout unless the user lingers; allowed for oneself on most systems.
    if [ "$os" = linux ] && [ "$dry_run" = 0 ] && command -v loginctl >/dev/null 2>&1; then
      loginctl enable-linger "$(id -un)" 2>/dev/null ||
        say "Run \"loginctl enable-linger $(id -un)\" (with sudo if asked) to keep the runner running after you log out."
    fi
    if [ "$dry_run" = 0 ]; then
      tries=0
      until "$runner_bin" status --json 2>/dev/null | grep -F '"running": true' >/dev/null; do
        tries=$((tries + 1))
        [ "$tries" -lt 30 ] || fail "The service did not start; see $runner_bin logs."
        sleep 1
      done
      "$runner_bin" status
    fi
    say "The runner is installed and running; the Runtimes page shows it connected within a few seconds."
  else
    say "Registered. Start the runner with: $runner_bin start"
  fi
  say "Note: agents run with full access as $(id -un), with this user's home and credentials. The runner is not a security boundary: run it as a dedicated user, in a container or in a VM."
else
  say "$cli is installed: $bin_dir/$cli"
fi
case ":$PATH:" in
  *":$bin_dir:"*) ;;
  *) say "Add $bin_dir to your PATH to run $cli from a shell: export PATH=\"$bin_dir:\$PATH\"" ;;
esac
if [ "$runner" = 0 ]; then
  say "Next: $cli login --server $server"
fi
