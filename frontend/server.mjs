import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 3000);

const contentTypes = {
  ".css": "text/css",
  ".html": "text/html",
  ".ico": "image/x-icon",
  ".js": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function safePath(urlPath) {
  const path = decodeURIComponent(urlPath.split("?")[0]);
  const relative = path === "/" ? "/citizen/" : path;
  const resolved = normalize(join(root, relative));
  return resolved.startsWith(root) ? resolved : null;
}

createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: "ok", service: "frontend" }));
    return;
  }

  if (request.url === "/") {
    response.writeHead(302, { Location: "/citizen/" });
    response.end();
    return;
  }

  let target = safePath(request.url || "/");
  if (!target) {
    response.writeHead(400);
    response.end("Invalid path");
    return;
  }

  if (existsSync(target) && statSync(target).isDirectory()) {
    target = join(target, "index.html");
  }

  if (!existsSync(target)) {
    const appRoot = ["/technician", "/admin"].some((prefix) =>
      (request.url || "").startsWith(prefix)
    )
      ? (request.url || "").split("/")[1]
      : "citizen";
    target = join(root, appRoot, "index.html");
  }

  if (!existsSync(target)) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  const extension = target.slice(target.lastIndexOf("."));
  response.writeHead(200, {
    "Content-Type": contentTypes[extension] || "application/octet-stream",
  });
  createReadStream(target).pipe(response);
}).listen(port, "0.0.0.0", () => {
  console.log(`Frontend listening on port ${port}`);
});
