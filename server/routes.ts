import type { Express, NextFunction, Request, Response } from "express";
import type { Server } from "node:http";
import { basename } from "node:path";
import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import multer from "multer";
import session from "express-session";
import ConnectPgSimple from "connect-pg-simple";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env, isProduction } from "./config";
import { storage } from "./storage";
import { extractTextFromDocx, generateDocx } from "./docx-service";
import { fetchJobDescription } from "./job-fetcher";
import { analyzeAndRewrite, computeFitScore } from "./openai-service";

const SESSION_COOKIE_NAME = "vakanzo.sid";
const MAX_DOCX_BYTES = 5 * 1024 * 1024;
const MAX_DOCUMENT_TEXT = 100_000;
const MAX_ACCEPTED_TEXT = 150_000;
const MAX_JOB_TEXT = 100_000;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCX_BYTES,
    files: 1,
    fields: 2,
    parts: 3,
    fieldNameSize: 50,
    fieldSize: 100,
  },
  fileFilter: (_req, file, cb) => {
    const validExtension = file.originalname.toLowerCase().endsWith(".docx");
    const validMime = [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/octet-stream",
    ].includes(file.mimetype);
    if (!validExtension || !validMime) return cb(new Error("Invalid DOCX upload"));
    return cb(null, true);
  },
});

const emailSchema = z
  .string()
  .trim()
  .max(254)
  .email()
  .transform((email) => email.toLowerCase());
const passwordSchema = z.string().min(12).max(128);
const outputLanguageSchema = z.enum(["en", "es", "ru", "pt", "be"]);

const registerSchema = z.object({ email: emailSchema, password: passwordSchema });
const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
const analysisSchema = z
  .object({
    resumeText: z.string().trim().min(10).max(MAX_DOCUMENT_TEXT),
    coverText: z.string().max(MAX_DOCUMENT_TEXT).optional().default(""),
    jobUrl: z.string().trim().max(2_048).url().optional(),
    jobText: z.string().trim().min(20).max(MAX_JOB_TEXT).optional(),
    outputLanguage: outputLanguageSchema.optional().default("en"),
  })
  .refine((data) => data.jobUrl || data.jobText, {
    message: "A job URL or job description is required",
  });
const acceptSchema = z.object({
  documentId: z.string().uuid().optional(),
  acceptedText: z.string().trim().min(1).max(MAX_ACCEPTED_TEXT),
  kind: z.enum(["resume", "cover"]).optional().default("resume"),
});
const fitScoreRequestSchema = z.object({
  resumeText: z.string().trim().min(10).max(MAX_DOCUMENT_TEXT),
  jobText: z.string().trim().min(20).max(MAX_JOB_TEXT),
  outputLanguage: outputLanguageSchema.optional().default("en"),
});

declare module "express-session" {
  interface SessionData {
    userId?: string;
    anonSessionId?: string;
  }
}

function uploadSingle(req: Request, res: Response, next: NextFunction) {
  upload.single("file")(req, res, (error) => {
    if (error) return res.status(400).json({ message: "Upload a valid DOCX file up to 5 MB" });
    return next();
  });
}

function regenerateSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

function saveSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });
}

