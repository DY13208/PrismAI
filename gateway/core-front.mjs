import http from "node:http";
import net from "node:net";

const prefix = "/core";
const upstreamHost = process.env.CORE_UPSTREAM_HOST || "core";
const upstreamPort = Number(process.env.CORE_UPSTREAM_PORT || 13001);
const coreOrigin = (process.env.CORE_URL || "").replace(/\/+$/, "");

function upstreamHeaders(req) {
  const headers = { ...req.headers, host: `${upstreamHost}:${upstreamPort}`, "accept-encoding": "identity" };
  // The portal host rewrites Origin to the Studio address. Core only accepts its own public origin.
  if (coreOrigin) headers.origin = coreOrigin;
  return headers;
}

function strip(url = "/") {
  if (url === prefix) return "/";
  if (url.startsWith(prefix + "/") || url.startsWith(prefix + "?")) return url.slice(prefix.length) || "/";
  return url;
}

function rewriteText(value) {
  return String(value).split(prefix + "/main").join("\0").split("/main").join(prefix + "/main").split("\0").join(prefix + "/main");
}

function rewriteHeaders(headers) {
  const out = { ...headers };
  // Only a Core-local absolute path needs the portal mount prefix. An absolute
  // URL (notably the Gitea SSO destination) belongs to its own host and path.
  if (out.location) out.location = out.location.replace(/^\/main(?=\/|\?|#|$)/, prefix + "/main");
  if (out["set-cookie"]) {
    const cookies = Array.isArray(out["set-cookie"]) ? out["set-cookie"] : [out["set-cookie"]];
    // Path=/core keeps the Core cookie off Studio's /main paths, which use the same cookie name on this host.
    out["set-cookie"] = cookies.map((cookie) => cookie.replace(/;\s*Path=\/main\b/i, "; Path=/core"));
  }
  delete out["content-length"];
  delete out["content-encoding"];
  delete out["transfer-encoding"];
  return out;
}

function textType(type = "") {
  return /text\/|javascript|json|xml|svg/i.test(type);
}

const server = http.createServer((req, res) => {
  const path = strip(req.url);
  const headers = upstreamHeaders(req);
  const upstream = http.request({ hostname: upstreamHost, port: upstreamPort, path, method: req.method, headers }, (incoming) => {
    const chunks = [];
    incoming.on("data", (chunk) => chunks.push(chunk));
    incoming.on("end", () => {
      const raw = Buffer.concat(chunks);
      const type = incoming.headers["content-type"] || "";
      // Prism API JSON contains repository paths, external URLs and arbitrary
      // user content, rather than Core's mount-relative asset URLs. Do not
      // turn a repo or branch called "main" into a fabricated "core/main".
      const prismJson = /^\/main\/api\/prism(?:\/|\?|$)/.test(path) && /json/i.test(type);
      const body = textType(type) && !prismJson ? Buffer.from(rewriteText(raw.toString("utf8"))) : raw;
      const out = rewriteHeaders(incoming.headers);
      out["content-length"] = String(body.length);
      res.writeHead(incoming.statusCode || 502, out);
      res.end(body);
    });
  });
  upstream.on("error", () => {
    res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
    res.end("Core unavailable");
  });
  req.pipe(upstream);
});

server.on("upgrade", (req, socket, head) => {
  const path = strip(req.url);
  const upstream = net.connect(upstreamPort, upstreamHost, () => {
    const lines = [`${req.method} ${path} HTTP/1.1`];
    for (const [key, value] of Object.entries(upstreamHeaders(req))) {
      if (value === undefined) continue;
      lines.push(`${key}: ${Array.isArray(value) ? value.join(", ") : value}`);
    }
    upstream.write(lines.join("\r\n") + "\r\n\r\n");
    if (head?.length) upstream.write(head);
    socket.pipe(upstream);
    upstream.pipe(socket);
  });
  upstream.on("error", () => socket.destroy());
  socket.on("error", () => upstream.destroy());
});

server.listen(Number(process.env.CORE_FRONT_PORT || 8081), "0.0.0.0");
