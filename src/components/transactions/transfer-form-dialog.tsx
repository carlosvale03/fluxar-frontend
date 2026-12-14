"use client"

import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  ArrowRightCircle,
  Calendar as CalendarIcon,
  Loader2,
  PlusCircle,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { TagSelector } from "@/components/tags/TagSelector"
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
import { usePlan } from "@/hooks/use-plan"
import { deCentavos, maiorQueZero, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import { Account, AccountTypeLabels } from "@/types/accounts"
import { Transaction } from "@/types/transactions"

const formSchema = z
  .object({
    description: z.string().optional(),
    // CONTRATO-17: o valor vai à API como texto decimal ("1234.56")
    amount: z.string().refine(maiorQueZero, "O valor precisa ser maior que zero."),
    date: z.date(),
    source_account_id: z.string().min(1, "Selecione a conta de origem."),
    target_account_id: z.string().min(1, "Selecione a conta que recebe."),
    tags: z.array(z.string()).default([]),
  })
  .refine((data) => data.source_account_id !== data.target_account_id, {
    message: "A conta que recebe precisa ser diferente da conta de origem.",
    path: ["target_account_id"],
  })

type FormValues = z.infer<typeof formSchema>

interface TransferFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  initialData?: Transaction | null
}

const TIPOS_CONTA = [
  "WALLET",
  "CHECKING",
  "VOUCHER",
  "SAVINGS",
  "PIGGY_BANK",
  "INVESTMENT",
] as const

