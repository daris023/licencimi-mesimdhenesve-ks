export type Role = "teacher" | "admin" | "super_admin"
export type Verification = "pending" | "verified" | "rejected"

export interface Profile {
  id: string
  email: string
  full_name: string
  phone: string | null
  municipality: string | null
  subject_profile: string | null
  personal_number: string | null
  role: Role
  is_active: boolean
  must_change_password: boolean
  verification_status: Verification
  verification_note: string | null
  diploma_path: string | null
  created_at: string
}

export interface Topic { id: string; slug: string; name: string; sort_order: number; image_path: string | null }
export interface Lesson { id: string; topic_id: string; title: string; body: string; minutes: number; sort_order: number; published: boolean }
export interface LessonFile { id: string; lesson_id: string; path: string; name: string; kind: "image" | "pdf"; size: number; created_at: string }
export interface ExamConfig {
  id: number; exam_question_count: number; practice_question_count: number; exam_minutes: number; practice_minutes: number
  pass_percent: number; max_official_attempts: number; retake_wait_days: number; max_violations: number; seconds_per_question: number
}
export interface ExamSession { id: string; title: string; location: string; starts_at: string; ends_at: string; capacity: number; is_open: boolean; subject: string; topic_ids: string[]; question_count: number | null; requires_code: boolean }
export interface Registration { session_id: string; user_id: string; status: "registered" | "cancelled" }
export interface AttemptRow {
  id: string; mode: "practice" | "official"; status: "in_progress" | "submitted" | "expired"
  started_at: string; submitted_at: string | null; percent: number | null; passed: boolean | null; session_id: string | null
}
export interface Certificate { id: string; user_id: string; attempt_id: string; code: string; issued_at: string; revoked: boolean; revoked_reason: string | null; subject: string }

export interface ExamQuestion { id: string; topic: string; body: string; image: string | null; options: string[] }
export interface ActiveAttempt {
  attempt_id: string; mode: "practice" | "official"; deadline_at: string; server_now: string
  answers: Record<string, number>; questions: ExamQuestion[]; strikes: number; max_violations: number; subject: string | null
  status: "in_progress" | "submitted" | "expired"; total: number; index: number; question_deadline: string | null
}
export interface ResultTopic { topic_id: string; name: string; ok: number; n: number }
export interface ReviewItem { id: string; body: string; image: string | null; options: string[]; chosen: number | null; correct: number; explanation: string }
export interface AttemptResult {
  attempt_id: string; mode: "practice" | "official"; status: string; score: number; total: number; percent: number
  passed: boolean; pass_percent: number; topics: ResultTopic[]; certificate_code: string | null; review?: ReviewItem[]; terminated: boolean; subject: string | null
}
