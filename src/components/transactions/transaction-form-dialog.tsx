"use client"

import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  AlignLeft,
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarDays,
  CornerDownRight,
  PlusCircle,
  Repeat,
  Search,
  Sparkles,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { CategoryForm } from "@/components/categories/CategoryForm"
import { AvisoCompacto } from "@/components/planos/recurso-bloqueado"
import { TagSelector } from "@/components/tags/TagSelector"
import { SeloDeSugerida } from "@/components/transactions/selo-de-sugerida"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { LucideIcon } from "@/components/ui/icon-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalDeFormulario, SecaoDoFormulario } from "@/components/ui/modal-de-formulario"
import { MoneyInput } from "@/components/ui/money-input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { usePlan } from "@/hooks/use-plan"
import { maiorQueZero } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import { textoDaPrincipal } from "@/services/vinculos"
import { Account, AccountTypeLabels } from "@/types/accounts"
import { Category } from "@/types/categories"
import { PrincipalDoVinculo, Transaction } from "@/types/transactions"

const formSchema = z
  .object({
    description: z.string().min(3, "A descrição deve ter pelo menos 3 caracteres."),
    // CONTRATO-17: o valor vai à API como texto decimal ("1234.56")
    amount: z.string().refine(maiorQueZero, "O valor precisa ser maior que zero."),
    date: z.date(),
    category_id: z.string().min(1, "Selecione uma categoria."),
    account_id: z.string().min(1, "Selecione uma conta."),
    type: z.enum(["INCOME", "EXPENSE"]),
    is_recurring: z.boolean().default(false).optional(),
    frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).optional(),
    tags: z.array(z.string()).default([]),
  })
  .refine(
    (data) => {
      if (data.is_recurring && !data.frequency) {
        return false
      }
      return true
    },
    {
      message: "Selecione a frequência da recorrência.",
      path: ["frequency"],
    }
  )

type FormValues = z.infer<typeof formSchema>

interface TransactionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: (criada?: Transaction) => void
  type: "INCOME" | "EXPENSE"
  initialData?: any
  principal?: PrincipalDoVinculo | null
}

