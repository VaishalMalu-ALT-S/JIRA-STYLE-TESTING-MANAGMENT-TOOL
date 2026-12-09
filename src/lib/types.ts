export type Role = 'admin' | 'pm' | 'qa_lead' | 'tester' | 'developer' | 'viewer'
export interface Profile { id: string; email: string; full_name: string }
export interface Project {
  id: string; org_id: string; key: string; name: string; description: string; scope: string; start_date: string | null; end_date: string | null
  status: string; work_days: number[]; day_start: string; day_end: string; client_sees_defects: boolean
}
export interface Member { project_id: string; user_id: string; role: Role; skills: string[]; profiles: Profile }
export interface TestCase {
  id: string; project_id: string; key: string; title: string; module_id: string | null; requirement_id: string | null; priority: 'low' | 'medium' | 'high' | 'critical'
  type: string; est_minutes: number; preconditions: string; required_skill: string; depends_on: string | null; status: string; version: number; updated_at: string; tags: string[]
}
export interface Step { position: number; action: string; expected: string }
export interface WorkItem {
  id: string; project_id: string; key: string; type: string; summary: string; description: string; status: string; priority: string; severity: string
  reporter_id: string | null; assignee_id: string | null; labels: string[]; due_date: string | null; parent_id: string | null; test_case_id: string | null
  steps_to_reproduce: string; expected_result: string; actual_result: string; root_cause: string; corrective_action: string; created_at: string; updated_at: string
}
export interface Schedule {
  id: string; project_id: string; test_case_id: string; assignee_id: string; starts_at: string; ends_at: string; status: string; revision: number
  previous_id: string | null; reason: string; defect_id: string | null
}
export interface Execution {
  id: string; project_id: string; test_case_id: string; case_version: number; schedule_id: string | null; tester_id: string; environment_id: string | null
  build: string; result: string; actual_result: string; comments: string; defect_id: string | null; retest_of: string | null; billable_approved: boolean
  started_at: string; completed_at: string | null
}
