import type { Account } from "./accounts"
import type { Category, Tag } from "./categories"

export type RecurringFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"
export type RecurringType = "INCOME" | "EXPENSE"

export interface RecurringAccountDetail {
  id: string
  name: string
  institution?: string | null
  color?: string | null
  type?: Account["type"]
}

export interface RecurringNextPending {
  id: string
  date: string
  amount: string
  status: string
}

export interface RecurringItem {
  id: string
  description: string
  amount: string
  signed_amount?: string
  type: RecurringType
  account: string | null
  account_detail?: RecurringAccountDetail | null
  credit_card?: string | null
  category: string | null
  category_detail?: Category | null
  tags: string[]
  tags_detail?: Tag[]
  frequency: RecurringFrequency
  start_date: string
  end_date?: string | null
  last_processed?: string | null
  next_due_date?: string | null
  is_active: boolean
  generated_count: number
  pending_count: number
  next_pending_transaction?: RecurringNextPending | null
  created_at: string
  updated_at: string
}

export interface RecurringSummary {
  active_count: number
  paused_count: number
  income_count: number
  expense_count: number
  monthly_income: string
  monthly_expense: string
  monthly_balance: string
  pending_occurrences_count: number
  pending_occurrences_amount: string
}

export interface PaginatedRecurringResponse {
  count: number
  total_pages: number
  current_page: number
  next: string | null
  previous: string | null
  results: RecurringItem[]
  summary?: RecurringSummary
}

export interface RecurringPayload {
  description: string
  amount: string
  type: RecurringType
  frequency: RecurringFrequency
  account: string
  category?: string | null
  tags?: string[]
  start_date: string
  end_date?: string | null
  create_first_now?: boolean | null
  initial_status?: "COMPLETED" | "PENDING" | null
}
