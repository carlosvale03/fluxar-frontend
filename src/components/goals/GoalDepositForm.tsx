"use client"

import { useCallback, useEffect, useState } from "react"
import { ArrowRight, PiggyBank, Plus } from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { toast } from "sonner"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { ModalDeFormulario } from "@/components/ui/modal-de-formulario"
import { MoneyInput } from "@/components/ui/money-input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { hojeNaApi } from "@/lib/datas"
import { formatarMoeda, maiorQueZero } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { accountsService } from "@/services/accounts"
import { goalsService } from "@/services/goals"
import { Account } from "@/types/accounts"
import { Cofrinho, Goal, GoalDepositData, SALDO_LIVRE } from "@/types/goals"

const depositSchema = z.object({
  // CONTRATO-17 e CONTRATO-19: o MoneyInput lê o valor por AD-009 e entrega
  // o texto decimal ("1500.00") que vai à API
  amount: z.string().refine(maiorQueZero, {
    message: "O valor precisa ser maior que zero.",
  }),
  account_from: z.string().min(1, "Escolha a conta de origem."),
})

type DepositFormValues = z.infer<typeof depositSchema>

interface GoalDepositFormProps {
  goal: Goal | null
  // META-13: o cofrinho da meta, com o saldo livre
  cofrinho?: Cofrinho | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function GoalDepositForm({
  goal,
  cofrinho,
  open,
  onOpenChange,
  onSuccess,
}: GoalDepositFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [isAccountFormOpen, setIsAccountFormOpen] = useState(false)

  const form = useForm<DepositFormValues>({
    resolver: zodResolver(depositSchema),
    defaultValues: {
      amount: "",
      account_from: "",
    },
  })

  const fetchAccounts = useCallback(async (): Promise<Account[]> => {
    try {
      const raw = await accountsService.getAccounts()
      const lista = Array.isArray(raw)
        ? raw
        : ((raw as unknown as { results?: Account[] } | null)?.results ?? [])
      // META-13 e SALDO-17: o próprio cofrinho não é origem; o dinheiro dele
      // entra pelo saldo livre
      const filtradas = lista.filter(
        (acc: Account) => acc.id !== goal?.account && acc.is_active !== false
      )
      setAccounts(filtradas)
      return filtradas
    } catch (error) {
      // CONTRATO-33: nenhuma falha silenciosa
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar as contas. Tente de novo.",
        tentarDeNovo: fetchAccounts,
      })
      return []
    }
  }, [goal?.account])

  useEffect(() => {
    if (open) {
      void fetchAccounts()
      form.reset({ amount: "", account_from: "" })
    }
  }, [open, form, fetchAccounts])

  const handleAccountCreated = async () => {
    const idsAntes = new Set(accounts.map((a) => a.id))
    const atualizadas = await fetchAccounts()
    const nova = atualizadas.find((a) => !idsAntes.has(a.id))
    if (nova) {
      form.setValue("account_from", nova.id, { shouldValidate: true })
    }
  }

  const onSubmit = async (values: DepositFormValues) => {
    if (!goal) return

    try {
      setIsLoading(true)
      // CONTRATO-25: a data do aporte vai sem hora, no calendário do usuário
      const dados: GoalDepositData = { amount: values.amount, date: hojeNaApi() }
      if (values.account_from === SALDO_LIVRE) {
        // META-13: do saldo livre do cofrinho, sem transferência
        dados.from_free_balance = true
      } else {
        dados.account_from = values.account_from
      }
      await goalsService.deposit(goal.id, dados)

      toast.success("Aporte registrado.")
      onSuccess()
      onOpenChange(false)
    } catch (error) {
      // CONTRATO-30: o erro de cada campo vai para o campo
      tratarErro(error, {
        form,
        campos: { amount: "amount", account_from: "account_from", account_id: "account_from" },
        mensagemPadrao: "Não foi possível registrar o aporte. Tente de novo.",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const origem = form.watch("account_from")

  return (
    <>
      <Form {...form}>
        <ModalDeFormulario
          aberto={open}
          onFechar={() => onOpenChange(false)}
          titulo="Guardar dinheiro"
          descricao={goal ? `Aporte no destino ${goal.name}.` : "Registrar aporte no destino."}
          icone={PiggyBank}
          tamanho="sm"
          onSubmit={form.handleSubmit(onSubmit)}
          semValidacaoNativa
          dispensavel={false}
          acoes={
            <>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={isLoading}>
                Registrar aporte
              </Button>
            </>
          }
        >
          <FormField
            control={form.control}
            name="account_from"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between gap-2">
                  <FormLabel>Conta de origem</FormLabel>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => setIsAccountFormOpen(true)}
                    className="h-auto gap-1 p-0 text-xs text-gold-line"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Nova conta
                  </Button>
                </div>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="h-auto min-h-10 py-2">
                      <SelectValue placeholder="Escolha de onde vem o dinheiro" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value={SALDO_LIVRE}>
                      {cofrinho
                        ? `Saldo livre do cofrinho (${formatarMoeda(cofrinho.free_balance)})`
                        : "Saldo livre do cofrinho"}
                    </SelectItem>
                    {accounts.map((account) => {
                      const inst = resolverInstituicao(account.institution, account.name)
                      return (
                        <SelectItem key={account.id} value={account.id}>
                          <div className="flex items-center gap-2.5">
                            <LogoInstituicao
                              instituicao={inst}
                              corFallback={account.color}
                              tipoConta={account.type}
                              tamanho="xs"
                            />
                            <div className="flex flex-col">
                              <span className="font-medium">{account.name}</span>
                              <span className="text-xs text-muted-foreground">
                                Saldo: {formatarMoeda(account.balance)}
                              </span>
                            </div>
                          </div>
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Valor do aporte</FormLabel>
                <FormControl>
                  <MoneyInput
                    name={field.name}
                    ref={field.ref}
                    variante="destaque"
                    value={field.value}
                    onValueChange={(valor) => field.onChange(valor ?? "")}
                    onBlur={field.onBlur}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="space-y-3 rounded-xl border border-border-subtle bg-elevated/70 p-4">
            <p className="label text-muted-foreground">Resumo do movimento</p>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">Origem</p>
                <p className="truncate text-sm font-medium">
                  {origem === SALDO_LIVRE
                    ? "Saldo livre"
                    : accounts.find((a) => a.id === origem)?.name ?? "Conta"}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1 text-right">
                <p className="text-xs text-muted-foreground">Destino</p>
                <p className="truncate text-sm font-medium">{goal?.name}</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {origem === SALDO_LIVRE
                ? "O valor sai do saldo livre do cofrinho, sem transferência."
                : "O valor vai para o cofrinho como uma transferência entre contas."}
            </p>
          </div>
        </ModalDeFormulario>
      </Form>

      {isAccountFormOpen && (
        <AccountFormDialog
          open={isAccountFormOpen}
          onOpenChange={setIsAccountFormOpen}
          onSuccess={() => void handleAccountCreated()}
        />
      )}
    </>
  )
}
