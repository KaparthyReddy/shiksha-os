import { pgTable, pgEnum, uuid, text, real, date, timestamp, unique, index } from "drizzle-orm/pg-core";
import { pk, createdAt, tenantCol, users, courses, students } from "./core";

export const leadStatusEnum = pgEnum("lead_status", ["new", "contacted", "visit", "applied", "admitted", "rejected", "lost"]);

export const leads = pgTable(
  "leads",
  {
    id: pk(),
    tenantId: tenantCol(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    guardianName: text("guardian_name"),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    message: text("message"),
    source: text("source").notNull().default("website"),
    status: leadStatusEnum("status").notNull().default("new"),
    entranceScore: real("entrance_score"),
    nextFollowUpOn: date("next_follow_up_on"),
    admissionNo: text("admission_no"),
    studentId: uuid("student_id").references(() => students.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("leads_tenant_status_idx").on(t.tenantId, t.status, t.createdAt),
    index("leads_phone_idx").on(t.tenantId, t.phone),
    // NULLs are distinct in Postgres, so any number of enquiries may have no admission number yet.
    unique("leads_tenant_admission_uq").on(t.tenantId, t.admissionNo),
  ],
);

export const leadNotes = pgTable(
  "lead_notes",
  {
    id: pk(),
    tenantId: tenantCol(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("lead_notes_lead_idx").on(t.leadId, t.createdAt)],
);
