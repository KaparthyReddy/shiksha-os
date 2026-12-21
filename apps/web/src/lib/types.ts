export interface Me {
  id: string;
  name: string;
  email: string;
  role: "admin" | "teacher" | "student";
  tenantId: string;
}
export interface Tenant {
  id: string;
  slug: string;
  name: string;
}
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
export interface BatchRow {
  id: string;
  name: string;
  courseName: string;
  capacity: number | null;
  enrolled: number;
}
export interface FeesSummary {
  invoicedPaise: number;
  collectedPaise: number;
  pendingPaise: number;
  overdueCount: number;
}
export interface ExamRow {
  id: string;
  title: string;
  status: string;
  durationMinutes: number;
  questionCount: number;
  attempts: number;
}
export interface MyExam {
  id: string;
  title: string;
  durationMinutes: number;
  state: string;
  score: number | null;
}
export interface MyInvoice {
  id: string;
  amountPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  dueOn: string | null;
  status: string;
}

export interface StudentRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  rollNo: string;
  guardianName: string | null;
  guardianPhone: string | null;
  isActive: boolean;
  createdAt: string;
}
export interface StudentDetail extends StudentRow {
  batches: { batchId: string; batchName: string; courseName: string }[];
}
export interface FacultyRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  designation: string | null;
  subjects: string[] | null;
  isActive: boolean;
  createdAt: string;
}
export interface CourseRow {
  id: string;
  name: string;
  code: string;
  batchCount: number;
}
export interface BatchListRow extends BatchRow {
  courseId: string;
  startsOn: string | null;
  endsOn: string | null;
}
export interface BatchDetail {
  id: string;
  name: string;
  courseId: string;
  courseName: string;
  startsOn: string | null;
  endsOn: string | null;
  capacity: number | null;
  enrolled: number;
  students: { studentId: string; name: string; rollNo: string; enrolledAt: string }[];
}

export interface FeePlan {
  id: string;
  name: string;
  amountPaise: number;
  description: string | null;
}
export interface InvoiceListRow {
  id: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  feePlanId: string | null;
  amountPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  dueOn: string | null;
  status: string;
  overdue: boolean;
}
export interface InvoiceDetail {
  id: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  amountPaise: number;
  dueOn: string | null;
  status: string;
  paidPaise: number;
  outstandingPaise: number;
  payments: {
    id: string;
    amountPaise: number;
    method: string;
    reference: string | null;
    receiptNo: string;
    receivedAt: string;
  }[];
}
export interface MyInvoiceFull extends MyInvoice {
  payments: { receiptNo: string; amountPaise: number; method: string; receivedAt: string }[];
}
export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export interface AttendanceRosterRow {
  studentId: string;
  name: string;
  rollNo: string;
  status: AttendanceStatus | null;
}
export interface AttendanceSummaryRow {
  studentId: string;
  name: string;
  rollNo: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  percentage: number | null;
  belowThreshold: boolean;
}
export interface MyAttendance {
  summary: { present: number; late: number; absent: number; excused: number; percentage: number | null };
  recent: { date: string; status: AttendanceStatus; batchName: string }[];
}

export interface QuestionRow {
  id: string;
  subject: string;
  topic: string | null;
  type: "single_choice" | "multi_choice" | "numeric";
  body: string;
  options: { id: string; text: string }[] | null;
  correct: string[];
  marks: number;
  negativeMarks: number;
  createdAt: string;
}
export interface ExamListRow {
  id: string;
  title: string;
  status: string;
  batchId: string | null;
  durationMinutes: number;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  questionCount: number;
  attempts: number;
}
export interface ExamDetail {
  id: string;
  title: string;
  status: string;
  batchId: string | null;
  durationMinutes: number;
  startsAt: string | null;
  endsAt: string | null;
  shuffle: boolean;
  resultsReleased: boolean;
  questions: (Omit<QuestionRow, "createdAt"> & { position: number })[];
}
export interface ExamResults {
  exam: { id: string; title: string; status: string };
  maxScore: number;
  attempted: number;
  results: {
    sessionId: string;
    studentId: string;
    name: string;
    rollNo: string;
    status: string;
    score: number | null;
    startedAt: string;
    submittedAt: string | null;
    lateAnswers: number;
    rank: number | null;
  }[];
}

