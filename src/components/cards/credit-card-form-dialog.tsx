"use client"

import * as React from "react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Slot } from "@radix-ui/react-slot"
import * as z from "zod"
import { toast } from "sonner"
import {
  Building,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  CreditCard as CreditCardIcon,
  Palette,
  Plus,
  Search,
} from "lucide-react"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Button } from "@/components/ui/button"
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
import { usePlan } from "@/hooks/use-plan"
import { formatarMoeda, maiorQueZero } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { buscarInstituicoes, resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import { Account, AccountType } from "@/types/accounts"
import { CreditCard } from "@/types/cards"

const PRESET_COLORS = [
  "#6366f1",
  "#10b981",
  "#3b82f6",
  "#f43f5e",
  "#f59e0b",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#14b8a6",
  "#f97316",
  "#84cc16",
  "#64748b",
  "#475569",
  "#2dd4bf",
  "#fb7185",
  "#c084fc",
]

const COR_FALLBACK = "#64748B"

const cardSchema = z.object({
  name: z.string().min(1, "Informe o apelido do cartão."),
  // CONTRATO-17: o limite vai à API como texto decimal ("1234.56")
  limit: z.string().refine(maiorQueZero, {
    message: "Informe um limite maior que zero.",
  }),
  closing_day: z.string().refine(
    (val) => {
      const num = Number(val)
      return !isNaN(num) && num >= 1 && num <= 31
    },
    { message: "Escolha um dia de fechamento entre 1 e 31." }
  ),
  due_day: z.string().refine(
    (val) => {
      const num = Number(val)
      return !isNaN(num) && num >= 1 && num <= 31
    },
    { message: "Escolha um dia de vencimento entre 1 e 31." }
  ),
  institution: z.string().optional(),
  color: z.string().optional(),
  account_id: z.string().min(1, "Escolha a conta que paga a fatura."),
})

type CardFormValues = z.infer<typeof cardSchema>

interface CreditCardFormDialogProps {
  card?: CreditCard
  trigger?: React.ReactNode
  onSuccess?: () => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function CreditCardFormDialog({
  card,
  trigger,
  onSuccess,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
}: CreditCardFormDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  // PERM-20: criar ou excluir muda o uso dos limites do /auth/me
  const { atualizarUso, limiteAtingido } = usePlan()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [isVisualOpen, setIsVisualOpen] = useState(true)
  const [instituicaoAberta, setInstituicaoAberta] = useState(false)
  const [buscaInstituicao, setBuscaInstituicao] = useState("")
  const [novaContaAberta, setNovaContaAberta] = useState(false)

  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen
  const setOpen = isControlled ? setControlledOpen : setInternalOpen

  const isEditing = !!card
  const limiteContasAtingido = limiteAtingido?.("limite_contas") ?? false

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    watch,
    setError,
    formState: { errors },
  } = useForm<CardFormValues>({
    resolver: zodResolver(cardSchema),
    defaultValues: {
      name: "",
      limit: "",
      closing_day: "1",
      due_day: "10",
      institution: "other",
      color: "#6366f1",
      account_id: "",
    },
  })

  // Watch values for real-time preview
  const watchedName = watch("name")
  const watchedInstitution = watch("institution")
  const watchedColor = watch("color")
  const watchedLimit = watch("limit")
  const watchedAccountId = watch("account_id")

  const instituicaoEscolhida = useMemo(
    () =>
      watchedInstitution && watchedInstitution !== "other"
        ? resolverInstituicao(watchedInstitution)
        : null,
    [watchedInstitution]
  )

  const previaInstituicao = useMemo(
    () => resolverInstituicao(watchedInstitution, watchedName),
    [watchedInstitution, watchedName]
  )

  const instituicoesFiltradas = useMemo(
    () => buscarInstituicoes(buscaInstituicao, 40),
    [buscaInstituicao]
  )

  const corMarcaPreview = previaInstituicao?.cor ?? watchedColor ?? COR_FALLBACK

  useEffect(() => {
    if (!instituicaoAberta) setBuscaInstituicao("")
  }, [instituicaoAberta])

  useEffect(() => {
    if (!watchedInstitution || watchedInstitution === "other") {
      setIsVisualOpen(true)
    }
  }, [watchedInstitution])

  const carregarContas = useCallback(async () => {
    try {
      const res = await api.get<Account[] | { results?: Account[] }>("/accounts/")
      const raw = res.data
      const lista = Array.isArray(raw) ? raw : (raw?.results ?? [])
      setAccounts(lista)
      return lista
    } catch (err) {
      tratarErro(err, {
        mensagemPadrao: "Não foi possível carregar as contas. Feche o formulário e abra de novo.",
      })
      return null
    }
  }, [])

  // Fetch accounts when dialog opens
  useEffect(() => {
    if (!open) return
    void carregarContas()
  }, [open, carregarContas])

  useEffect(() => {
    if (card) {
      reset({
        name: card.name,
        limit: card.limit,
        closing_day: card.closing_day.toString(),
        due_day: card.due_day.toString(),
        institution: card.institution || "other",
        color: card.color || "#6366f1",
        account_id: card.account_id || "",
      })
    } else if (open) {
      reset({
        name: "",
        limit: "",
        closing_day: "1",
        due_day: "10",
        institution: "other",
        color: "#6366f1",
        account_id: "",
      })
    }
  }, [card, reset, open])

  const onSubmit = async (data: CardFormValues) => {
    setIsLoading(true)
    try {
      const payload = {
        name: data.name,
        limit: data.limit,
        closing_day: Number(data.closing_day),
        due_day: Number(data.due_day),
        institution: data.institution === "other" ? "" : (data.institution ?? ""),
        color: data.color,
        account_id: data.account_id,
      }

      if (isEditing && card) {
        await api.put(`/credit-cards/${card.id}/`, payload)
        toast.success("Cartão atualizado.")
      } else {
        await api.post("/credit-cards/", payload)
        toast.success("Cartão criado.")
        void atualizarUso?.()
      }

      setOpen?.(false)
      onSuccess?.()
    } catch (error) {
      // CONTRATO-30: o erro de cada campo vai para o campo; o resto, ao Sonner
      tratarErro(error, {
        form: { setError },
        campos: ["name", "limit", "closing_day", "due_day", "account_id"],
        mensagemPadrao: "Não foi possível salvar o cartão. Tente de novo.",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const contasElegiveis = useMemo(
    () =>
      accounts.filter(
        (acc) =>
          acc.is_active !== false &&
          (acc.type === AccountType.CHECKING ||
            acc.type === AccountType.WALLET ||
            acc.id === watchedAccountId)
      ),
    [accounts, watchedAccountId]
  )

  return (
    <>
      {trigger ? (
        React.isValidElement(trigger) ? (
          <Slot onClick={() => setOpen?.(true)}>{trigger}</Slot>
        ) : (
          <span className="contents" onClick={() => setOpen?.(true)}>
            {trigger}
          </span>
        )
      ) : null}

      <ModalDeFormulario
        aberto={open}
        onFechar={() => setOpen?.(false)}
        titulo={isEditing ? "Editar cartão" : "Novo cartão"}
        descricao={
          isEditing
            ? "Altere os dados do cartão de crédito."
            : "Cadastre um cartão de crédito ligado à conta que paga a fatura."
        }
        icone={CreditCardIcon}
        tamanho="sm"
        className="sm:max-w-[540px]"
        onSubmit={handleSubmit(onSubmit)}
        semValidacaoNativa
        acoes={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen?.(false)}
              disabled={isLoading}
            >
              Cancelar
            </Button>
            <Button type="submit" loading={isLoading}>
              {isEditing ? "Salvar alterações" : "Criar cartão"}
            </Button>
          </>
        }
      >
        {/* Prévia do cartão estilo pasta */}
        <div
          aria-hidden="true"
          className="overflow-hidden rounded-2xl border border-border bg-surface/60"
        >
          <div
            className="flex items-center justify-between gap-3 px-4 py-3"
            style={{
              background: `linear-gradient(135deg, color-mix(in srgb, ${corMarcaPreview} 16%, transparent) 0%, color-mix(in srgb, ${corMarcaPreview} 5%, transparent) 60%, transparent 100%)`,
            }}
          >
            <div className="flex min-w-0 items-center gap-3">
              <LogoInstituicao
                instituicao={previaInstituicao}
                corFallback={corMarcaPreview}
                tamanho="md"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-fg-secondary">
                  {previaInstituicao?.nome ?? "Meu cartão"}
                </p>
                <p className="display-s truncate text-foreground">
                  {watchedName || "Nome do cartão"}
                </p>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="label text-muted-foreground">Limite total</p>
              <p className="value-m text-foreground">{formatarMoeda(watchedLimit)}</p>
            </div>
          </div>
        </div>

        <SecaoDoFormulario titulo="Identificação">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Apelido do cartão</Label>
              <Input
                id="name"
                placeholder="Ex.: Nubank Principal"
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "name-erro" : undefined}
                {...register("name")}
              />
              {errors.name && (
                <p id="name-erro" className="text-xs text-outflow">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex min-h-5 items-center">
                  <Label htmlFor="instituicao-do-cartao">Instituição</Label>
                </div>
                <Popover open={instituicaoAberta} onOpenChange={setInstituicaoAberta} modal>
                  <PopoverTrigger asChild>
                    <Button
                      id="instituicao-do-cartao"
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={instituicaoAberta}
                      className="w-full justify-between px-3 font-normal"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {instituicaoEscolhida ? (
                          <>
                            <LogoInstituicao instituicao={instituicaoEscolhida} tamanho="xs" />
                            <span className="truncate">{instituicaoEscolhida.nome}</span>
                          </>
                        ) : (
                          <>
                            <Building
                              className="h-4 w-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <span className="truncate text-muted-foreground">
                              Outro / Sem instituição
                            </span>
                          </>
                        )}
                      </span>
                      <ChevronsUpDown
                        className="ml-2 h-4 w-4 shrink-0 opacity-50"
                        aria-hidden="true"
                      />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[300px] p-0 sm:w-[320px]">
                    <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                      <Search
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        value={buscaInstituicao}
                        onChange={(e) => setBuscaInstituicao(e.target.value)}
                        placeholder="Buscar banco ou código..."
                        aria-label="Buscar instituição"
                        className="h-7 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                      />
                    </div>
                    <div className="max-h-[240px] space-y-0.5 overflow-y-auto p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setValue("institution", "other")
                          setInstituicaoAberta(false)
                        }}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-elevated",
                          (!watchedInstitution || watchedInstitution === "other") &&
                            "bg-elevated font-medium"
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <Building className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          <span>Outro / Sem instituição</span>
                        </span>
                        {(!watchedInstitution || watchedInstitution === "other") && (
                          <Check className="h-4 w-4 text-gold-line" aria-hidden="true" />
                        )}
                      </button>

                      {instituicoesFiltradas.length === 0 ? (
                        <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                          Nenhuma instituição encontrada.
                        </p>
                      ) : (
                        instituicoesFiltradas.map((inst) => {
                          const selecionada = instituicaoEscolhida?.id === inst.id
                          return (
                            <button
                              key={inst.id}
                              type="button"
                              onClick={() => {
                                setValue("institution", inst.id)
                                setValue("color", inst.cor)
                                setIsVisualOpen(false)
                                setInstituicaoAberta(false)
                              }}
                              className={cn(
                                "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-elevated",
                                selecionada && "bg-elevated font-medium"
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <LogoInstituicao instituicao={inst} tamanho="xs" />
                                <span className="truncate">{inst.nome}</span>
                              </span>
                              <span className="flex shrink-0 items-center gap-1.5">
                                {inst.compe && (
                                  <span className="font-mono text-[11px] text-muted-foreground">
                                    {inst.compe}
                                  </span>
                                )}
                                {selecionada && (
                                  <Check className="h-4 w-4 text-gold-line" aria-hidden="true" />
                                )}
                              </span>
                            </button>
                          )
                        })
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <div className="flex min-h-5 items-center justify-between gap-2">
                  <Label htmlFor="account_id">Conta que paga a fatura</Label>
                  {!limiteContasAtingido && (
                    <button
                      type="button"
                      onClick={() => setNovaContaAberta(true)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-sm text-xs font-medium text-gold-line transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Nova conta
                    </button>
                  )}
                </div>
                <Select
                  onValueChange={(val) =>
                    setValue("account_id", val, { shouldValidate: true })
                  }
                  value={watchedAccountId}
                >
                  <SelectTrigger
                    id="account_id"
                    aria-invalid={!!errors.account_id}
                    aria-describedby={errors.account_id ? "account_id-erro" : undefined}
                    className={cn(errors.account_id && "border-outflow")}
                  >
                    <SelectValue placeholder="Selecione a conta" />
                  </SelectTrigger>
                  <SelectContent>
                    {contasElegiveis.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-muted-foreground">
                        Nenhuma conta corrente ou carteira ativa.
                      </div>
                    ) : (
                      contasElegiveis.map((acc) => {
                        const instConta = resolverInstituicao(acc.institution, acc.name)
                        return (
                          <SelectItem key={acc.id} value={acc.id}>
                            <div className="flex items-center gap-2">
                              <LogoInstituicao
                                instituicao={instConta}
                                corFallback={acc.color || undefined}
                                tipoConta={acc.type}
                                tamanho="xs"
                              />
                              <span>{acc.name}</span>
                            </div>
                          </SelectItem>
                        )
                      })
                    )}
                  </SelectContent>
                </Select>
                {errors.account_id && (
                  <p id="account_id-erro" className="text-xs text-outflow">
                    {errors.account_id.message}
                  </p>
                )}
              </div>
            </div>
          </div>
        </SecaoDoFormulario>

        <SecaoDoFormulario titulo="Ciclo e limite">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="limit">Limite total de crédito</Label>
              <MoneyInput
                id="limit"
                variante="destaque"
                value={watch("limit")}
                onValueChange={(val) => setValue("limit", val ?? "")}
                aria-invalid={!!errors.limit}
                aria-describedby={errors.limit ? "limit-erro" : undefined}
              />
              {errors.limit && (
                <p id="limit-erro" className="text-xs text-outflow">
                  {errors.limit.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="closing_day">Dia do fechamento</Label>
                <Input
                  id="closing_day"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="31"
                  className="font-mono"
                  aria-invalid={!!errors.closing_day}
                  aria-describedby={errors.closing_day ? "closing_day-erro" : undefined}
                  {...register("closing_day")}
                />
                {errors.closing_day && (
                  <p id="closing_day-erro" className="text-xs text-outflow">
                    {errors.closing_day.message}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="due_day">Dia do vencimento</Label>
                <Input
                  id="due_day"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="31"
                  className="font-mono"
                  aria-invalid={!!errors.due_day}
                  aria-describedby={errors.due_day ? "due_day-erro" : undefined}
                  {...register("due_day")}
                />
                {errors.due_day && (
                  <p id="due_day-erro" className="text-xs text-outflow">
                    {errors.due_day.message}
                  </p>
                )}
              </div>
            </div>
          </div>
        </SecaoDoFormulario>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setIsVisualOpen(!isVisualOpen)}
            aria-expanded={isVisualOpen}
            className="flex w-full cursor-pointer items-center justify-between rounded-sm"
          >
            <span className="label text-muted-foreground">Cor do cartão</span>
            <span className="flex items-center gap-1 text-sm text-fg-secondary transition-colors duration-fast hover:text-foreground">
              {isVisualOpen ? "Recolher" : "Personalizar"}
              {isVisualOpen ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {isVisualOpen && (
            <div className="space-y-4 rounded-xl border border-border p-4">
              <div className="grid grid-cols-8 gap-2">
                {PRESET_COLORS.map((color) => {
                  const isSelected = watchedColor === color
                  return (
                    <button
                      key={color}
                      type="button"
                      aria-label={`Cor ${color}`}
                      aria-pressed={isSelected}
                      className={cn(
                        "relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-transform duration-fast ease-az-out hover:scale-110",
                        isSelected && "ring-2 ring-ring ring-offset-2 ring-offset-background"
                      )}
                      style={{ backgroundColor: color }}
                      onClick={() => setValue("color", color)}
                    >
                      {isSelected && (
                        <Check
                          className="h-4 w-4 rounded-full bg-background p-0.5 text-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-col items-start gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
                <Label
                  htmlFor="cor-personalizada-cartao"
                  className="flex shrink-0 items-center gap-2 text-sm text-fg-secondary"
                >
                  <Palette className="h-4 w-4" aria-hidden="true" />
                  Cor personalizada
                </Label>

                <div className="flex w-full flex-1 items-center gap-3">
                  <Input
                    type="color"
                    aria-label="Escolher cor"
                    className="h-9 w-12 cursor-pointer p-1"
                    value={watchedColor || "#000000"}
                    onChange={(e) => setValue("color", e.target.value)}
                  />
                  <Input
                    id="cor-personalizada-cartao"
                    placeholder="#HEXADECIMAL"
                    value={watchedColor}
                    onChange={(e) => setValue("color", e.target.value)}
                    className="flex-1 font-mono uppercase"
                    maxLength={7}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </ModalDeFormulario>

      <AccountFormDialog
        open={novaContaAberta}
        onOpenChange={setNovaContaAberta}
        defaultType={AccountType.CHECKING}
        onSuccess={(contaCriada) => {
          void carregarContas().then((lista) => {
            if (contaCriada?.id) {
              if (!lista || !lista.some((c) => c.id === contaCriada.id)) {
                setAccounts((prev) => [contaCriada, ...prev])
              }
              setValue("account_id", contaCriada.id, { shouldValidate: true })
            }
          })
        }}
      />
    </>
  )
}
