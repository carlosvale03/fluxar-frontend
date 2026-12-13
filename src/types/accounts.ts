
export enum AccountType {
    CHECKING = "CHECKING",
    SAVINGS = "SAVINGS",
    WALLET = "WALLET",
    INVESTMENT = "INVESTMENT",
    PIGGY_BANK = "PIGGY_BANK",
    VOUCHER = "VOUCHER"
}

export const AccountTypeLabels: Record<AccountType, string> = {
    [AccountType.CHECKING]: "Conta Corrente",
    [AccountType.SAVINGS]: "Poupança",
    [AccountType.WALLET]: "Carteira",
    [AccountType.INVESTMENT]: "Investimento",
    [AccountType.PIGGY_BANK]: "Cofrinho",
    [AccountType.VOUCHER]: "Voucher"
}

export interface Account {
    id: string
    name: string
    type: AccountType
    balance: string
    initial_balance: string
    currency?: string
    is_active: boolean
    institution?: string
    color?: string
    created_at: string
    updated_at: string
}

export interface CreateAccountDTO {
    name: string
    type: AccountType
    initial_balance: string
    institution?: string
    color?: string
    is_active?: boolean
}

export interface UpdateAccountDTO extends Partial<CreateAccountDTO> {
    is_active?: boolean
}