export function TransactionFormDialog({
  open,
  onOpenChange,
  onSuccess,
  type,
  initialData,
  principal,
}: TransactionFormDialogProps) {
  const principalDoNovo = !initialData && type === "EXPENSE" ? (principal ?? null) : null
  const [categories, setCategories] = useState<any[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [updateScope, setUpdateScope] = useState<"SINGLE" | "ALL">("SINGLE")
  const { podeUsar } = usePlan()
  const recorrentesLiberadas = podeUsar("transacoes_recorrentes") === true
  const tagsLiberadas = podeUsar("tags") === true
  const [recentTransactions, setRecentTransactions] = useState<any[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false)
  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false)

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      description: "",
      amount: "",
      type,
      category_id: "",
    },
  })

  const isIncome = type === "INCOME"

  const fetchDependencies = async () => {
    try {
      const [catRes, accRes] = await Promise.all([
        api.get(`/categories/?type=${type}`),
        api.get("/accounts/"),
      ])

      const rawCats: Category[] = Array.isArray(catRes.data)
        ? catRes.data
        : (catRes.data?.results ?? [])
      const organized: any[] = []
      rawCats.forEach((parent) => {
        organized.push({ ...parent, isSubcategory: false })
        if (parent.subcategories) {
          parent.subcategories.forEach((child) => {
            organized.push({
              ...child,
              isSubcategory: true,
              parentIcon: parent.icon,
              parentColor: parent.color,
            })
          })
        }
      })

      const rawAccs: Account[] = Array.isArray(accRes.data)
        ? accRes.data
        : (accRes.data?.results ?? [])

      setCategories(organized)
      setAccounts(rawAccs)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao:
          "Não foi possível carregar as categorias e as contas. Feche o formulário e abra de novo.",
        tentarDeNovo: fetchDependencies,
      })
    }
  }

  const onSubmit = async (data: FormValues) => {
    setIsLoading(true)
    try {
      const payload = {
        ...data,
        date: format(data.date, "yyyy-MM-dd"),
      }

      const isEdit = !!initialData
      const endpoint = isEdit ? `/transactions/${initialData.id}/` : "/transactions/"

      const finalPayload = {
        ...payload,
        account: payload.account_id,
        category: payload.category_id,
        tags: payload.tags,
        ...(principalDoNovo ? { principal: principalDoNovo.id } : {}),
      }
      delete (finalPayload as any).account_id
      delete (finalPayload as any).category_id
      if (isEdit && !tagsLiberadas) {
        Reflect.deleteProperty(finalPayload, "tags")
      }

      let response
      let criada: Transaction | undefined
      if (isEdit) {
        if (updateScope === "ALL" && initialData.recurring_source) {
          const bulkPayload = {
            recurring_source: initialData.recurring_source,
            description: finalPayload.description,
            amount: finalPayload.amount,
            category: finalPayload.category,
            account: finalPayload.account,
            type: finalPayload.type,
          }
          response = await api.patch("/transactions/bulk-update/", bulkPayload)
          toast.success("Série recorrente atualizada.")
        } else {
          response = await api.put<Transaction>(endpoint, finalPayload)
          toast.success("Lançamento atualizado.")
          if (initialData.status === "PENDING" && response.data?.status === "COMPLETED") {
            criada = response.data
          }
        }
      } else {
        response = await api.post<Transaction>(endpoint, finalPayload)
        criada = response.data
        toast.success("Lançamento registrado.")
      }

      onSuccess(criada)
      onOpenChange(false)
    } catch (error) {
      tratarErro(error, {
        form,
        campos: {
          description: "description",
          amount: "amount",
          date: "date",
          category: "category_id",
          account: "account_id",
          type: "type",
          tags: "tags",
          frequency: "frequency",
        },
        mensagemPadrao: "Não foi possível salvar o lançamento. Confira os campos e tente de novo.",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const watchDescription = form.watch("description")

  useEffect(() => {
    if (open && watchDescription && watchDescription.length === 1 && recentTransactions.length === 0) {
      const fetchSuggestions = async () => {
        try {
          const res = await api.get("/transactions/", { params: { page_size: 50, type } })
          const records = res.data?.results ?? []
          setRecentTransactions(records)
        } catch (error) {
          tratarErro(error, {
            mensagemPadrao: "Não foi possível carregar as sugestões. Continue digitando a descrição.",
          })
        }
      }
      void fetchSuggestions()
    }
  }, [open, watchDescription, type, recentTransactions.length])

  const suggestions = recentTransactions
    .filter(
      (t) =>
        t.type === type &&
        watchDescription &&
        watchDescription.length >= 1 &&
        t.description.toLowerCase().includes(watchDescription.toLowerCase()) &&
        t.description.toLowerCase() !== watchDescription.toLowerCase()
    )
    .reduce((acc: any[], current) => {
      const x = acc.find((item) => item.description === current.description)
      if (!x) return acc.concat([current])
      return acc
    }, [])
    .slice(0, 5)

  const handleSelectSuggestion = (suggestion: any) => {
    form.setValue("description", suggestion.description)

    if (suggestion.category) {
      const catId = typeof suggestion.category === "object" ? suggestion.category.id : suggestion.category
      form.setValue("category_id", catId)
    }

    if (suggestion.account) {
      const accId = typeof suggestion.account === "object" ? suggestion.account.id : suggestion.account
      form.setValue("account_id", accId)
    }

    setShowSuggestions(false)
    toast.success("Categoria e conta preenchidas pelo histórico.", {
      icon: <Sparkles className="h-4 w-4" />,
      duration: 2000,
    })
  }

  useEffect(() => {
    if (open) {
      setRecentTransactions([])
      if (initialData && initialData.date) {
        const [year, month, day] = initialData.date.split("-").map(Number)
        form.reset({
          description: initialData.description,
          amount: initialData.amount,
          date: new Date(year, month - 1, day),
          type: initialData.type,
          category_id:
            (typeof initialData.category === "object"
              ? (initialData.category as any).id
              : initialData.category) ||
            initialData.category_detail?.id ||
            "",
          account_id:
            (typeof initialData.account === "object"
              ? (initialData.account as any).id
              : initialData.account) ||
            initialData.account_detail?.id ||
            "",
          tags: initialData.tags?.map((t: any) => (typeof t === "string" ? t : t.id)) || [],
          is_recurring: false,
          frequency: undefined,
        })
      } else {
        form.reset({
          description: "",
          amount: "",
          date: new Date(),
          type,
          category_id: "",
          account_id: "",
          is_recurring: false,
          frequency: undefined,
          tags: [],
        })
      }
      void fetchDependencies()
    }
  }, [open, type, initialData, form])

  const iconeCabecalho = isIncome ? ArrowUpCircle : ArrowDownCircle

  return (
    <>
      <Form {...form}>
        <ModalDeFormulario
          aberto={open}
          onFechar={() => onOpenChange(false)}
          titulo={initialData ? "Editar lançamento" : isIncome ? "Nova entrada" : "Nova saída"}
          descricao={
            initialData
              ? "Ajuste os detalhes deste lançamento."
              : isIncome
                ? "Registre um valor que entrou numa conta."
                : "Registre um valor que saiu de uma conta."
          }
          icone={iconeCabecalho}
          tamanho="md"
          onSubmit={form.handleSubmit(onSubmit)}
          semValidacaoNativa
          acoes={
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isLoading}
              >
                Cancelar
              </Button>
              <Button type="submit" loading={isLoading}>
                {initialData ? "Salvar lançamento" : `Registrar ${isIncome ? "entrada" : "saída"}`}
              </Button>
            </>
          }
        >
          {/* VINCULO-01 */}
          {principalDoNovo && (
            <div
              role="note"
              className="rounded-sm border border-l-[3px] border-border border-l-info bg-surface px-4 py-2 text-sm text-fg-secondary"
            >
              {textoDaPrincipal(principalDoNovo)}
            </div>
          )}

          <SecaoDoFormulario titulo="Descrição e valor">
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel>Descrição</FormLabel>
                  <div className="relative">
                    <AlignLeft
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <FormControl>
                      <Input
                        placeholder="Ex.: Salário, Mercado, Aluguel"
                        {...field}
                        onChange={(e) => {
                          field.onChange(e)
                          setShowSuggestions(true)
                        }}
                        autoComplete="off"
                        onFocus={() => setShowSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                        className="pl-9"
                      />
                    </FormControl>

                    {showSuggestions && suggestions.length > 0 && (
                      <div className="absolute left-0 top-[calc(100%+4px)] z-20 w-full overflow-hidden rounded-lg border border-border-strong bg-popover animate-in fade-in zoom-in-95 duration-fast">
                        <div className="border-b border-border p-2">
                          <div className="flex items-center gap-2 px-2 py-1">
                            <Search className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                            <span className="label text-muted-foreground">Lançamentos anteriores</span>
                          </div>
                        </div>
                        <div className="p-1">
                          {suggestions.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => handleSelectSuggestion(s)}
                              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2 text-left transition-colors duration-fast hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-none"
                            >
                              <div className="flex items-center gap-3">
                                <Repeat className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <div>
                                  <p className="text-sm font-medium">{s.description}</p>
                                  <p className="text-xs text-muted-foreground">Preencher categoria e conta</p>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                                <span className="inline-flex items-center gap-1.5">
                                  <span
                                    aria-hidden="true"
                                    className={cn(
                                      "h-2 w-2 rounded-full",
                                      !s.category_color && "bg-muted-foreground"
                                    )}
                                    style={s.category_color ? { backgroundColor: s.category_color } : undefined}
                                  />
                                  {s.category_name || "Categoria"}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className={cn("h-2 w-2 rounded-full", !s.account_color && "bg-muted-foreground")}
                                  style={s.account_color ? { backgroundColor: s.account_color } : undefined}
                                />
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Valor em linha própria (destaque) */}
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel>Valor</FormLabel>
                  <FormControl>
                    <MoneyInput
                      variante="destaque"
                      value={field.value ?? ""}
                      onValueChange={(valor) => field.onChange(valor ?? "")}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem className="flex flex-col space-y-2">
                  <FormLabel>Data</FormLabel>
                  <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start font-normal",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          {field.value ? (
                            format(field.value, "dd 'de' MMMM", { locale: ptBR })
                          ) : (
                            <span>Selecione a data</span>
                          )}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto overflow-hidden p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={(date) => {
                          field.onChange(date)
                          setIsCalendarOpen(false)
                        }}
                        disabled={(date) => date > new Date("2100-01-01") || date < new Date("1900-01-01")}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
          </SecaoDoFormulario>

          <SecaoDoFormulario titulo="Categoria, conta e marcadores">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="category_id"
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel>Categoria</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="[&_.show-in-trigger]:flex [&_.trigger-hidden]:hidden">
                          <SelectValue placeholder="Selecione a categoria" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-[450px] p-2">
                        <div className="flex flex-col">
                          <Button
                            type="button"
                            variant="ghost"
                            className="mb-1 w-full justify-start gap-2"
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              setIsCategoryDialogOpen(true)
                            }}
                          >
                            <PlusCircle aria-hidden="true" />
                            Criar categoria
                          </Button>

                          <div className="mb-2 px-2">
                            <Separator />
                          </div>

                          {categories.map((cat: any, index: number) => {
                            const isMaster = !cat.isSubcategory
                            const isFirstMaster =
                              isMaster && !categories.slice(0, index).some((c: any) => !c.isSubcategory)
                            const showSeparator = isMaster && !isFirstMaster

                            return (
                              <div key={cat.id}>
                                {showSeparator && (
                                  <div className="my-2 px-2">
                                    <Separator />
                                  </div>
                                )}
                                <SelectItem
                                  value={cat.id}
                                  className={cn("group", cat.isSubcategory ? "py-1.5" : "py-2")}
                                >
                                  <div className={cn("flex items-center gap-3", cat.isSubcategory && "pl-8")}>
                                    {cat.isSubcategory && (
                                      <div className="trigger-hidden flex shrink-0 items-center">
                                        <CornerDownRight className="mr-2 h-3 w-3 text-muted-foreground" />
                                      </div>
                                    )}

                                    <div
                                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
                                      style={{
                                        backgroundColor: `${cat.color}15`,
                                        color: cat.color,
                                      }}
                                    >
                                      <LucideIcon name={cat.icon || "Tag"} className="h-4 w-4" />
                                    </div>

                                    <div className="flex flex-col">
                                      <span
                                        className={cn(
                                          "transition-colors duration-fast",
                                          cat.isSubcategory
                                            ? "text-sm text-fg-secondary group-data-[highlighted]:text-foreground"
                                            : "text-sm font-medium"
                                        )}
                                      >
                                        {cat.name}
                                      </span>
                                      {!cat.isSubcategory && (
                                        <span className="trigger-hidden text-xs text-muted-foreground">
                                          Categoria principal
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </SelectItem>
                              </div>
                            )
                          })}
                        </div>
                      </SelectContent>
                    </Select>
                    {initialData?.category_suggested && field.value === initialData.category_detail?.id && (
                      <SeloDeSugerida />
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="account_id"
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel>Conta</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <div className="flex items-center gap-2">
                            <Wallet className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                            <SelectValue placeholder="Selecione a conta" />
                          </div>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-[450px] p-2">
                        <div className="flex flex-col">
                          <Button
                            type="button"
                            variant="ghost"
                            className="mb-1 w-full justify-start gap-2"
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              setIsAccountDialogOpen(true)
                            }}
                          >
                            <PlusCircle aria-hidden="true" />
                            Criar conta
                          </Button>

                          <div className="mb-2 px-2">
                            <Separator />
                          </div>

                          {["WALLET", "CHECKING", "VOUCHER", "SAVINGS", "PIGGY_BANK", "INVESTMENT"].map(
                            (accType, typeIndex) => {
                              const groupAccounts = accounts.filter(
                                (acc) => acc.is_active && acc.type === accType
                              )
                              if (groupAccounts.length === 0) return null

                              return (
                                <div key={accType}>
                                  {typeIndex > 0 &&
                                    accounts.some(
                                      (acc) =>
                                        acc.is_active &&
                                        [
                                          "WALLET",
                                          "CHECKING",
                                          "VOUCHER",
                                          "SAVINGS",
                                          "PIGGY_BANK",
                                          "INVESTMENT",
                                        ]
                                          .slice(0, typeIndex)
                                          .includes(acc.type)
                                    ) && (
                                      <div className="my-2 px-2">
                                        <Separator />
                                      </div>
                                    )}
                                  <div className="mb-1 px-3 py-1">
                                    <span className="label text-muted-foreground">
                                      {AccountTypeLabels[accType as keyof typeof AccountTypeLabels]}
                                    </span>
                                  </div>
                                  {groupAccounts.map((acc) => (
                                    <SelectItem key={acc.id} value={acc.id} className="group py-2">
                                      <div className="flex items-center gap-3">
                                        <div
                                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
                                          style={{
                                            backgroundColor: `${acc.color}15`,
                                            color: acc.color,
                                          }}
                                        >
                                          <Wallet className="h-4 w-4" />
                                        </div>

                                        <div className="flex flex-col text-left">
                                          <span className="text-sm font-medium">{acc.name}</span>
                                          <span className="text-xs text-muted-foreground">
                                            {AccountTypeLabels[acc.type] || "Conta"}
                                          </span>
                                        </div>
                                      </div>
                                    </SelectItem>
                                  ))}
                                </div>
                              )
                            }
                          )}
                        </div>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {tagsLiberadas && (
              <FormField
                control={form.control}
                name="tags"
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel>Marcadores</FormLabel>
                    <FormControl>
                      <TagSelector selectedTagIds={field.value} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
          </SecaoDoFormulario>

          <SecaoDoFormulario titulo="Repetição">
            {initialData && initialData.recurring_source ? (
              recorrentesLiberadas ? (
                <div className="space-y-3 rounded-lg border border-border-subtle bg-surface p-4">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Repeat className="h-4 w-4 text-info" aria-hidden="true" />
                    Série recorrente:
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor="escopo-edicao-transacao">Aplicar alterações a</Label>
                    <Select
                      value={updateScope}
                      onValueChange={(v) => setUpdateScope(v as "SINGLE" | "ALL")}
                    >
                      <SelectTrigger id="escopo-edicao-transacao" className="w-[210px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SINGLE">Só este lançamento</SelectItem>
                        <SelectItem value="ALL">Este e os próximos</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ) : (
                <AvisoCompacto />
              )
            ) : recorrentesLiberadas ? (
              <div className="rounded-lg border border-border-subtle bg-surface/50 p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Repeat className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      <Label htmlFor="repetir-lancamento" className="text-sm font-medium">
                        Repetir lançamento
                      </Label>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Cria automaticamente nas próximas datas.
                    </p>
                  </div>

                  <FormField
                    control={form.control}
                    name="is_recurring"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Switch
                            id="repetir-lancamento"
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>

                {recorrentesLiberadas && form.watch("is_recurring") && (
                  <div className="mt-4 border-t border-border-subtle pt-4">
                    <FormField
                      control={form.control}
                      name="frequency"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel>Frequência</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Selecione a frequência" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="DAILY">Diariamente</SelectItem>
                              <SelectItem value="WEEKLY">Semanalmente</SelectItem>
                              <SelectItem value="MONTHLY">Mensalmente</SelectItem>
                              <SelectItem value="YEARLY">Anualmente</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                )}
              </div>
            ) : (
              <AvisoCompacto />
            )}
          </SecaoDoFormulario>
        </ModalDeFormulario>
      </Form>

      {/* Modal secundário: nova categoria */}
      <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
        <DialogContent size="sm" layout="formulario" className="bg-card text-card-foreground">
          <DialogHeader className="mb-4">
            <DialogTitle>Nova categoria</DialogTitle>
            <DialogDescription>Crie uma categoria sem sair do lançamento.</DialogDescription>
          </DialogHeader>
          <CategoryForm
            defaultType={type}
            onSuccess={(categoriaCriada) => {
              setIsCategoryDialogOpen(false)
              void fetchDependencies()
              if (categoriaCriada?.id) {
                form.setValue("category_id", categoriaCriada.id, { shouldValidate: true })
              }
            }}
            onCancel={() => setIsCategoryDialogOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Modal secundário: nova conta */}
      <AccountFormDialog
        open={isAccountDialogOpen}
        onOpenChange={setIsAccountDialogOpen}
        onSuccess={(conta) => {
          void fetchDependencies()
          if (conta?.id) {
            form.setValue("account_id", conta.id, { shouldValidate: true })
          }
        }}
      />
    </>
  )
}
