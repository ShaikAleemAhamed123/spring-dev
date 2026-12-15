export interface Account {
  id: number
  ownerName: string
  accountType: string
  balance: number
}

export interface CreateAccountRequest {
  ownerName: string
  accountType: string
  balance: number
}

export interface Expense {
  id: number
  title: string
  category: string
  amount: number
  createdAt: string
  account: Account | null
}

export interface CreateExpenseRequest {
  accountId: number
  title: string
  category: string
  amount: number
}
