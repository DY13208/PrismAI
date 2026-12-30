#!/bin/sh
# Serve the portal over HTTP until the portal certificate is uploaded, then switch :13000 to HTTPS.
# A Core certificate is optional: without it, Core is published on the portal host under /core.
set -eu

host_of() {
  printf '%s' "$1" | sed -n 's#^[A-Za-z][A-Za-z0-9+.-]*://\([^/:]*\).*#\1#p'
}

ready() {
  [ -s "/certs/$1.crt" ] && [ -s "/certs/$1.key" ]
}

named() {
  host=$1
  [ -n "$host" ] && [ "${host%.invalid}" = "$host" ]
}

portal_host=$(host_of "${STUDIO_URL:-}")
[ -n "$portal_host" ] || portal_host=${PUBLIC_HOST:-127.0.0.1}
core_host=${CORE_HOST:-}
git_host=${GIT_HOST:-}
share_host=${SHARE_HOST:-}
studio_origin=${STUDIO_URL:-http://${PUBLIC_HOST:-127.0.0.1}:13000}
core_origin=${CORE_URL:-http://${PUBLIC_HOST:-127.0.0.1}:13001}

portal_tls=0
core_tls=0
git_tls=0
share_tls=0

refresh() {
  portal_tls=0
  core_tls=0
  git_tls=0
  share_tls=0
  # Port 13000 is one listener, so every named host on it switches to HTTPS together.
  # Core may stay without its own certificate; the portal certificate then covers Core under /core.
  if ! named "$portal_host" || ! ready portal; then return; fi
  if named "$git_host" && ! ready git; then return; fi
  if named "$share_host" && ! ready share; then return; fi
  portal_tls=1
  if named "$core_host" && ready core; then core_tls=1; fi
  if named "$git_host"; then git_tls=1; fi
  if named "$share_host"; then share_tls=1; fi
}

core_url() {
  # The workbench is opened on the portal host, so Core is served there too and the login cookie stays on that host.
  if [ "$portal_tls" = 1 ]; then
    printf '%s/core' "${studio_origin%/}"
  else
    printf '%s' "${CORE_URL:-}"
  fi
}

write_portal() {
  if [ "$portal_tls" = 1 ]; then
    cat <<'EOF'
    @coreSso path /core/_sso /core/_sso/logout
    handle @coreSso {
        reverse_proxy login:8080
    }
    handle /core {
        redir * /core/main 302
    }
    handle /core/* {
        reverse_proxy login:8081
    }
EOF
  fi
  cat <<EOF
    handle /apps.json {
        root * /srv/portal
        header Cache-Control no-store
        header X-Portal-Host "${PUBLIC_HOST:-127.0.0.1}"
        header X-Core-Url "$(core_url)"
        file_server
    }
    handle / {
        root * /srv/portal
        header Cache-Control no-store
        header X-Frame-Options DENY
        rewrite * /index.html
        file_server
    }
    @login path /main/_sso /main/_sso/logout
    handle @login {
        reverse_proxy login:8080
    }
    @linkedLogout {
        path /main/api/auth/sign-out
        header_regexp Cookie (^|;\s*)nb_link=[a-f0-9]{64}
    }
    handle @linkedLogout {
        reverse_proxy login:8080
    }
    @linked {
        path /main/api/* /main/ws* /main/socket*
        header_regexp Cookie (^|;\s*)nb_link=[a-f0-9]{64}
        not header Authorization *
        not header X-Api-Key *
        not path /main/api/healthz
    }
    handle @linked {
        route {
            request_header -X-Portal-Session
            forward_auth login:8080 {
                uri /studio
                copy_headers X-Portal-Session
            }
            reverse_proxy studio:13000 {
                header_up Cookie {http.request.header.X-Portal-Session}
                header_up -X-Portal-Session
                header_down -Set-Cookie
                header_down -set-auth-token
            }
        }
    }
    handle {
        reverse_proxy studio:13000
    }
EOF
}

write_core() {
  cat <<'EOF'
    redir / /main 302
    reverse_proxy core:13001
EOF
}

write_git() {
  cat <<'EOF'
    route {
        request_header -{$GIT_AUTH_HEADER}
        @open path /assets/* /api/healthz
        reverse_proxy @open gitea:3000 {
            trusted_proxies private_ranges
        }
        @login path /main/_git/login /main/_git/enter
        handle @login {
            uri replace /main/_git/ /main/api/prism/git/ 1
            reverse_proxy core:13001 {
                trusted_proxies private_ranges
            }
        }
        handle /user/logout {
            rewrite * /main/api/prism/git/logout
            reverse_proxy core:13001 {
                trusted_proxies private_ranges
            }
        }
        forward_auth core:13001 {
            uri /main/api/prism/git/auth
            trusted_proxies private_ranges
            copy_headers X-Prism-User>{$GIT_AUTH_HEADER}
        }
        @known header {$GIT_AUTH_HEADER} *
        request_header @known -Authorization
        @unknown not header {$GIT_AUTH_HEADER} *
        request_header @unknown -Cookie
        reverse_proxy gitea:3000 {
            trusted_proxies private_ranges
        }
    }
EOF
}

write_share() {
  cat <<'EOF'
    encode zstd gzip
    @guard {
        method POST
        path /guard/check /guard/report
    }
    handle @guard {
        request_body {
            max_size 8KB
        }
        rewrite * /main/api/prism{uri}
        reverse_proxy core:13001 {
            header_up -Cookie
        }
    }
    @mcp path /mcp /mcp/skill.zip /mcp/file/*
    handle @mcp {
        request_body {
            max_size 4MB
        }
        rewrite * /main/api/prism{uri}
        reverse_proxy core:13001 {
            header_up -Cookie
        }
    }
    @share {
        method GET HEAD POST
        path_regexp ^/s/[a-z0-9]{10}(/|$)
    }
    handle @share {
        request_body {
            max_size 16KB
        }
        rewrite * /main/api/prism{uri}
        reverse_proxy core:13001
    }
    handle {
        header Content-Type "text/plain; charset=utf-8"
        respond "请使用收到的完整链接打开。" 404
    }
EOF
}

write_sites() {
  mode=$1
  list=/certs/sites.list
  [ -s "$list" ] || return 0
  while IFS=' ' read -r id host upstream insecure || [ -n "$id" ]; do
    [ -n "$id" ] || continue
    case "$id" in site-[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]) ;; *) continue ;; esac
    case "$host" in *[!a-z0-9.-]*|'') continue ;; esac
    case "$upstream" in http://*|https://*) ;; *) continue ;; esac
    case "$upstream" in *[!A-Za-z0-9:/._-]*) continue ;; esac
    if [ "$mode" = https ]; then
      [ -s "/certs/$id.crt" ] && [ -s "/certs/$id.key" ] || continue
      printf 'https://%s:13000 {\n    tls /certs/%s.crt /certs/%s.key\n' "$host" "$id" "$id"
    else
      printf 'http://%s:13000 {\n' "$host"
    fi
    printf '    reverse_proxy %s {\n        header_up Host {host}\n        header_up X-Forwarded-Host {host}\n        header_up X-Forwarded-Proto {scheme}\n' "$upstream"
    if [ "$insecure" = 1 ]; then
      printf '        transport http {\n            tls_insecure_skip_verify\n        }\n'
    fi
    printf '    }\n}\n\n'
  done < "$list"
}

write_config() {
  refresh
  if [ "$portal_tls$core_tls$git_tls$share_tls" = 0000 ]; then
    cat /gateway/Caddyfile.http
    printf '\n'
    write_sites http
    return
  fi
  cat <<'EOF'
{
    auto_https off
    admin localhost:2019
    servers :13000 {
        listener_wrappers {
            http_redirect
            tls
        }
    }
}

EOF
  printf 'https://%s:13000 {\n    tls /certs/portal.crt /certs/portal.key\n    @hasOrigin header Origin *\n    request_header @hasOrigin Origin "%s"\n' "$portal_host" "$studio_origin"
  write_portal
  printf '}\n\n'
  if [ "$core_tls" = 1 ]; then
    printf 'https://%s:13000 {\n    tls /certs/core.crt /certs/core.key\n    @hasOrigin header Origin *\n    request_header @hasOrigin Origin "%s"\n' "$core_host" "$core_origin"
    write_core
    printf '}\n\n:13001 {\n'
    write_core
    printf '}\n\n'
  else
    printf ':13001 {\n'
    write_core
    printf '}\n\n'
  fi
  if [ "$git_tls" = 1 ]; then
    printf 'https://%s:13000 {\n    tls /certs/git.crt /certs/git.key\n' "$git_host"
    write_git
    printf '}\n\n'
  fi
  printf ':13002 {\n'
  write_git
  printf '}\n\n'
  if [ "$share_tls" = 1 ]; then
    printf 'https://%s:13000 {\n    tls /certs/share.crt /certs/share.key\n' "$share_host"
    write_share
    printf '}\n\n'
  fi
  printf ':13004 {\n'
  write_share
  printf '}\n\n'
  write_sites https
}

write_config > /tmp/Caddyfile
caddy run --config /tmp/Caddyfile --adapter caddyfile &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' TERM INT

while kill -0 "$pid" 2>/dev/null; do
  sleep 3
  write_config > /tmp/Caddyfile.next
  if ! cmp -s /tmp/Caddyfile.next /tmp/Caddyfile; then
    if caddy reload --config /tmp/Caddyfile.next --adapter caddyfile; then
      mv /tmp/Caddyfile.next /tmp/Caddyfile
    else
      echo "certificate reload failed, keeping the previous gateway config" >&2
      rm -f /tmp/Caddyfile.next
    fi
  else
    rm -f /tmp/Caddyfile.next
  fi
done
wait "$pid"