export function TransferFormDialog({
  open,
  onOpenChange,
  onSuccess,
  initialData,
}: TransferFormDialogProps) {
  const tagsLiberadas = usePlan().podeUsar("tags") === true
  const [accounts, setAccounts] = useState<Account[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isFetchingDetails, setIsFetchingDetails] = useState(false)
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false)

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      description: "",
      amount: "",
      source_account_id: "",
      target_account_id: "",
    },
  })

  const fetchAccounts = async () => {
    try {
      const response = await api.get("/accounts/")
      const raw = response.data
      setAccounts(Array.isArray(raw) ? raw : (raw?.results ?? []))
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar as contas. Feche o formulário e abra de novo.",
        tentarDeNovo: fetchAccounts,
      })
    }
  }

  const fetchTransactionDetails = async (id: string) => {
    setIsFetchingDetails(true)
    try {
      const response = await api.get(`/transactions/${id}/`)
      const data = response.data

      let sourceId = ""
      let targetId = ""
      let partnerTransaction: any = null

      let partnerId: string | null = null
      if (data.related_transaction) {
        partnerId =
          typeof data.related_transaction === "object"
            ? data.related_transaction.id
            : data.related_transaction
      } else if (data.transfer_id) {
        try {
          const listRes = await api.get(`/transactions/?transfer_id=${data.transfer_id}`)
          const results = listRes.data?.results ?? []
          if (Array.isArray(results)) {
            const found = results.find((t: any) => t.id !== data.id)
            if (found) partnerId = found.id
          }
        } catch (err) {
          tratarErro(err, { mensagemPadrao: "Erro ao carregar a outra perna da transferência." })
        }
      }

      if (partnerId) {
        try {
          const relatedRes = await api.get(`/transactions/${partnerId}/`)
          partnerTransaction = relatedRes.data
        } catch (err) {
          tratarErro(err, { mensagemPadrao: "Erro ao carregar a outra perna da transferência." })
        }
      }

      const isOutgoing =
        data.type === "TRANSFER_OUT" ||
        data.type === "TRANSFER" ||
        (paraCentavos(data.amount) < 0 && data.type !== "TRANSFER_IN")

      if (isOutgoing) {
        sourceId =
          (typeof data.account === "object" ? data.account.id : data.account) ||
          data.account_from ||
          ""
        if (partnerTransaction) {
          targetId =
            (typeof partnerTransaction.account === "object"
              ? partnerTransaction.account.id
              : partnerTransaction.account) ||
            partnerTransaction.account_to ||
            ""
        }
        if (!targetId) targetId = data.account_to || data.target_account || ""
      } else {
        targetId =
          (typeof data.account === "object" ? data.account.id : data.account) ||
          data.account_to ||
          ""
        if (partnerTransaction) {
          sourceId =
            (typeof partnerTransaction.account === "object"
              ? partnerTransaction.account.id
              : partnerTransaction.account) ||
            partnerTransaction.account_from ||
            ""
        }
        if (!sourceId) sourceId = data.account_from || data.source_account || ""
      }

      const [year, month, day] = data.date.split("-").map(Number)

      form.reset({
        description: data.description,
        amount: deCentavos(Math.abs(paraCentavos(data.amount))),
        date: new Date(year, month - 1, day),
        source_account_id: sourceId,
        target_account_id: targetId,
        tags: data.tags?.map((t: any) => (typeof t === "string" ? t : t.id)) || [],
      })
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar a transferência. Feche e abra de novo.",
      })
    } finally {
      setIsFetchingDetails(false)
    }
  }

  useEffect(() => {
    if (open) {
      void fetchAccounts()

      if (initialData) {
        void fetchTransactionDetails(initialData.id)
      } else {
        form.reset({
          description: "",
          amount: "",
          date: new Date(),
          source_account_id: "",
          target_account_id: "",
          tags: [],
        })
      }
    }
  }, [open, initialData, form])

  const onSubmit = async (data: FormValues) => {
    setIsLoading(true)
    try {
      const formattedDate = format(data.date, "yyyy-MM-dd")

      if (initialData) {
        const amount = deCentavos(Math.abs(paraCentavos(data.amount)))
        let accountIdParam = ""
        let targetAccountIdParam = ""

        const isOutgoing =
          initialData.type === "TRANSFER_OUT" ||
          initialData.type === "TRANSFER" ||
          (paraCentavos(initialData.amount) < 0 && initialData.type !== "TRANSFER_IN")

        if (isOutgoing) {
          accountIdParam = data.source_account_id
          targetAccountIdParam = data.target_account_id
        } else {
          accountIdParam = data.target_account_id
          targetAccountIdParam = data.source_account_id
        }

        const editPayload = {
          description: data.description,
          amount,
          date: formattedDate,
          account: accountIdParam,
          target_account_id: targetAccountIdParam,
          type: initialData.type,
          tags: data.tags,
        }

        await api.put(`/transactions/${initialData.id}/`, editPayload)
        toast.success("Transferência atualizada.")
      } else {
        const createPayload = {
          description: data.description || "Transferência",
          amount: data.amount,
          date: formattedDate,
          account_from: data.source_account_id,
          account_to: data.target_account_id,
          type: "TRANSFER",
          tags: data.tags,
        }

        await api.post("/transactions/transfer/", createPayload)
        toast.success("Transferência registrada.")
      }

      onSuccess()
      onOpenChange(false)
    } catch (error) {
      tratarErro(error, {
        form,
        campos: {
          description: "description",
          amount: "amount",
          date: "date",
          account_from: "source_account_id",
          account_to: "target_account_id",
          tags: "tags",
        },
        mensagemPadrao: "Não foi possível salvar a transferência. Confira os campos e tente de novo.",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const renderOpcoesConta = () => (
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

      {TIPOS_CONTA.map((accType, typeIndex) => {
        const groupAccounts = accounts.filter((acc) => acc.is_active && acc.type === accType)
        if (groupAccounts.length === 0) return null

        return (
          <div key={accType}>
            {typeIndex > 0 &&
              accounts.some(
                (acc) => acc.is_active && TIPOS_CONTA.slice(0, typeIndex).includes(acc.type as any)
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
  )

  return (
    <>
      <Form {...form}>
        <ModalDeFormulario
          aberto={open}
          onFechar={() => onOpenChange(false)}
          titulo={initialData ? "Editar transferência" : "Nova transferência"}
          descricao={
            initialData
              ? "Ajuste os detalhes desta transferência."
              : "Mova um valor de uma conta para outra."
          }
          icone={ArrowRightCircle}
          tamanho="md"
          onSubmit={isFetchingDetails ? undefined : form.handleSubmit(onSubmit)}
          semValidacaoNativa
          acoes={
            isFetchingDetails ? (
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Fechar
              </Button>
            ) : (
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
                  {initialData ? "Salvar transferência" : "Registrar transferência"}
                </Button>
              </>
            )
          }
        >
          {isFetchingDetails ? (
            <div className="flex flex-col items-center justify-center gap-4 py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
              <p className="text-sm text-muted-foreground" role="status">
                Carregando a transferência
              </p>
            </div>
          ) : (
            <>
              <SecaoDoFormulario titulo="Descrição e valor">
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem className="space-y-2">
                      <FormLabel>Descrição</FormLabel>
                      <FormControl>
                        <Input placeholder="Ex.: Reserva, Investimento" {...field} />
                      </FormControl>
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
                              {field.value ? (
                                format(field.value, "dd 'de' MMM", { locale: ptBR })
                              ) : (
                                <span>Selecione a data</span>
                              )}
                              <CalendarIcon
                                className="ml-auto h-4 w-4 text-muted-foreground"
                                aria-hidden="true"
                              />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value}
                            onSelect={(date) => {
                              field.onChange(date)
                              setIsCalendarOpen(false)
                            }}
                            disabled={(date) =>
                              date > new Date("2100-01-01") || date < new Date("1900-01-01")
                            }
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </SecaoDoFormulario>

              <SecaoDoFormulario titulo="Contas envolvidas">
                <div className="relative rounded-lg border border-border p-4">
                  <div
                    aria-hidden="true"
                    className="absolute left-1/2 top-1/2 z-10 hidden h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border-strong bg-elevated text-info sm:flex"
                  >
                    <ArrowRightCircle className="h-4 w-4" />
                  </div>

                  <div className="relative grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-10">
                    <FormField
                      control={form.control}
                      name="source_account_id"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel>Sai de</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Conta de origem" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent className="max-h-[450px] p-2">
                              {renderOpcoesConta()}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="target_account_id"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel>Entra em</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Conta que recebe" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent className="max-h-[450px] p-2">
                              {renderOpcoesConta()}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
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
            </>
          )}
        </ModalDeFormulario>
      </Form>

      <AccountFormDialog
        open={isAccountDialogOpen}
        onOpenChange={setIsAccountDialogOpen}
        onSuccess={(conta) => {
          void fetchAccounts()
          if (!conta?.id) return
          if (!form.getValues("source_account_id")) {
            form.setValue("source_account_id", conta.id, { shouldValidate: true })
          } else {
            form.setValue("target_account_id", conta.id, { shouldValidate: true })
          }
        }}
      />
    </>
  )
}
