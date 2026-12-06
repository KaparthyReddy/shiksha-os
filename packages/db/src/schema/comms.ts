import { pgTable, uuid, text, integer, timestamp, unique, index } from "drizzle-orm/pg-core";
import { pk, createdAt, tenantCol, users, batches } from "./core";

/** batchId null means "everyone" (all students in the institute). */
export const announcements = pgTable(
  "announcements",
  {
    id: pk(),
    tenantId: tenantCol(),
    batchId: uuid("batch_id").references(() => batches.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    emailedCount: integer("emailed_count").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("announcements_tenant_idx").on(t.tenantId, t.createdAt)],
);

export const announcementReads = pgTable(
  "announcement_reads",
  {
    id: pk(),
    tenantId: tenantCol(),
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("announcement_reads_uq").on(t.announcementId, t.userId)],
);
