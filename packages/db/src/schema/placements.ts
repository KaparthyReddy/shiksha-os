import { pgTable, pgEnum, uuid, text, real, boolean, timestamp, unique, index } from "drizzle-orm/pg-core";
import { pk, createdAt, tenantCol, users, students, batches } from "./core";

export const applicationStatusEnum = pgEnum("application_status", [
  "applied",
  "shortlisted",
  "offered",
  "placed",
  "rejected",
]);

export const placementDrives = pgTable(
  "placement_drives",
  {
    id: pk(),
    tenantId: tenantCol(),
    companyName: text("company_name").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    packageText: text("package_text"),
    location: text("location"),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }).notNull(),
    minPercentage: real("min_percentage"),
    minAttendance: real("min_attendance"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("placement_drives_tenant_idx").on(t.tenantId, t.deadlineAt)],
);

/** No rows for a drive means it is open to every batch. */
export const placementDriveBatches = pgTable(
  "placement_drive_batches",
  {
    id: pk(),
    tenantId: tenantCol(),
    driveId: uuid("drive_id")
      .notNull()
      .references(() => placementDrives.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
  },
  (t) => [unique("placement_drive_batches_uq").on(t.driveId, t.batchId)],
);

export const placementApplications = pgTable(
  "placement_applications",
  {
    id: pk(),
    tenantId: tenantCol(),
    driveId: uuid("drive_id")
      .notNull()
      .references(() => placementDrives.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    status: applicationStatusEnum("status").notNull().default("applied"),
    /** The student's numbers when they applied, so staff can see what the decision was based on. */
    percentageAtApply: real("percentage_at_apply"),
    attendanceAtApply: real("attendance_at_apply"),
    overridden: boolean("overridden").notNull().default(false),
    overriddenBy: uuid("overridden_by").references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
    appliedAt: timestamp("applied_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("placement_applications_uq").on(t.driveId, t.studentId)],
);
