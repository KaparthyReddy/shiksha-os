import { pgTable, uuid, text, integer, date, timestamp, unique, index } from "drizzle-orm/pg-core";
import { pk, createdAt, tenantCol, users } from "./core";

export const books = pgTable(
  "books",
  {
    id: pk(),
    tenantId: tenantCol(),
    title: text("title").notNull(),
    author: text("author").notNull(),
    isbn: text("isbn"),
    category: text("category"),
    copies: integer("copies").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [
    // Postgres treats NULLs as distinct, so any number of books may have no ISBN.
    unique("books_tenant_isbn_uq").on(t.tenantId, t.isbn),
    index("books_tenant_title_idx").on(t.tenantId, t.title),
  ],
);

export const bookLoans = pgTable(
  "book_loans",
  {
    id: pk(),
    tenantId: tenantCol(),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    dueOn: date("due_on").notNull(),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    finePaise: integer("fine_paise").notNull().default(0),
    fineCollectedAt: timestamp("fine_collected_at", { withTimezone: true }),
    issuedBy: uuid("issued_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [index("book_loans_book_idx").on(t.bookId), index("book_loans_user_idx").on(t.userId, t.returnedAt)],
);
