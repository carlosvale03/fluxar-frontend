import { api } from "./apiClient"
import type {
  PaginatedRecurringResponse,
  RecurringItem,
  RecurringPayload,
} from "@/types/recurring"

export interface ListRecurringParams {
  page?: number
  type?: "ALL" | "INCOME" | "EXPENSE"
  status?: "ALL" | "ACTIVE" | "PAUSED"
  frequency?: "ALL" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"
  search?: string
}

export interface RemoveRecurringResult {
  action: "deleted" | "deactivated"
  detail?: string
  recurring?: RecurringItem
}

export const recurringService = {
  list: async (params?: ListRecurringParams): Promise<PaginatedRecurringResponse> => {
    const cleanParams: Record<string, string | number> = {}
    if (params?.page) cleanParams.page = params.page
    if (params?.type && params.type !== "ALL") cleanParams.type = params.type
    if (params?.status && params.status !== "ALL") cleanParams.status = params.status
    if (params?.frequency && params.frequency !== "ALL") cleanParams.frequency = params.frequency
    if (params?.search?.trim()) cleanParams.search = params.search.trim()

    const response = await api.get<PaginatedRecurringResponse>("/recurring/", {
      params: cleanParams,
    })
    return response.data
  },

  create: async (payload: RecurringPayload): Promise<RecurringItem> => {
    const response = await api.post<RecurringItem>("/recurring/", payload)
    return response.data
  },

  update: async (id: string, payload: Partial<RecurringPayload>): Promise<RecurringItem> => {
    const response = await api.patch<RecurringItem>(`/recurring/${id}/`, payload)
    return response.data
  },

  remove: async (id: string): Promise<RemoveRecurringResult> => {
    const response = await api.delete<RemoveRecurringResult | undefined>(`/recurring/${id}/`)
    if (response?.status === 204 || !response?.data?.action) {
      return { action: "deleted" }
    }
    return response.data
  },

  toggle: async (id: string): Promise<RecurringItem> => {
    const response = await api.post<RecurringItem>(`/recurring/${id}/toggle/`)
    return response.data
  },

  generateNow: async (id: string) => {
    const response = await api.post<{ recurring: RecurringItem; transaction: unknown }>(
      `/recurring/${id}/generate-now/`
    )
    return response.data
  },

  cancelPending: async (id: string, transactionId?: string): Promise<RecurringItem> => {
    const response = await api.post<RecurringItem>(`/recurring/${id}/cancel-pending/`, {
      ...(transactionId ? { transaction_id: transactionId } : {}),
    })
    return response.data
  },
}