function safeDownloadName(originalName: string | null): string {
  const source = basename(originalName || "document.docx")
    .replace(/[^\p{L}\p{N}._ -]/gu, "_")
    .slice(0, 100);
  const stem = source.replace(/\.docx$/i, "") || "document";
  return `${stem}_tailored.docx`;
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  const PgSession = ConnectPgSimple(session);

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 180,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  });
  const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  });
  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  });

  app.use("/api", apiLimiter);
  app.use(
    session({
      name: SESSION_COOKIE_NAME,
      store: new PgSession({
        conString: env.DATABASE_URL,
        createTableIfMissing: true,
      }),
      secret: env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      proxy: env.TRUST_PROXY,
      cookie: {
        httpOnly: true,
        secure: isProduction,
        maxAge: 24 * 60 * 60 * 1000,
        sameSite: "lax",
        path: "/",
      },
    }),
  );

  function getSessionId(req: Request): string {
    if (!req.session.anonSessionId) req.session.anonSessionId = randomUUID();
    return req.session.anonSessionId;
  }

  app.post("/api/auth/register", authLimiter, async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Enter a valid email and a password of at least 12 characters" });
    }

    try {
      const { email, password } = parsed.data;
      if (await storage.getUserByEmail(email)) {
        return res.status(409).json({ message: "Email already registered" });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const user = await storage.createUser(email, passwordHash);
      const anonSessionId = req.session.anonSessionId;
      if (anonSessionId) await storage.migrateDocuments(anonSessionId, user.id);

      await regenerateSession(req);
      req.session.userId = user.id;
      await saveSession(req);
      return res.status(201).json({ id: user.id, email: user.email });
    } catch {
      console.error("Registration failed");
      return res.status(500).json({ message: "Registration failed" });
    }
  });

  app.post("/api/auth/login", authLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Email and password required" });

    try {
      const { email, password } = parsed.data;
      const user = await storage.getUserByEmail(email);
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      const anonSessionId = req.session.anonSessionId;
      if (anonSessionId) await storage.migrateDocuments(anonSessionId, user.id);

      await regenerateSession(req);
      req.session.userId = user.id;
      await saveSession(req);
      return res.json({ id: user.id, email: user.email });
    } catch {
      console.error("Login failed");
      return res.status(500).json({ message: "Login failed" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
      });
      res.json({ ok: true });
    });
  });

  app.get("/api/auth/me", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ message: "Not authenticated" });
    const user = await storage.getUser(req.session.userId);
    if (!user) return res.status(401).json({ message: "Not authenticated" });
    return res.json({ id: user.id, email: user.email, locale: user.locale });
  });

  app.post("/api/documents/upload", uploadLimiter, uploadSingle, async (req, res) => {
    const requestId = randomUUID();
    try {
      if (!req.file || req.file.buffer.length < 4) {
        return res.status(400).json({ message: "No valid DOCX file uploaded" });
      }
      if (req.file.buffer[0] !== 0x50 || req.file.buffer[1] !== 0x4b) {
        return res.status(400).json({ message: "The uploaded file is not a DOCX archive" });
      }

      const kind = z.enum(["resume", "cover"]).safeParse(req.body.kind || "resume");
      if (!kind.success) return res.status(400).json({ message: "Invalid document type" });

      const text = (await extractTextFromDocx(req.file.buffer)).trim();
      if (text.length < 10) {
        return res.status(400).json({ message: "Could not extract text from document" });
      }
      if (text.length > MAX_DOCUMENT_TEXT) {
        return res.status(400).json({ message: "The document contains too much text" });
      }

      const originalName = basename(req.file.originalname).slice(0, 150);
      const userId = req.session.userId || undefined;
      const sessionId = userId ? undefined : getSessionId(req);
      const doc = userId
        ? await storage.upsertUserDocument(userId, {
            kind: kind.data,
            originalName,
            originalText: text,
          })
        : await storage.createDocument({
            sessionId,
            kind: kind.data,
            originalName,
            originalText: text,
            ttlExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
          });

      return res.json({ documentId: doc.id, text, originalName });
    } catch {
      console.error(`Upload failed (${requestId})`);
      return res.status(500).json({ message: "Upload failed", requestId });
    }
  });

  app.post("/api/analyze", aiLimiter, async (req, res) => {
    const requestId = randomUUID();
    const parsed = analysisSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid analysis request", requestId });

    try {
      const { resumeText, coverText, jobUrl, jobText: pastedJobText, outputLanguage } = parsed.data;
      let jobText = pastedJobText || "";

      if (jobUrl && !pastedJobText) {
        if (!env.ALLOW_JOB_URL_FETCHING) {
          return res.status(400).json({
            error: "Job URL fetching is disabled. Paste the job description instead.",
            fallbackToPaste: true,
            requestId,
          });
        }

        try {
          jobText = (await fetchJobDescription(jobUrl, env.JOB_FETCH_ALLOWED_HOSTS)).text;
        } catch {
          return res.status(400).json({
            error: "Could not safely fetch the job page. Paste the description manually.",
            fallbackToPaste: true,
            requestId,
          });
        }
      }

      const result = await analyzeAndRewrite({
        resumeText,
        coverText,
        jobText,
        outputLanguage,
      });

      return res.json({ result, resolvedJobText: jobText });
    } catch {
      console.error(`Analysis failed (${requestId})`);
      return res.status(500).json({ error: "Analysis failed", requestId });
    }
  });

  app.post("/api/documents/accept", async (req, res) => {
    const parsed = acceptSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid document request" });

    try {
      const { documentId, acceptedText, kind } = parsed.data;
      const userId = req.session.userId || undefined;
      const sessionId = userId ? undefined : getSessionId(req);
      const existing = documentId ? await storage.getDocument(documentId) : undefined;

      if (documentId && !existing) return res.status(404).json({ message: "Document not found" });
      if (existing?.userId && existing.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      if (existing?.sessionId && existing.sessionId !== sessionId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const docxBase64 = (await generateDocx(acceptedText)).toString("base64");
      if (existing) {
        const updated = await storage.updateDocument(existing.id, {
          acceptedText,
          acceptedDocxBlob: docxBase64,
        });
        return res.json({ documentId: updated?.id || existing.id });
      }

      const newDoc = await storage.createDocument({
        userId,
        sessionId,
        kind,
        originalText: acceptedText,
        ttlExpiresAt: userId ? undefined : new Date(Date.now() + 60 * 60 * 1000),
      });
      await storage.updateDocument(newDoc.id, { acceptedText, acceptedDocxBlob: docxBase64 });
      return res.json({ documentId: newDoc.id });
    } catch {
      console.error("Document acceptance failed");
      return res.status(500).json({ message: "Failed to accept changes" });
    }
  });

  app.get("/api/documents/:id/download", async (req, res) => {
    const id = z.string().uuid().safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ message: "Invalid document ID" });

    try {
      const doc = await storage.getDocument(id.data);
      if (!doc) return res.status(404).json({ message: "Document not found" });
      if (doc.userId && doc.userId !== req.session.userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      if (doc.sessionId && doc.sessionId !== req.session.anonSessionId) {
        return res.status(403).json({ message: "Access denied" });
      }
      if (!doc.acceptedDocxBlob) {
        return res.status(400).json({ message: "No accepted document available" });
      }

      res.type("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.attachment(safeDownloadName(doc.originalName));
      return res.send(Buffer.from(doc.acceptedDocxBlob, "base64"));
    } catch {
      console.error("Download failed");
      return res.status(500).json({ message: "Download failed" });
    }
  });

  app.get("/api/documents/me", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ message: "Not authenticated" });

    try {
      const docs = await storage.getDocumentsByUser(req.session.userId);
      const result: Record<string, { id: string; originalName: string | null; originalText: string | null }> = {};
      for (const doc of docs) {
        if (doc.originalText?.trim()) {
          result[doc.kind] = {
            id: doc.id,
            originalName: doc.originalName,
            originalText: doc.originalText,
          };
        }
      }
      return res.json(result);
    } catch {
      return res.status(500).json({ message: "Failed to load documents" });
    }
  });

  app.delete("/api/documents/me", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ message: "Not authenticated" });
    try {
      await storage.deleteDocumentsByUser(req.session.userId);
      return res.status(204).send();
    } catch {
      return res.status(500).json({ message: "Failed to delete documents" });
    }
  });

  app.post("/api/fit-score", aiLimiter, async (req, res) => {
    const parsed = fitScoreRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid fit score request" });

    try {
      return res.json({ result: await computeFitScore(parsed.data) });
    } catch {
      console.error("Fit score computation failed");
      return res.status(500).json({ error: "Fit score computation failed" });
    }
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  return httpServer;
}
