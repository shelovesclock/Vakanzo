import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { createServer } from "node:http";
import { env, isProduction } from "./config";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { storage } from "./storage";

const app = express();
const httpServer = createServer(app);

if (env.TRUST_PROXY) app.set("trust proxy", 1);

app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: isProduction ? undefined : false,
    crossOriginEmbedderPolicy: false,
  }),
);

app.use("/api", (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const origin = req.get("origin");
  if (!origin) return next();

  try {
    const originUrl = new URL(origin);
    if (originUrl.host !== req.get("host") || originUrl.protocol !== `${req.protocol}:`) {
      return res.status(403).json({ message: "Cross-origin request denied" });
    }
  } catch {
    return res.status(403).json({ message: "Cross-origin request denied" });
  }

  return next();
});

app.use(express.json({ limit: "512kb" }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    if (req.path.startsWith("/api")) {
      log(`${req.method} ${req.path} ${res.statusCode} in ${Date.now() - start}ms`);
    }
  });
  next();
});

async function cleanExpiredDocuments() {
  try {
    await storage.cleanupExpired();
  } catch {
    console.error("Expired document cleanup failed");
  }
}

(async () => {
  await cleanExpiredDocuments();
  const cleanupTimer = setInterval(cleanExpiredDocuments, 15 * 60 * 1000);
  cleanupTimer.unref();

  await registerRoutes(httpServer, app);

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);

    const error = err as { status?: number; statusCode?: number; message?: string };
    const status = error.status || error.statusCode || 500;
    const publicMessage =
      status >= 500 || isProduction ? "Internal Server Error" : error.message || "Request failed";

    if (status >= 500) console.error("Unhandled server error");
    return res.status(status).json({ message: publicMessage });
  });

  if (isProduction) {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  httpServer.listen(
    {
      port: env.PORT,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => log(`serving on port ${env.PORT}`),
  );
})().catch(() => {
  console.error("Vakanzo failed to start. Check the environment and database configuration.");
  process.exit(1);
});
