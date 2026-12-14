"use client"

import { useEffect, useRef, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Calendar as CalendarIcon, Loader2, PlusCircle, Receipt, Wallet } from "lucide-react"
import { toast } from "sonner"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalDeFormulario, SecaoDoFormulario } from "@/components/ui/modal-de-formulario"
import { MoneyInput } from "@/components/ui/money-input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { lerData } from "@/lib/datas"
import { formatarMoeda, maiorQueZero, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { api, mensagemDeErro } from "@/services/apiClient"
import { Account, AccountTypeLabels } from "@/types/accounts"
import { CreditCard, Invoice } from "@/types/cards"

const formSchema = z.object({
  // CONTRATO-17: o valor vai à API como texto decimal ("1234.56")
  amount: z.string().refine(maiorQueZero, "O valor precisa ser maior que zero."),
  date: z.date(),
  account_id: z.string().min(1, "Selecione a conta que paga a fatura."),
  description: z.string().optional(),
})

type FormValues = z.infer<typeof formSchema>

interface InvoicePaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  invoiceId?: string
  initialAmount?: string
}

const TIPOS_CONTA_PAGAMENTO = [
  "WALLET",
  "CHECKING",
  "SAVINGS",
  "PIGGY_BANK",
  "INVESTMENT",
] as const

