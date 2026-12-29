// 이 컴퓨터에서만 사이트를 열어 본다. 인터넷에 공개되지 않는다.
// 실행: node scripts/serve.js   멈추기: Ctrl + C
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const PORT = 5174;
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };

const server = createServer(async (request, response) => {
  const path = request.url === "/" ? "/index.html" : request.url.split("?")[0];
  // 화면에 필요한 파일만 내보낸다.
  if (!/^\/(index\.html|style\.css|src\/(ui\/)?[a-z-]+\.js)$/.test(path)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL(`..${path}`, import.meta.url));
    response.writeHead(200, { "Content-Type": `${TYPES[extname(path)]}; charset=utf-8`, "Cache-Control": "no-store" });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});

server.on("error", (error) => {
  console.error(error.code === "EADDRINUSE" ? `이미 켜져 있을 수 있어요: http://localhost:${PORT}` : error.message);
  process.exit(1);
});
server.listen(PORT, "localhost", () => console.log(`브라우저에서 여세요: http://localhost:${PORT}`));