export interface BatchTeacher {
  facultyId: string;
  name: string;
  email: string;
  designation: string | null;
}

export type LiveStatus = "scheduled" | "live" | "ended" | "cancelled";
export interface LiveClassRow {
  id: string;
  title: string;
  batchId: string;
  batchName: string;
  scheduledAt: string;
  durationMinutes: number;
  status: LiveStatus;
  startedAt: string | null;
  endedAt: string | null;
  joined: number;
}
export interface LiveClassDetail {
  id: string;
  title: string;
  batchId: string;
  batchName: string;
  scheduledAt: string;
  durationMinutes: number;
  status: LiveStatus;
  startedAt: string | null;
  endedAt: string | null;
  roster: {
    studentId: string;
    name: string;
    rollNo: string;
    firstJoinedAt: string | null;
    totalSeconds: number | null;
    joinCount: number | null;
  }[];
  staffJoined: { name: string; firstJoinedAt: string; totalSeconds: number }[];
}
export interface MyLiveClass {
  id: string;
  title: string;
  batchName: string;
  scheduledAt: string;
  durationMinutes: number;
  status: LiveStatus;
  attended: boolean;
}

export type LessonKind = "video" | "document" | "link";
export interface MyBatch {
  id: string;
  name: string;
  courseName: string;
}
export interface LessonItem {
  id: string;
  title: string;
  description: string | null;
  kind: LessonKind;
  url: string | null;
  durationSeconds: number | null;
  file: { id: string; name: string; size: number; mime: string } | null;
  progress: { percent: number; completed: boolean } | null;
}
export interface BatchContent {
  batch: { id: string; name: string };
  chapters: { id: string; title: string; lessons: LessonItem[] }[];
}
export interface FileView {
  id: string;
  name: string;
  size: number;
  mime: string;
  url: string;
}
export interface LessonDetail {
  id: string;
  title: string;
  description: string | null;
  kind: LessonKind;
  url: string | null;
  durationSeconds: number | null;
  chapterTitle: string;
  batchId: string;
  batchName: string;
  file: FileView | null;
  progress: { percent: number; completed: boolean; positionSeconds: number } | null;
}
export interface LessonProgressRow {
  studentId: string;
  name: string;
  rollNo: string;
  percent: number;
  completed: boolean;
  updatedAt: string | null;
}
export interface AssignmentListRow {
  id: string;
  title: string;
  batchId: string;
  batchName: string;
  dueAt: string;
  maxMarks: number;
  allowLate: boolean;
  enrolled: number;
  submitted: number;
  graded: number;
}
export interface AssignmentDetail {
  id: string;
  title: string;
  instructions: string | null;
  batchId: string;
  batchName: string;
  dueAt: string;
  maxMarks: number;
  allowLate: boolean;
  attachment: FileView | null;
  roster: {
    studentId: string;
    name: string;
    rollNo: string;
    submitted: boolean;
    textAnswer: string | null;
    file: FileView | null;
    submittedAt: string | null;
    late: boolean | null;
    score: number | null;
    feedback: string | null;
  }[];
}
export type AssignmentState = "graded" | "submitted" | "overdue" | "open";
export interface MyAssignmentRow {
  id: string;
  title: string;
  batchName: string;
  dueAt: string;
  maxMarks: number;
  allowLate: boolean;
  state: AssignmentState;
  score: number | null;
  late: boolean | null;
}
export interface MyAssignmentDetail {
  id: string;
  title: string;
  instructions: string | null;
  batchName: string;
  dueAt: string;
  maxMarks: number;
  allowLate: boolean;
  state: AssignmentState;
  canSubmit: boolean;
  attachment: FileView | null;
  submission: {
    textAnswer: string | null;
    file: FileView | null;
    submittedAt: string;
    late: boolean;
    score: number | null;
    feedback: string | null;
  } | null;
}

export interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  batchId: string | null;
  batchName: string | null;
  authorName: string | null;
  emailedCount: number;
  createdAt: string;
  readCount: number;
  audienceSize: number;
}
export interface MyAnnouncements {
  unread: number;
  items: {
    id: string;
    title: string;
    body: string;
    batchName: string | null;
    authorName: string | null;
    createdAt: string;
    read: boolean;
  }[];
}
export interface BookRow {
  id: string;
  title: string;
  author: string;
  isbn: string | null;
  category: string | null;
  copies: number;
  available: number;
}
export interface LoanRow {
  id: string;
  bookTitle: string;
  studentName: string;
  rollNo: string;
  issuedAt: string;
  dueOn: string;
  returnedAt: string | null;
  finePaise: number;
  fineCollectedAt: string | null;
  overdue: boolean;
  accruedFinePaise: number;
}
export interface MyLoan {
  id: string;
  bookTitle: string;
  author: string;
  issuedAt: string;
  dueOn: string;
  returnedAt: string | null;
  overdue: boolean;
  finePaise: number;
  fineCollected: boolean;
}

export interface DriveRow {
  id: string;
  companyName: string;
  title: string;
  packageText: string | null;
  deadlineAt: string;
  closedAt: string | null;
  minPercentage: number | null;
  minAttendance: number | null;
  applicants: number;
  placed: number;
  open: boolean;
}
export interface DriveDetail {
  id: string;
  companyName: string;
  title: string;
  description: string | null;
  packageText: string | null;
  location: string | null;
  deadlineAt: string;
  closedAt: string | null;
  minPercentage: number | null;
  minAttendance: number | null;
  open: boolean;
  batches: { id: string; name: string }[];
  applicants: {
    id: string;
    studentId: string;
    name: string;
    rollNo: string;
    status: string;
    percentage: number | null;
    attendance: number | null;
    overridden: boolean;
    note: string | null;
    appliedAt: string;
  }[];
}
export interface MyDrive {
  id: string;
  companyName: string;
  title: string;
  description: string | null;
  packageText: string | null;
  location: string | null;
  deadlineAt: string;
  open: boolean;
  minPercentage: number | null;
  minAttendance: number | null;
  eligible: boolean;
  reasons: string[];
  application: { status: string } | null;
}
export interface AcademicsOverview {
  thresholds: { attendance: number; exam: number };
  batches: {
    id: string;
    name: string;
    courseName: string;
    students: number;
    attendancePercentage: number | null;
    examAverage: number | null;
  }[];
}
export interface BatchAnalytics {
  batch: { id: string; name: string };
  thresholds: { attendance: number; exam: number };
  students: {
    studentId: string;
    name: string;
    rollNo: string;
    attendance: number | null;
    exam: number | null;
    attention: boolean;
  }[];
}
export interface RevenueData {
  months: { month: string; invoicedPaise: number; collectedPaise: number }[];
  invoicedPaise: number;
  collectedPaise: number;
  outstandingPaise: number;
  overduePaise: number;
}
export interface ReportCardData {
  orgName: string;
  studentName: string;
  rollNo: string;
  batches: string[];
  exams: { title: string; date: string | null; score: number; maxScore: number; rank: number | null; attempted: number }[];
  subjects: { subject: string; score: number; maxScore: number }[];
  attendance: { present: number; late: number; absent: number; excused: number; percentage: number | null };
}

export interface Funnel {
  total: number;
  byStatus: Record<string, number>;
  bySource: { source: string; count: number }[];
  followUpsDue: number;
  conversion: number | null;
}
export interface LeadRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  status: string;
  source: string;
  courseName: string | null;
  entranceScore: number | null;
  nextFollowUpOn: string | null;
  admissionNo: string | null;
  createdAt: string;
  followUpDue: boolean;
}
export interface LeadDetail {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  guardianName: string | null;
  courseId: string | null;
  courseName: string | null;
  message: string | null;
  source: string;
  status: string;
  entranceScore: number | null;
  nextFollowUpOn: string | null;
  admissionNo: string | null;
  studentId: string | null;
  createdAt: string;
  notes: { id: string; body: string; authorName: string | null; createdAt: string }[];
}
export interface MeritRow {
  id: string;
  name: string;
  phone: string;
  status: string;
  score: number;
  courseName: string | null;
  rank: number;
}
