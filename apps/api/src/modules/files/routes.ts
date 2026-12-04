import type { FastifyInstance } from "fastify";
import multipart from "@fastify/multipart";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import { files, withTenant, eq } from "@shiksha/db";
import { authenticate } from "../../core/auth";
import { AppError, badRequest, notFound } from "../../core/errors";
import { inTenant } from "../../core/tenancy";
import { env } from "../../env";
import { parseRange } from "./range";
import { verifyFileSignature } from "./signing";
import { pathFor, storageKey } from "./storage";
import { ALLOWED_EXTENSIONS, fileTypeFor, isInline, safeFilename } from "./types";
import { FILE_SECRET } from "./view";

const serveParams = z.object({ tenantId: z.string().uuid(), id: z.string().uuid() });
const serveQuery = z.object({ exp: z.coerce.number().int(), sig: z.string().min(20).max(100) });

const rfc5987 = (s: string) => encodeURIComponent(s).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

export async function fileRoutes(app: FastifyInstance) {
  // Registered inside this plugin, so multipart parsing applies to these routes only.
  await app.register(multipart, {
    limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 2, parts: 4 },
  });

  // ---------- Upload ----------
  app.post(
    "/files",
    { preHandler: authenticate, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const auth = req.auth!;
      const part = await req.file();
      if (!part) throw badRequest("No file was sent.");

      const name = safeFilename(part.filename);
      const type = fileTypeFor(name);
      if (!type) {
        part.file.resume();
        throw badRequest(`That file type isn't allowed. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.`);
      }

      const id = randomUUID();
      const key = storageKey(auth.tenantId, id);
      const full = pathFor(key);
      await mkdir(path.dirname(full), { recursive: true });
      const tmp = `${full}.part`;

      const hash = createHash("sha256");
      let size = 0;
      const meter = new Transform({
        transform(chunk: Buffer, _enc, cb) {
          size += chunk.length;
          hash.update(chunk);
          cb(null, chunk);
        },
      });

      try {
        await pipeline(part.file, meter, createWriteStream(tmp));
        if (part.file.truncated) throw new AppError(413, "file_too_large", `That file is larger than ${env.MAX_UPLOAD_MB} MB.`);
        if (size === 0) throw badRequest("The file is empty.");
        await rename(tmp, full);
      } catch (e) {
        await rm(tmp, { force: true });
        if ((e as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
          throw new AppError(413, "file_too_large", `That file is larger than ${env.MAX_UPLOAD_MB} MB.`);
        }
        throw e;
      }

      try {
        const row = await inTenant(req, async (tx) => {
          const [r] = await tx
            .insert(files)
            .values({
              id,
              tenantId: auth.tenantId,
              ownerId: auth.userId,
              originalName: name,
              mime: type.mime,
              sizeBytes: size,
              storageKey: key,
              sha256: hash.digest("hex"),
            })
            .returning();
          return r!;
        });
        return reply.status(201).send({ id: row.id, name: row.originalName, size: row.sizeBytes, mime: row.mime });
      } catch (e) {
        await rm(full, { force: true });
        throw e;
      }
    },
  );

  // ---------- Download / stream (public, but only with a valid signed link) ----------
  app.get("/files/:tenantId/:id", async (req, reply) => {
    const { tenantId, id } = serveParams.parse(req.params);
    const { exp, sig } = serveQuery.parse(req.query);
    if (!verifyFileSignature({ secret: FILE_SECRET, tenantId, fileId: id, exp, sig, nowMs: Date.now() })) {
      throw new AppError(403, "invalid_link", "This link is invalid or has expired. Reload the page for a new one.");
    }

    const [row] = await withTenant(app.db, tenantId, (tx) => tx.select().from(files).where(eq(files.id, id)).limit(1));
    if (!row) throw notFound("File not found");

    const full = pathFor(row.storageKey);
    let size: number;
    try {
      size = (await stat(full)).size;
    } catch {
      throw notFound("File not found");
    }

    const ascii = row.originalName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    reply
      .header("content-type", row.mime)
      .header("accept-ranges", "bytes")
      .header("x-content-type-options", "nosniff")
      .header("cache-control", "private, max-age=60")
      .header(
        "content-disposition",
        `${isInline(row.mime) ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${rfc5987(row.originalName)}`,
      );

    const range = parseRange(req.headers.range, size);
    if (range === "invalid") {
      return reply.status(416).header("content-range", `bytes */${size}`).send();
    }
    if (range) {
      reply
        .status(206)
        .header("content-range", `bytes ${range.start}-${range.end}/${size}`)
        .header("content-length", range.end - range.start + 1);
      return reply.send(createReadStream(full, { start: range.start, end: range.end }));
    }
    reply.header("content-length", size);
    return reply.send(createReadStream(full));
  });
}
