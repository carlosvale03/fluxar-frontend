"use client"

import { useEffect, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { toast } from "sonner"
import { Landmark, Palette, Check, ChevronsUpDown, Search, Building } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { MoneyInput } from "@/components/ui/money-input"
import { ChevronDown, ChevronUp } from "lucide-react"
import { api } from "@/services/apiClient"
import { accountsService } from "@/services/accounts"
import { Account, AccountType, AccountTypeLabels } from "@/types/accounts"
import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { buscarInstituicoes, resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { deCentavos, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { usePlan } from "@/hooks/use-plan"

const PRESET_COLORS = [
  "#6366f1", // Indigo
  "#10b981", // Emerald
  "#3b82f6", // Blue
  "#f43f5e", // Rose
  "#f59e0b", // Amber
  "#8b5cf6", // Violet
  "#06b6d4", // Cyan
  "#ec4899", // Pink
  "#14b8a6", // Teal
  "#f97316", // Orange
  "#84cc16", // Lime
  "#64748b", // Slate
  "#475569", // Cool Gray
  "#2dd4bf", // Aquamarine
  "#fb7185", // Soft Rose
  "#c084fc", // Soft Purple
]

const accountSchema = z.object({
  name: z.string().min(1, "Informe o nome da conta."),
  type: z.nativeEnum(AccountType),
  // CONTRATO-17: o saldo inicial vai à API como texto decimal ("1234.56")
  initial_balance: z.string().refine((val) => !isNaN(paraCentavos(val)), {
      message: "Digite o saldo em números, como 1.250,00.",
  }),
  institution: z.string().optional(),
  color: z.string().optional(),
  is_active: z.boolean().optional(),
})

type AccountFormValues = z.infer<typeof accountSchema>

interface AccountFormDialogProps {
  account?: Account
  trigger?: React.ReactNode
  onSuccess?: () => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultType?: AccountType
  // Os dados foram salvos, mas o diálogo continua aberto (a inativação ou a
  // reativação foi recusada): a lista pode se atualizar sem fechar o diálogo
  onUpdated?: () => void
}

export function AccountFormDialog({ 
    account, 
    trigger, 
    onSuccess, 
    open: controlledOpen, 
    onOpenChange: setControlledOpen,
    defaultType = AccountType.CHECKING,
    onUpdated,
}: AccountFormDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  // PERM-20: criar ou excluir muda o uso dos limites do /auth/me
  const { atualizarUso } = usePlan()
  const [isVisualOpen, setIsVisualOpen] = useState(true)
  const [instituicaoAberta, setInstituicaoAberta] = useState(false)
  const [buscaInstituicao, setBuscaInstituicao] = useState("")
  
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen
  const setOpen = isControlled ? setControlledOpen : setInternalOpen

  const isEditing = !!account

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    watch,
    setError,
    formState: { errors },
  } = useForm<AccountFormValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      name: "",
      type: defaultType,
      initial_balance: "",
      institution: "",
      color: "#6366f1",
      is_active: true,
    },
  })

  const watchColor = watch("color")
  const watchInstitution = watch("institution")
  const watchName = watch("name")
  const watchType = watch("type")

  const instituicaoEscolhida = useMemo(
    () => (watchInstitution && watchInstitution !== "other" ? resolverInstituicao(watchInstitution) : null),
    [watchInstitution]
  )

  const previaInstituicao = useMemo(
    () => resolverInstituicao(watchInstitution, watchName),
    [watchInstitution, watchName]
  )

  const instituicoesFiltradas = useMemo(
    () => buscarInstituicoes(buscaInstituicao, 40),
    [buscaInstituicao]
  )

  useEffect(() => {
    if (!instituicaoAberta) setBuscaInstituicao("")
  }, [instituicaoAberta])

  useEffect(() => {
    if (!watchInstitution || watchInstitution === "other") {
      setIsVisualOpen(true)
    }
  }, [watchInstitution])

  useEffect(() => {
    if (account) {
      reset({
        name: account.name,
        type: account.type,
        initial_balance: account.initial_balance,
        institution: account.institution || "other",
        color: account.color || "#6366f1",
        is_active: account.is_active,
      })
    } else if (open) {
        reset({
            name: "",
            type: defaultType,
            initial_balance: "",
            institution: "other",
            color: "#6366f1",
            is_active: true,
        })
    }
  }, [account, reset, open, defaultType])

  const onSubmit = async (data: AccountFormValues) => {
    setIsLoading(true)
    // SALDO-54: o status não vai no PUT (o backend o ignora); o interruptor
    // inativa ou reativa a conta pelas rotas próprias
    const { is_active: ativa, ...dados } = data
    const payload = {
        ...dados,
        initial_balance: deCentavos(paraCentavos(data.initial_balance)),
        institution: data.institution === "other" ? "" : data.institution
    }

    if (isEditing && account) {
      const querAtiva = ativa ?? true
      const mudouStatus = querAtiva !== account.is_active
      const mudouDados =
        payload.name !== account.name ||
        payload.type !== account.type ||
        paraCentavos(payload.initial_balance) !== paraCentavos(account.initial_balance) ||
        (payload.institution ?? "") !== (account.institution ?? "") ||
        (payload.color ?? "") !== (account.color ?? "")
      let salvouDados = false
      let mudouNoBackend = false
      try {
        // Inativar: salva os dados antes, enquanto a conta ainda está ativa.
        // Reativar: reativa antes, para os dados irem a uma conta ativa
        if (mudouStatus && querAtiva) {
          await accountsService.reactivateAccount(account.id)
          mudouNoBackend = true
          void atualizarUso()
        }
        if (mudouDados || !mudouStatus) {
          await api.put(`/accounts/${account.id}/`, payload)
          salvouDados = true
        }
        if (mudouStatus && !querAtiva) {
          await accountsService.deactivateAccount(account.id)
          mudouNoBackend = true
          void atualizarUso()
        }
        toast.success(
          !mudouStatus ? "Conta atualizada." : querAtiva ? "Conta reativada." : "Conta inativada.",
        )
        setOpen?.(false)
        onSuccess?.()
      } catch (error) {
        // SALDO-49, SALDO-50 e SALDO-52: a recusa do backend vai ao Sonner, o
        // diálogo fica aberto e o interruptor volta ao status da conta
        if (mudouStatus && !mudouNoBackend) setValue("is_active", account.is_active)
        if (salvouDados || mudouNoBackend) onUpdated?.()
        tratarErro(error, {
          form: { setError },
          campos: ["name", "initial_balance"],
          mensagemPadrao: "Não foi possível salvar a conta. Tente de novo.",
        })
      } finally {
        setIsLoading(false)
      }
      return
    }

    try {
      await api.post("/accounts/", payload)
      toast.success("Conta criada.")
      void atualizarUso()
      setOpen?.(false)
      onSuccess?.()
    } catch (error) {
      // CONTRATO-30: o erro de cada campo vai para o campo; o resto, ao Sonner
      tratarErro(error, {
        form: { setError },
        campos: ["name", "initial_balance"],
        mensagemPadrao: "Não foi possível criar a conta. Tente de novo.",
      })
    } finally {
      setIsLoading(false)
    }
  }


  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}

      <DialogContent className="overflow-hidden p-0 sm:max-w-[520px]">
        <ScrollArea className="max-h-[90vh]">
            <div className="p-6">
                <DialogHeader className="mb-6">
                    <div className="flex items-center gap-3">
                        {/* Prévia da instituição / cor escolhida (dado do usuário, P-08) */}
                        <LogoInstituicao
                            instituicao={previaInstituicao}
                            corFallback={watchColor}
                            tipoConta={watchType}
                            tamanho="md"
                        />
                        <div>
                            <DialogTitle>
                                {isEditing ? "Editar conta" : "Nova conta"}
                            </DialogTitle>
                            <DialogDescription className="mt-1">
                                {isEditing
                                    ? "Altere os dados da conta."
                                    : "Cadastre uma conta bancária ou carteira."}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                    {/* Seção 1: Identificação */}
                    <fieldset className="space-y-4">
                        <legend className="label mb-3 text-muted-foreground">Identificação</legend>

                        <div className="space-y-2">
                            <Label htmlFor="name">Nome amigável da conta</Label>
                            <Input
                                id="name"
                                placeholder="Ex.: Nubank Pessoal"
                                aria-invalid={!!errors.name}
                                aria-describedby={errors.name ? "name-erro" : undefined}
                                {...register("name")}
                            />
                            {errors.name && <p id="name-erro" className="text-xs text-outflow">{errors.name.message}</p>}
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label htmlFor="instituicao">Instituição</Label>
                                <Popover open={instituicaoAberta} onOpenChange={setInstituicaoAberta} modal>
                                    <PopoverTrigger asChild>
                                        <Button
                                            id="instituicao"
                                            type="button"
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={instituicaoAberta}
                                            className="w-full justify-between px-3 font-normal"
                                        >
                                            <span className="flex min-w-0 items-center gap-2">
                                                {instituicaoEscolhida ? (
                                                    <>
                                                        <LogoInstituicao
                                                            instituicao={instituicaoEscolhida}
                                                            tamanho="xs"
                                                        />
                                                        <span className="truncate">{instituicaoEscolhida.nome}</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Building className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                                        <span className="truncate text-muted-foreground">Outro / Sem instituição</span>
                                                    </>
                                                )}
                                            </span>
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent align="start" className="w-[300px] p-0 sm:w-[320px]">
                                        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                                            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                            <Input
                                                value={buscaInstituicao}
                                                onChange={(e) => setBuscaInstituicao(e.target.value)}
                                                placeholder="Buscar banco, código ou benefício..."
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
                                                    (!watchInstitution || watchInstitution === "other") && "bg-elevated font-medium"
                                                )}
                                            >
                                                <span className="flex items-center gap-2">
                                                    <Building className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                                    <span>Outro / Sem instituição</span>
                                                </span>
                                                {(!watchInstitution || watchInstitution === "other") && (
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
                                <Label htmlFor="tipo-de-conta">Tipo de conta</Label>
                                <Select
                                    onValueChange={(val) => setValue("type", val as AccountType)}
                                    value={watch("type")}
                                >
                                    <SelectTrigger id="tipo-de-conta">
                                        <div className="flex items-center gap-2">
                                            <Landmark className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                            <SelectValue placeholder="Tipo" />
                                        </div>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(AccountTypeLabels).map(([key, label]) => (
                                            <SelectItem key={key} value={key}>{label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </fieldset>

                    {/* Seção 2: Financeiro */}
                    <fieldset className="space-y-4">
                        <legend className="label mb-3 text-muted-foreground">Saldo</legend>

                        <div className="space-y-2">
                            <Label htmlFor="initial_balance">Saldo inicial disponível</Label>
                            <MoneyInput
                                id="initial_balance"
                                variante="destaque"
                                value={watch("initial_balance")}
                                onValueChange={(val) => setValue("initial_balance", val ?? "")}
                                aria-invalid={!!errors.initial_balance}
                                aria-describedby={errors.initial_balance ? "initial_balance-erro" : undefined}
                            />
                            {errors.initial_balance && <p id="initial_balance-erro" className="text-xs text-outflow">{errors.initial_balance.message}</p>}
                        </div>
                    </fieldset>

                    {/* Seção 3: Visual */}
                    <div className="space-y-3">
                        <button
                            type="button"
                            onClick={() => setIsVisualOpen(!isVisualOpen)}
                            aria-expanded={isVisualOpen}
                            className="flex w-full cursor-pointer items-center justify-between rounded-sm"
                        >
                            <span className="label text-muted-foreground">Cor da conta</span>
                            <span className="flex items-center gap-1 text-sm text-fg-secondary transition-colors duration-fast hover:text-foreground">
                                {isVisualOpen ? "Recolher" : "Personalizar"}
                                {isVisualOpen ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
                            </span>
                        </button>

                        {isVisualOpen && (
                            <div className="space-y-4 rounded-lg border border-border p-4">
                                <div className="grid grid-cols-8 gap-2">
                                    {PRESET_COLORS.map((color) => {
                                        const isSelected = watchColor === color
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
                                                    <Check className="h-4 w-4 rounded-full bg-background p-0.5 text-foreground" aria-hidden="true" />
                                                )}
                                            </button>
                                        )
                                    })}
                                </div>

                                <div className="flex flex-col items-start gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
                                    <Label htmlFor="cor-personalizada" className="flex shrink-0 items-center gap-2 text-sm text-fg-secondary">
                                        <Palette className="h-4 w-4" aria-hidden="true" />
                                        Cor personalizada
                                    </Label>

                                    <div className="flex w-full flex-1 items-center gap-3">
                                        <Input
                                            type="color"
                                            aria-label="Escolher cor"
                                            className="h-9 w-12 cursor-pointer p-1"
                                            value={watchColor || "#000000"}
                                            onChange={(e) => setValue("color", e.target.value)}
                                        />
                                        <Input
                                            id="cor-personalizada"
                                            placeholder="#HEXADECIMAL"
                                            value={watchColor}
                                            onChange={(e) => setValue("color", e.target.value)}
                                            className="flex-1 font-mono uppercase"
                                            maxLength={7}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* SALDO-54: inativar e reativar valem só para uma conta que já existe */}
                    {isEditing && (
                    <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
                        <div className="space-y-0.5">
                            <Label htmlFor="is_active" className="cursor-pointer text-sm font-semibold">Conta ativa</Label>
                            <p className="text-xs text-muted-foreground">Inativar tira a conta das listas e dos totais. O histórico continua.</p>
                        </div>
                        <Switch
                            id="is_active"
                            checked={!!watch("is_active")}
                            onCheckedChange={(checked) => setValue("is_active", checked)}
                        />
                    </div>
                    )}

                    <DialogFooter>
                        <Button type="submit" loading={isLoading} className="w-full sm:w-auto">
                            {isEditing ? "Salvar alterações" : "Criar conta"}
                        </Button>
                    </DialogFooter>
                </form>
            </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
