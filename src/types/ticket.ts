export type TicketCategory =
  | 'Billing'
  | 'Technical Support'
  | 'Account Access'
  | 'Orders & Shipping'
  | 'Refunds'
  | 'Other';

export type TicketPriority =
  | 'P1 - Critical'
  | 'P2 - High'
  | 'P3 - Medium'
  | 'P4 - Low';

export type TicketSentiment =
  | 'Angry'
  | 'Frustrated'
  | 'Neutral'
  | 'Positive'
  | 'Confused';

export type SupportTeam =
  | 'Billing Team'
  | 'Technical Team'
  | 'Account Support Team'
  | 'Order Support Team'
  | 'Refund Team'
  | 'General Support Team';

export type TicketStatus = 'Open' | 'In Progress' | 'Resolved';

export const TICKET_CATEGORIES: readonly TicketCategory[] = [
  'Billing',
  'Technical Support',
  'Account Access',
  'Orders & Shipping',
  'Refunds',
  'Other',
] as const;

export const TICKET_PRIORITIES: readonly TicketPriority[] = [
  'P1 - Critical',
  'P2 - High',
  'P3 - Medium',
  'P4 - Low',
] as const;

export const TICKET_SENTIMENTS: readonly TicketSentiment[] = [
  'Angry',
  'Frustrated',
  'Neutral',
  'Positive',
  'Confused',
] as const;

export const SUPPORT_TEAMS: readonly SupportTeam[] = [
  'Billing Team',
  'Technical Team',
  'Account Support Team',
  'Order Support Team',
  'Refund Team',
  'General Support Team',
] as const;

export const TICKET_STATUSES: readonly TicketStatus[] = [
  'Open',
  'In Progress',
  'Resolved',
] as const;

export const CATEGORY_TO_TEAM: Record<TicketCategory, SupportTeam> = {
  Billing: 'Billing Team',
  'Technical Support': 'Technical Team',
  'Account Access': 'Account Support Team',
  'Orders & Shipping': 'Order Support Team',
  Refunds: 'Refund Team',
  Other: 'General Support Team',
};

export interface Ticket {
  id: number;
  ticket_code: string;
  customer_name: string;
  customer_email: string | null;
  subject: string;
  message: string;
  category: TicketCategory;
  priority: TicketPriority;
  sentiment: TicketSentiment;
  assigned_team: SupportTeam;
  summary: string;
  suggested_reply: string;
  status: TicketStatus;
  created_at: string;
}

export interface CountItem {
  label: string;
  count: number;
}

export interface DailyVolumeItem {
  date: string;
  count: number;
}

export interface DashboardStats {
  total_tickets: number;
  high_priority_tickets: number;
  critical_tickets: number;
  open_tickets: number;
  resolved_tickets: number;
  by_category: CountItem[];
  by_priority: CountItem[];
  by_sentiment: CountItem[];
  by_team: CountItem[];
  daily_volume: DailyVolumeItem[];
  recent_tickets: Ticket[];
}

export interface CSVRowError {
  row: number;
  customer: string | null;
  error: string;
}

export interface CSVUploadResult {
  total_rows: number;
  succeeded: number;
  failed: number;
  errors: CSVRowError[];
  tickets: Ticket[];
}

export interface EvaluationDatasetItem {
  id: string;
  customer_name: string;
  customer_email?: string | null;
  subject: string;
  message: string;
  expected_category: TicketCategory;
  expected_priority: TicketPriority;
  expected_sentiment: TicketSentiment;
  expected_team: SupportTeam;
  rationale: string;
}

export interface EvaluationItemResult {
  id: string;
  customer_name: string;
  subject: string;
  message: string;
  expected_category: TicketCategory;
  predicted_category: TicketCategory | null;
  category_match: boolean;
  expected_priority: TicketPriority;
  predicted_priority: TicketPriority | null;
  priority_match: boolean;
  expected_sentiment: TicketSentiment;
  predicted_sentiment: TicketSentiment | null;
  sentiment_match: boolean;
  expected_team: SupportTeam;
  predicted_team: SupportTeam | null;
  team_match: boolean;
  error: string | null;
}

export interface EvaluationReport {
  total_tested: number;
  succeeded: number;
  failed: number;
  overall_accuracy: number;
  category_accuracy: number;
  priority_accuracy: number;
  sentiment_accuracy: number;
  team_accuracy: number;
  methodology_note: string;
  results: EvaluationItemResult[];
}
