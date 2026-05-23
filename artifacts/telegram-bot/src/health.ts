import { createServer } from "http";
import { logger } from "./logger";

export function startHealthServer(port: number): void {
  const server = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok" }));
  });

  server.listen(port, "0.0.0.0", () => {
    logger.info({ port }, "Health check server listening");
  });
}
