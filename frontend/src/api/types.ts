// The API's shapes (backend/app/schemas.py). Dates are "2026-12-09"; timestamps are UTC with a "Z".
import type { Stage } from "../lib/stages";

export type { Stage };
export type Status = "lead" | "qualified" | "customer";
export type ActivityType = "note" | "call" | "email";
export type EntryKind = ActivityType | "stage_change" | "became_customer";
export type DashboardRange = "3m" | "6m" | "12m" | "ytd";

export interface Organization {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationRow extends Organization {
  contact_count: number;
  open_deal_count: number;
  open_pipeline: number;
  last_activity_at: string | null;
}

export interface Contact {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  status: Status;
  created_at: string;
  updated_at: string;
}

export interface ContactRow extends Contact {
  organization_name: string | null;
  last_activity_at: string | null;
}

export interface Deal {
  id: number;
  name: string;
  organization_id: number | null;
  organization_name: string | null;
  contact_id: number | null;
  contact_name: string | null;
  stage: Stage;
  value: number;
  probability: number;
  expected_revenue: number;
  close_date: string;
  position: number;
  furthest_stage: Stage;
  late: boolean;
  last_activity_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimelineEntry {
  key: string;
  source: "activity" | "event";
  id: number;
  kind: EntryKind;
  text: string;
  occurred_at: string;
  follow_up_date: string | null;
  done: boolean | null;
  contact_id: number | null;
  contact_name: string | null;
  deal_id: number | null;
  deal_name: string | null;
  from_stage: Stage | null;
  to_stage: Stage | null;
  editable: boolean;
}

export interface FollowUp extends TimelineEntry {
  overdue: boolean;
}

export interface TimelinePage {
  entries: TimelineEntry[];
  total: number;
  offset: number;
  has_more: boolean;
}

export interface OrganizationDetail extends OrganizationRow {
  contacts: ContactRow[];
  deals: Deal[];
  open_follow_ups: FollowUp[];
}

export interface ContactDetail extends ContactRow {
  deals: Deal[];
  open_follow_ups: FollowUp[];
}

export interface DealDetail extends Deal {
  open_follow_ups: FollowUp[];
}

export interface Pipeline {
  deals: Deal[];
  closed_since: string;
  today: string;
}

export interface OrganizationDeleteImpact {
  name: string;
  contacts_kept: number;
  deals_kept: number;
}

export interface ContactDeleteImpact {
  name: string;
  deals_kept: number;
  activities_deleted: number;
  activities_kept: number;
  customer_entries_deleted: number;
}

export interface DealDeleteImpact {
  name: string;
  stage_entries_deleted: number;
  activities_deleted: number;
  activities_kept: number;
  customer_entries_kept: number;
}

export interface MonthFigures {
  month: string;
  revenue_won: number;
  deals_won: number;
  deals_lost: number;
}

export interface StageFigures {
  stage: Stage;
  value: number;
  count: number;
  expected_revenue: number;
}

export interface Dashboard {
  range: DashboardRange;
  today: string;
  start: string;
  end: string;
  months: MonthFigures[];
  revenue_won: number;
  deals_won: number;
  deals_lost: number;
  open_pipeline: { value: number; expected_revenue: number; count: number; late: number };
  by_stage: StageFigures[];
  funnel: { stage: Stage; value: number; count: number }[];
  follow_ups: { overdue: FollowUp[]; coming_up: FollowUp[] };
  recent: TimelineEntry[];
}

// Requests

export interface OrganizationInput {
  name: string;
  website?: string | null;
  industry?: string | null;
  notes?: string | null;
}

export interface ContactInput {
  name: string;
  email?: string | null;
  phone?: string | null;
  job_title?: string | null;
  organization_id?: number | null;
  status?: Status;
}

export interface DealInput {
  name: string;
  organization_id?: number | null;
  contact_id?: number | null;
  stage?: Stage;
  value: number;
  probability?: number | null;
  close_date: string;
}

export interface ActivityInput {
  type: ActivityType;
  description: string;
  occurred_at?: string;
  follow_up_date?: string | null;
  done?: boolean;
  contact_id?: number | null;
  deal_id?: number | null;
}

export interface MoveInput {
  stage: Stage;
  before_id: number | null;
  after_id: number | null;
}
