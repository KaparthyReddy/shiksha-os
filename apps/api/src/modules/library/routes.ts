import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { bookLoans, books, students, users, eq, and, or, ilike, isNull, asc, desc, sql } from "@shiksha/db";
import { authenticate } from "../../core/auth";
import { requireRole } from "../../core/rbac";
import { inTenant } from "../../core/tenancy";
import { writeAudit } from "../../core/audit";
import { badRequest, notFound } from "../../core/errors";
import { conflict, idParams, likeTerm, pageQuery, rethrowUnique } from "../../core/http";
import { env } from "../../env";
import { dateInZone } from "../live/calc";
import { ISSUE_MESSAGES, LOAN_DAYS, addDays, canIssue, fineFor, overdueDays } from "./rules";

const admin = requireRole("admin");
const student = requireRole("student");

const createBody = z.object({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().min(1).max(120),
  isbn: z.string().trim().min(5).max(20).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  copies: z.number().int().min(1).max(1000),
});
const updateBody = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  author: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(60).nullable().optional(),
  copies: z.number().int().min(1).max(1000).optional(),
});
const loanQuery = pageQuery.extend({ status: z.enum(["open", "overdue", "returned", "fines"]).optional() });

const openCount = (bookId: string) =>
  sql<number>`(select count(*)::int from ${bookLoans} l where l.book_id = ${bookId} and l.returned_at is null)`;