export function InvoicePaymentDialog({
  open,
  onOpenChange,
  onSuccess,
  invoiceId: propInvoiceId,
  initialAmount,
}: InvoicePaymentDialogProps) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [cards, setCards] = useState<CreditCard[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])

  const [selectedCardId, setSelectedCardId] = useState<string>("")
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>("")
  const [selectedInvoiceObject, setSelectedInvoiceObject] = useState<Invoice | null>(null)
  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false)

  const [isLoading, setIsLoading] = useState(false)

  const chaveDaTentativa = useRef("")
  useEffect(() => {
    if (open) chaveDaTentativa.current = crypto.randomUUID()
  }, [open])

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      amount: "",
      date: new Date(),
      account_id: "",
      description: "Pagamento de fatura",
    },
  })

  const fetchAccounts = async () => {
    try {
      const response = await api.get("/accounts/")
      const data = response.data
      setAccounts(Array.isArray(data) ? data : (data?.results ?? []))
    } catch (err) {
      tratarErro(err, {
        mensagemPadrao: "Não foi possível carregar as contas.",
        tentarDeNovo: fetchAccounts,
      })
    }
  }

  const fetchInvoices = async (cardId: string) => {
    try {
      const response = await api.get(`/credit-cards/${cardId}/invoices/`)
      const raw = response.data
      const allInvoices = Array.isArray(raw) ? raw : (raw?.results ?? [])
      const payableInvoices = allInvoices.filter((inv: any) => inv.status !== "PAID")
      setInvoices(payableInvoices)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar as faturas.",
        tentarDeNovo: () => fetchInvoices(cardId),
      })
    }
  }

  useEffect(() => {
    if (open) {
      const initialize = async () => {
        setIsLoading(true)
        try {
          await fetchAccounts()

          form.reset({
            amount: initialAmount || "",
            date: new Date(),
            account_id: "",
            description: "Pagamento de fatura",
          })
          setSelectedCardId("")
          setSelectedInvoiceId("")
          setSelectedInvoiceObject(null)
          setInvoices([])

          if (propInvoiceId) {
            const invoiceRes = await api.get(`/invoices/${propInvoiceId}/`)
            const invoice = invoiceRes.data
            setSelectedInvoiceObject(invoice)

            if (invoice.credit_card_id) {
              const cardRes = await api.get(`/credit-cards/${invoice.credit_card_id}/`)
              const cardData = cardRes.data
              if (cardData.account_id) {
                form.setValue("account_id", cardData.account_id)
              }
            }
          } else {
            const cardsResponse = await api.get("/credit-cards/")
            const rawCards = cardsResponse.data
            setCards(Array.isArray(rawCards) ? rawCards : (rawCards?.results ?? []))
          }
        } catch (error) {
          tratarErro(error, {
            mensagemPadrao: "Não foi possível carregar os dados do pagamento. Feche e abra de novo.",
          })
        } finally {
          setIsLoading(false)
        }
      }

      void initialize()
    }
  }, [open, propInvoiceId, initialAmount, form])

  useEffect(() => {
    if (selectedCardId && cards.length > 0) {
      const card = cards.find((c) => c.id === selectedCardId)
      if (card) {
        if (card.account_id) {
          form.setValue("account_id", card.account_id)
        }
        void fetchInvoices(card.id)
      }
    }
  }, [selectedCardId, cards, form])

  const targetInvoiceId = propInvoiceId || selectedInvoiceId

  const onSubmit = async (data: FormValues) => {
    if (!targetInvoiceId) return

    setIsLoading(true)
    try {
      const payload = {
        amount: data.amount,
        account_id: data.account_id,
        date: format(data.date, "yyyy-MM-dd"),
        idempotency_key: chaveDaTentativa.current,
      }

      await api.post(`/invoices/${targetInvoiceId}/pay/`, payload)

      toast.success("Pagamento registrado.")
      onSuccess()
      onOpenChange(false)
    } catch (error) {
      toast.error(
        mensagemDeErro(error, "Não foi possível registrar o pagamento. Confira os campos e tente de novo.")
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <>
      <Form {...form}>
        <ModalDeFormulario
          aberto={open}
          onFechar={() => onOpenChange(false)}
          titulo="Pagar fatura"
          descricao="Registre o pagamento de uma fatura do cartão."
          icone={Receipt}
          tamanho="md"
          onSubmit={form.handleSubmit(onSubmit)}
          semValidacaoNativa
          acaoNoCabecalho={<Badge variant="secondary">Saída da conta</Badge>}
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
              <Button type="submit" loading={isLoading} disabled={!targetInvoiceId}>
                Registrar pagamento
              </Button>
            </>
          }
        >
          <SecaoDoFormulario titulo="Pagamento">
            <div className="grid grid-cols-1 gap-4 rounded-lg border border-border p-4">
              <FormField
                control={form.control}
                name="account_id"
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel>Pagar com a conta</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione a conta" />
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

                          {TIPOS_CONTA_PAGAMENTO.map((accType, typeIndex) => {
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
                                      TIPOS_CONTA_PAGAMENTO.slice(0, typeIndex).includes(acc.type as any)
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
                          })}
                        </div>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Valor do pagamento em linha própria (destaque) */}
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel>Valor do pagamento</FormLabel>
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
                  <FormItem className="space-y-2">
                    <FormLabel>Data do pagamento</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full justify-start font-mono font-normal",
                              !field.value && "text-muted-foreground"
                            )}
                          >
                            {field.value ? format(field.value, "dd/MM/yyyy") : "Selecione a data"}
                            <CalendarIcon
                              className="ml-auto h-4 w-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto overflow-hidden p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          initialFocus
                          locale={ptBR}
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </SecaoDoFormulario>

          <SecaoDoFormulario titulo="Fatura a pagar">
            {selectedInvoiceObject && propInvoiceId ? (
              <div className="space-y-4 rounded-lg border border-border p-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Receipt className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      <div>
                        <p className="label text-muted-foreground">Fatura</p>
                        <p className="text-sm font-medium">
                          {format(lerData(selectedInvoiceObject.due_date), "MMMM 'de' yyyy", {
                            locale: ptBR,
                          })}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    {selectedInvoiceObject.status === "OVERDUE" ? (
                      <Badge variant="destructive">Vencida</Badge>
                    ) : selectedInvoiceObject.status === "CLOSED" ? (
                      <Badge variant="warning">Fechada</Badge>
                    ) : (
                      <Badge variant="info">Aberta</Badge>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 border-t border-border pt-3">
                  <div>
                    <p className="label text-muted-foreground">Vencimento</p>
                    <p className="font-mono text-sm">
                      {format(lerData(selectedInvoiceObject.due_date), "dd/MM/yyyy")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="label text-muted-foreground">Total previsto</p>
                    <p className="value-m">{formatarMoeda(selectedInvoiceObject.total_amount)}</p>
                  </div>
                </div>
              </div>
            ) : propInvoiceId ? (
              <div className="flex h-24 w-full items-center justify-center rounded-lg border border-border">
                <Loader2
                  className="h-5 w-5 animate-spin text-muted-foreground"
                  aria-label="Carregando a fatura"
                />
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 rounded-lg border border-border p-4">
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="cartao-da-fatura">Cartão</Label>
                      <Select onValueChange={setSelectedCardId} value={selectedCardId}>
                        <SelectTrigger id="cartao-da-fatura">
                          <SelectValue placeholder="Selecione o cartão" />
                        </SelectTrigger>
                        <SelectContent>
                          {cards.map((card) => (
                            <SelectItem key={card.id} value={card.id}>
                              <div className="flex items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    "h-2.5 w-2.5 rounded-full",
                                    !card.color && "bg-muted-foreground"
                                  )}
                                  style={card.color ? { backgroundColor: card.color } : undefined}
                                />
                                {card.name}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {selectedCardId && (
                      <div className="space-y-2">
                        <Label htmlFor="fatura-a-pagar">Fatura</Label>
                        <Select
                          onValueChange={(val) => {
                            setSelectedInvoiceId(val)
                            const inv = invoices.find((i) => i.id === val)
                            if (inv) {
                              setSelectedInvoiceObject(inv)
                              form.setValue("amount", inv.total_amount)
                              const monthName = format(lerData(inv.due_date), "MMMM", { locale: ptBR })
                              const formattedDate =
                                monthName.charAt(0).toUpperCase() +
                                monthName.slice(1) +
                                format(lerData(inv.due_date), "/yyyy")
                              form.setValue("description", `Fatura ${formattedDate}`)
                            }
                          }}
                          value={selectedInvoiceId}
                        >
                          <SelectTrigger id="fatura-a-pagar">
                            <SelectValue placeholder="Selecione o mês" />
                          </SelectTrigger>
                          <SelectContent className="max-h-[250px]">
                            {invoices.length === 0 ? (
                              <SelectItem value="none" disabled>
                                Nenhuma fatura disponível
                              </SelectItem>
                            ) : (
                              invoices.map((inv) => {
                                const date = lerData(inv.due_date)
                                const month = format(date, "MMMM", { locale: ptBR })
                                const capitalizedMonth = month.charAt(0).toUpperCase() + month.slice(1)
                                const year = format(date, "yyyy")

                                return (
                                  <SelectItem key={inv.id} value={inv.id}>
                                    <div className="flex w-full min-w-[200px] items-center justify-between">
                                      <span>
                                        {capitalizedMonth} {year}
                                      </span>
                                      <span className="ml-4 font-mono text-xs text-muted-foreground">
                                        {formatarMoeda(inv.total_amount)}
                                      </span>
                                    </div>
                                  </SelectItem>
                                )
                              })
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {!targetInvoiceId && (
                      <p role="alert" className="text-sm text-outflow">
                        Escolha a fatura a pagar.
                      </p>
                    )}
                  </div>
                </div>

                {selectedInvoiceObject && (
                  <div className="space-y-4 rounded-lg border border-border p-4">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <div className="space-y-1">
                        <p className="label text-muted-foreground">Fatura</p>
                        <div className="flex items-center gap-2">
                          <Receipt className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          <p className="text-sm font-medium">
                            {format(lerData(selectedInvoiceObject.due_date), "MMMM 'de' yyyy", {
                              locale: ptBR,
                            })}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1 text-right">
                        <p className="label text-muted-foreground">Situação</p>
                        {selectedInvoiceObject.status === "OVERDUE" ? (
                          <Badge variant="destructive">Vencida</Badge>
                        ) : selectedInvoiceObject.status === "CLOSED" ? (
                          <Badge variant="warning">Fechada</Badge>
                        ) : (
                          <Badge variant="info">Aberta</Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <p className="label text-muted-foreground">Vencimento</p>
                        <span className="font-mono text-sm">
                          {format(lerData(selectedInvoiceObject.due_date), "dd/MM/yyyy")}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="label text-muted-foreground">Total devido</p>
                        <p className="value-l">{formatarMoeda(selectedInvoiceObject.total_amount)}</p>
                      </div>
                    </div>

                    <div className="pt-2">
                      <div className="label mb-1.5 flex items-center justify-between text-muted-foreground">
                        <span>Parte paga</span>
                        <span>
                          {Math.round(
                            (paraCentavos(form.watch("amount")) /
                              paraCentavos(selectedInvoiceObject.total_amount)) *
                              100
                          )}
                          %
                        </span>
                      </div>
                      <Progress
                        value={
                          (paraCentavos(form.watch("amount")) /
                            paraCentavos(selectedInvoiceObject.total_amount)) *
                          100
                        }
                        className="h-1.5"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </SecaoDoFormulario>

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem className="space-y-2">
                <FormLabel>Descrição (opcional)</FormLabel>
                <FormControl>
                  <Input placeholder="Ex.: Pagamento parcial da fatura" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </ModalDeFormulario>
      </Form>

      <AccountFormDialog
        open={isAccountDialogOpen}
        onOpenChange={setIsAccountDialogOpen}
        onSuccess={(conta) => {
          void fetchAccounts()
          if (conta?.id) {
            form.setValue("account_id", conta.id, { shouldValidate: true })
          }
        }}
      />
    </>
  )
}
