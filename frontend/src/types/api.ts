export type TaskStatus = "pending" | "in_progress" | "completed";

export interface UserOut {
  id: string;
  email: string;
  timezone: string;
  daily_focus_target_minutes: number;
  auto_complete_on_stop: boolean;
  idle_reminder_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface TaskOut {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  raw_input: string | null;
  status: TaskStatus;
  total_tracked_seconds: number;
  has_active_timer: boolean;
  created_at: string;
  updated_at: string;
}

export interface TaskListResponse {
  items: TaskOut[];
  total: number;
  limit: number;
  offset: number;
}

export interface TaskEnhanceResponse {
  title: string;
  description: string;
  raw_input: string;
  enhanced_by_ai: boolean;
}

export interface TimeLogOut {
  id: string;
  user_id: string;
  task_id: string;
  task_title: string;
  task_deleted: boolean;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  created_at: string;
  updated_at: string;
}

export interface ActiveTimerOut {
  id: string;
  user_id: string;
  task_id: string;
  task_title: string;
  task_deleted: boolean;
  started_at: string;
  server_now: string;
}

export interface TimeLogListResponse {
  items: TimeLogOut[];
  total: number;
  total_duration_seconds: number;
  limit: number;
  offset: number;
}

export interface TaskCountSummary {
  pending: number;
  in_progress: number;
  completed: number;
}

export interface PerTaskBreakdownItem {
  task_id: string;
  title: string;
  status: TaskStatus;
  task_deleted: boolean;
  tracked_seconds_today: number;
}

export interface RecentActivityItem {
  id: string;
  task_id: string;
  task_title: string;
  task_deleted: boolean;
  started_at: string;
  ended_at: string | null;
  tracked_seconds_today: number;
  duration_seconds: number | null;
}

export interface DailySummaryOut {
  date: string;
  timezone: string;
  total_tracked_seconds: number;
  distinct_tasks_worked_count: number;
  task_counts: TaskCountSummary;
  per_task_breakdown: PerTaskBreakdownItem[];
  recent_activity: RecentActivityItem[];
}
