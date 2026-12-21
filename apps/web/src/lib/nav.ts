import type { NavItem } from "@/components/Shell";

export const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/admin" },
  { label: "Students", href: "/admin/students" },
  { label: "Admissions", href: "/admin/admissions" },
  { label: "Faculty", href: "/admin/faculty" },
  { label: "Batches", href: "/admin/batches" },
  { label: "Import", href: "/admin/import" },
  { label: "Questions", href: "/staff/questions" },
  { label: "AI drafts", href: "/staff/ai/questions" },
  { label: "Exams", href: "/staff/exams" },
  { label: "Content", href: "/staff/content" },
  { label: "Assignments", href: "/staff/assignments" },
  { label: "Announcements", href: "/staff/announcements" },
  { label: "Fees", href: "/admin/fees" },
  { label: "Attendance", href: "/admin/attendance" },
  { label: "Live classes", href: "/staff/live" },
  { label: "Library", href: "/admin/library" },
  { label: "Placements", href: "/admin/placements" },
  { label: "Analytics", href: "/staff/analytics" },
];

export const TEACHER_NAV: NavItem[] = [
  { label: "Home", href: "/teacher" },
  { label: "Questions", href: "/staff/questions" },
  { label: "AI drafts", href: "/staff/ai/questions" },
  { label: "Exams", href: "/staff/exams" },
  { label: "Content", href: "/staff/content" },
  { label: "Assignments", href: "/staff/assignments" },
  { label: "Announcements", href: "/staff/announcements" },
  { label: "Attendance", href: "/teacher/attendance" },
  { label: "Live classes", href: "/staff/live" },
  { label: "Library", href: "/library" },
  { label: "Analytics", href: "/staff/analytics" },
];

export const STUDENT_NAV: NavItem[] = [
  { label: "Home", href: "/student" },
  { label: "Learn", href: "/student/content" },
  { label: "Assignments", href: "/student/assignments" },
  { label: "Announcements", href: "/student/announcements" },
  { label: "Ask AI", href: "/student/ask" },
  { label: "Attendance", href: "/student/attendance" },
  { label: "Fees", href: "/student/fees" },
  { label: "Live classes", href: "/student/live" },
  { label: "Library", href: "/library" },
  { label: "Placements", href: "/student/placements" },
];
