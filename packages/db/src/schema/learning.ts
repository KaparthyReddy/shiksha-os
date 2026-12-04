import { pgTable, pgEnum, uuid, text, integer, bigint, real, boolean, timestamp, unique, index } from "drizzle-orm/pg-core";
import { pk, createdAt, tenantCol, users, batches, students } from "./core";

export const lessonKindEnum = pgEnum("lesson_kind", ["video", "document", "link"]);

/** Metadata for an uploaded file. The bytes live in storage (local disk for now). */
export const files = pgTable("files", {
  id: pk(),
  tenantId: tenantCol(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  originalName: text("original_name").notNull(),
  mime: text("mime").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  storageKey: text("storage_key").notNull(),
  sha256: text("sha256").notNull(),
  createdAt: createdAt(),
});

export const chapters = pgTable(
  "chapters",
  {
    id: pk(),
    tenantId: tenantCol(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("chapters_batch_idx").on(t.batchId, t.position)],
);

export const lessons = pgTable(
  "lessons",
  {
    id: pk(),
    tenantId: tenantCol(),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    kind: lessonKindEnum("kind").notNull(),
    fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
    url: text("url"),
    durationSeconds: integer("duration_seconds"),
    position: integer("position").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("lessons_chapter_idx").on(t.chapterId, t.position)],
);

export const lessonProgress = pgTable(
  "lesson_progress",
  {
    id: pk(),
    tenantId: tenantCol(),
    lessonId: uuid("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    positionSeconds: integer("position_seconds").notNull().default(0),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    percent: real("percent").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("lesson_progress_uq").on(t.lessonId, t.userId)],
);

export const assignments = pgTable(
  "assignments",
  {
    id: pk(),
    tenantId: tenantCol(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    instructions: text("instructions"),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    maxMarks: real("max_marks").notNull().default(100),
    allowLate: boolean("allow_late").notNull().default(false),
    attachmentFileId: uuid("attachment_file_id").references(() => files.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("assignments_batch_idx").on(t.batchId, t.dueAt)],
);

export const submissions = pgTable(
  "submissions",
  {
    id: pk(),
    tenantId: tenantCol(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    textAnswer: text("text_answer"),
    fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    late: boolean("late").notNull().default(false),
    score: real("score"),
    feedback: text("feedback"),
    gradedBy: uuid("graded_by").references(() => users.id),
    gradedAt: timestamp("graded_at", { withTimezone: true }),
  },
  (t) => [unique("submissions_uq").on(t.assignmentId, t.studentId)],
);
