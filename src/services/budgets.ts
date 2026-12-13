import { api } from "./apiClient"
import { Budget, BudgetInput, BudgetFilters } from "@/types/budgets"

export interface BudgetSuggestionItem {
    category_id: string
    category_name: string
    parent_name: string | null
    color: string
    icon: string
    current_budget_id: string | null
    current_limit: string | null
    avg_3m: string
}

export interface BudgetSuggestionsResponse {
    month: number
    year: number
    items: BudgetSuggestionItem[]
}

export const getBudgets = async (filters?: BudgetFilters): Promise<Budget[]> => {
    // CONTRATO-01: coleção completa, como array; o erro sobe para a tela
    const response = await api.get<Budget[]>("/budgets/", { params: filters })
    return response.data
}

export const getBudgetById = async (id: string): Promise<Budget> => {
    const response = await api.get<Budget>(`/budgets/${id}/`)
    return response.data
}

export const createBudget = async (data: BudgetInput): Promise<Budget> => {
    const response = await api.post<Budget>("/budgets/", data)
    return response.data
}

export const updateBudget = async (id: string, data: Partial<BudgetInput>): Promise<Budget> => {
    const response = await api.put<Budget>(`/budgets/${id}/`, data)
    return response.data
}

export const deleteBudget = async (id: string): Promise<void> => {
    await api.delete(`/budgets/${id}/`)
}

export const bulkImportBudgets = async (source_ids: string[], month: number, year: number): Promise<{ message: string; imported_count?: number; skipped_count?: number }> => {
    const response = await api.post("/budgets/bulk_import/", { source_ids, month, year })
    return response.data
}

export const getBudgetSuggestions = async (month: number, year: number): Promise<BudgetSuggestionsResponse> => {
    const response = await api.get<BudgetSuggestionsResponse>("/budgets/suggestions/", {
        params: { month, year }
    })
    return response.data
}

export const bulkUpsertBudgets = async (payload: {
    month: number
    year: number
    items: Array<{ category_id: string; amount_limit: string }>
}): Promise<{ created_count: number; updated_count: number }> => {
    const response = await api.post("/budgets/bulk-upsert/", payload)
    return response.data
}

export const reallocateBudget = async (payload: {
    source_budget_id: string
    target_budget_id: string
    amount: string
}): Promise<{ source_limit: string; target_limit: string }> => {
    const response = await api.post("/budgets/reallocate/", payload)
    return response.data
}