export async function libraryRoutes(app: FastifyInstance) {
  // ======================= Catalogue (everyone who is signed in) =======================
  app.get("/books", { preHandler: authenticate }, async (req) => {
    const { page, pageSize, q } = pageQuery.parse(req.query);
    return inTenant(req, async (tx) => {
      const where = q
        ? or(ilike(books.title, likeTerm(q)), ilike(books.author, likeTerm(q)), ilike(books.isbn, likeTerm(q)), ilike(books.category, likeTerm(q)))
        : undefined;
      const items = await tx
        .select({
          id: books.id,
          title: books.title,
          author: books.author,
          isbn: books.isbn,
          category: books.category,
          copies: books.copies,
          available: sql<number>`${books.copies} - (select count(*)::int from ${bookLoans} l where l.book_id = "books"."id" and l.returned_at is null)`,
        })
        .from(books)
        .where(where)
        .orderBy(asc(books.title))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      const [t] = await tx.select({ total: sql<number>`count(*)::int` }).from(books).where(where);
      return { items, total: t?.total ?? 0, page, pageSize };
    });
  });

  // ======================= Catalogue management =======================
  app.post("/books", { preHandler: admin }, async (req, reply) => {
    const body = createBody.parse(req.body);
    const { tenantId, userId } = req.auth!;
    try {
      const book = await inTenant(req, async (tx) => {
        const [b] = await tx.insert(books).values({ tenantId, ...body }).returning();
        await writeAudit(tx, tenantId, { actorId: userId, action: "book.create", entity: "book", entityId: b!.id });
        return b;
      });
      return reply.status(201).send(book);
    } catch (e) {
      rethrowUnique(e, "A book with this ISBN already exists");
    }
  });

  app.patch("/books/:id", { preHandler: admin }, async (req) => {
    const { id } = idParams.parse(req.params);
    const body = updateBody.parse(req.body);
    if (Object.keys(body).length === 0) throw badRequest("Nothing to update");
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      const [b] = await tx.select().from(books).where(eq(books.id, id)).for("update");
      if (!b) throw notFound("Book not found");
      if (body.copies !== undefined) {
        const [o] = await tx.select({ n: openCount(id) }).from(books).where(eq(books.id, id));
        if (body.copies < (o?.n ?? 0)) throw conflict(`${o!.n} copies are out on loan, so there can't be fewer than that.`);
      }
      const [out] = await tx.update(books).set(body).where(eq(books.id, id)).returning();
      await writeAudit(tx, tenantId, { actorId: userId, action: "book.update", entity: "book", entityId: id, payload: { fields: Object.keys(body) } });
      return out;
    });
  });

  app.delete("/books/:id", { preHandler: admin }, async (req) => {
    const { id } = idParams.parse(req.params);
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      const [b] = await tx.select({ id: books.id }).from(books).where(eq(books.id, id)).for("update");
      if (!b) throw notFound("Book not found");
      const [n] = await tx.select({ n: sql<number>`count(*)::int` }).from(bookLoans).where(eq(bookLoans.bookId, id));
      if ((n?.n ?? 0) > 0) throw conflict("This book has loan history, so it can't be deleted. Set its copies lower instead.");
      await tx.delete(books).where(eq(books.id, id));
      await writeAudit(tx, tenantId, { actorId: userId, action: "book.delete", entity: "book", entityId: id });
      return { ok: true };
    });
  });

  // ======================= Issue and return =======================
  app.post("/books/:id/issue", { preHandler: admin }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const { studentId } = z.object({ studentId: z.string().uuid() }).parse(req.body);
    const { tenantId, userId } = req.auth!;

    const loan = await inTenant(req, async (tx) => {
      // Locking the book row means two librarians can't both hand out the last copy.
      const [book] = await tx.select().from(books).where(eq(books.id, id)).for("update");
      if (!book) throw notFound("Book not found");

      const [stu] = await tx
        .select({ userId: students.userId, active: users.isActive })
        .from(students)
        .innerJoin(users, eq(users.id, students.userId))
        .where(eq(students.id, studentId))
        .limit(1);
      if (!stu) throw notFound("Student not found");
      if (!stu.active) throw conflict("This student's account is deactivated.");

      const today = dateInZone(new Date(), env.APP_TIMEZONE);
      const open = await tx
        .select({ bookId: bookLoans.bookId, dueOn: bookLoans.dueOn })
        .from(bookLoans)
        .where(and(eq(bookLoans.userId, stu.userId), isNull(bookLoans.returnedAt)));
      const [out] = await tx.select({ n: openCount(id) }).from(books).where(eq(books.id, id));

      const decision = canIssue({
        available: book.copies - (out?.n ?? 0),
        openLoans: open.length,
        hasOverdue: open.some((l) => l.dueOn < today),
        alreadyHasThisBook: open.some((l) => l.bookId === id),
      });
      if (!decision.ok) throw conflict(ISSUE_MESSAGES[decision.reason]);

      const [l] = await tx
        .insert(bookLoans)
        .values({ tenantId, bookId: id, userId: stu.userId, dueOn: addDays(today, LOAN_DAYS), issuedBy: userId })
        .returning();
      await writeAudit(tx, tenantId, { actorId: userId, action: "loan.issue", entity: "book", entityId: id, payload: { studentId } });
      return l!;
    });
    return reply.status(201).send({ id: loan.id, dueOn: loan.dueOn });
  });

  app.post("/loans/:id/return", { preHandler: admin }, async (req) => {
    const { id } = idParams.parse(req.params);
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      const [loan] = await tx.select().from(bookLoans).where(eq(bookLoans.id, id)).for("update");
      if (!loan) throw notFound("Loan not found");
      if (loan.returnedAt) throw conflict("This book has already been returned.");
      const days = overdueDays(loan.dueOn, dateInZone(new Date(), env.APP_TIMEZONE));
      const finePaise = fineFor(days);
      await tx.update(bookLoans).set({ returnedAt: new Date(), finePaise }).where(eq(bookLoans.id, id));
      await writeAudit(tx, tenantId, { actorId: userId, action: "loan.return", entity: "loan", entityId: id, payload: { overdueDays: days, finePaise } });
      return { ok: true, overdueDays: days, finePaise };
    });
  });

  app.post("/loans/:id/collect-fine", { preHandler: admin }, async (req) => {
    const { id } = idParams.parse(req.params);
    const { tenantId, userId } = req.auth!;
    return inTenant(req, async (tx) => {
      const [loan] = await tx.select().from(bookLoans).where(eq(bookLoans.id, id)).for("update");
      if (!loan) throw notFound("Loan not found");
      if (!loan.returnedAt) throw conflict("Return the book first. The fine is worked out on return.");
      if (loan.finePaise <= 0) throw conflict("There's no fine on this loan.");
      if (loan.fineCollectedAt) throw conflict("This fine was already collected.");
      await tx.update(bookLoans).set({ fineCollectedAt: new Date() }).where(eq(bookLoans.id, id));
      await writeAudit(tx, tenantId, { actorId: userId, action: "loan.fine_collect", entity: "loan", entityId: id, payload: { finePaise: loan.finePaise } });
      return { ok: true, finePaise: loan.finePaise };
    });
  });

  // ======================= Loan lists =======================
  app.get("/loans", { preHandler: admin }, async (req) => {
    const { page, pageSize, q, status } = loanQuery.parse(req.query);
    return inTenant(req, async (tx) => {
      const today = dateInZone(new Date(), env.APP_TIMEZONE);
      const statusCond =
        status === "open" ? isNull(bookLoans.returnedAt)
        : status === "overdue" ? and(isNull(bookLoans.returnedAt), sql`${bookLoans.dueOn} < ${today}`)
        : status === "returned" ? sql`${bookLoans.returnedAt} is not null`
        : status === "fines" ? sql`${bookLoans.finePaise} > 0 and ${bookLoans.fineCollectedAt} is null`
        : undefined;
      const where = and(
        statusCond,
        q ? or(ilike(books.title, likeTerm(q)), ilike(users.name, likeTerm(q)), ilike(students.rollNo, likeTerm(q))) : undefined,
      );

      const rows = await tx
        .select({
          id: bookLoans.id,
          bookTitle: books.title,
          studentName: users.name,
          rollNo: students.rollNo,
          issuedAt: bookLoans.issuedAt,
          dueOn: bookLoans.dueOn,
          returnedAt: bookLoans.returnedAt,
          finePaise: bookLoans.finePaise,
          fineCollectedAt: bookLoans.fineCollectedAt,
        })
        .from(bookLoans)
        .innerJoin(books, eq(books.id, bookLoans.bookId))
        .innerJoin(users, eq(users.id, bookLoans.userId))
        .innerJoin(students, eq(students.userId, bookLoans.userId))
        .where(where)
        .orderBy(desc(bookLoans.issuedAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      const [t] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(bookLoans)
        .innerJoin(books, eq(books.id, bookLoans.bookId))
        .innerJoin(users, eq(users.id, bookLoans.userId))
        .innerJoin(students, eq(students.userId, bookLoans.userId))
        .where(where);

      const items = rows.map((r) => {
        const days = r.returnedAt ? 0 : overdueDays(r.dueOn, today);
        return { ...r, overdue: days > 0, accruedFinePaise: r.returnedAt ? r.finePaise : fineFor(days) };
      });
      return { items, total: t?.total ?? 0, page, pageSize };
    });
  });

  app.get("/me/loans", { preHandler: student }, async (req) => {
    const auth = req.auth!;
    return inTenant(req, async (tx) => {
      const today = dateInZone(new Date(), env.APP_TIMEZONE);
      const rows = await tx
        .select({
          id: bookLoans.id,
          bookTitle: books.title,
          author: books.author,
          issuedAt: bookLoans.issuedAt,
          dueOn: bookLoans.dueOn,
          returnedAt: bookLoans.returnedAt,
          finePaise: bookLoans.finePaise,
          fineCollectedAt: bookLoans.fineCollectedAt,
        })
        .from(bookLoans)
        .innerJoin(books, eq(books.id, bookLoans.bookId))
        .where(eq(bookLoans.userId, auth.userId))
        .orderBy(sql`${bookLoans.returnedAt} is not null`, desc(bookLoans.issuedAt))
        .limit(100);
      return rows.map((r) => {
        const days = r.returnedAt ? 0 : overdueDays(r.dueOn, today);
        return {
          id: r.id,
          bookTitle: r.bookTitle,
          author: r.author,
          issuedAt: r.issuedAt,
          dueOn: r.dueOn,
          returnedAt: r.returnedAt,
          overdue: days > 0,
          finePaise: r.returnedAt ? r.finePaise : fineFor(days),
          fineCollected: r.fineCollectedAt !== null,
        };
      });
    });
  });
}
