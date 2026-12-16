"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar as CalendarIcon,
  CornerDownRight,
  Info,
  PlusCircle,
  Repeat,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { CategoryForm } from "@/components/categories/CategoryForm"
import { TagSelector } from "@/components/tags/TagSelector"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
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
import { usePlan } from "@/hooks/use-plan"
import { lerData, paraApi } from "@/lib/datas"
import { maiorQueZero } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { accountsService } from "@/services/accounts"
import { getCategories } from "@/services/categories"
import { recurringService } from "@/services/recurring"
import type { Account } from "@/types/accounts"
import type { Category } from "@/types/categories"
import type {
  RecurringFrequency,
  RecurringItem,
  RecurringPayload,
  RecurringType,
} from "@/types/recurring"

interface CategoriaOrganizada extends Category {
  isSubcategory: boolean
  parentIcon?: string
  parentColor?: string
}

interface RecorrenteFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  initialData?: RecurringItem | null
  accounts?: Account[]
}

type ErrosDeCampo = Partial<
  Record<
    "description" | "amount" | "type" | "frequency" | "account" | "category" | "start_date" | "end_date" | "tags",
    string
  >
>

function achatarCategorias(rawCats: Category[], tipo: RecurringType): CategoriaOrganizada[] {
  const filtradas = rawCats.filter((c) => c.type === tipo && c.is_active !== false)
  const lista: CategoriaOrganizada[] = []
  filtradas.forEach((parent) => {
    lista.push({ ...parent, isSubcategory: false })
    if (parent.subcategories) {
      parent.subcategories
        .filter((s) => s.is_active !== false)
        .forEach((child) => {
          lista.push({
            ...child,
            isSubcategory: true,
            parentIcon: parent.icon,
            parentColor: parent.color,
          })
        })
    }
  })
  return lista
}

export function RecorrenteFormDialog({
  open,
  onOpenChange,
  onSuccess,
  initialData,
  accounts: accountsProp,
}: RecorrenteFormDialogProps) {
  const { podeUsar, atualizarUso } = usePlan()
  const tagsLiberadas = podeUsar("tags") === true
  const isEdit = Boolean(initialData)

  const [type, setType] = useState<RecurringType>("EXPENSE")
  const [amount, setAmount] = useState("")
  const [description, setDescription] = useState("")
  const [frequency, setFrequency] = useState<RecurringFrequency>("MONTHLY")
  const [categoryId, setCategoryId] = useState("")
  const [accountId, setAccountId] = useState("")
  const [startDate, setStartDate] = useState<Date>(() => new Date())
  const [endDate, setEndDate] = useState<Date | undefined>(undefined)
  const [tags, setTags] = useState<string[]>([])
  const [erros, setErros] = useState<ErrosDeCampo>({})
  const [salvando, setSalvando] = useState(false)

  const [accounts, setAccounts] = useState<Account[]>(accountsProp ?? [])
  const [categories, setCategories] = useState<Category[]>([])
  const [carregandoDeps, setCarregandoDeps] = useState(false)

  const [startCalOpen, setStartCalOpen] = useState(false)
  const [endCalOpen, setEndCalOpen] = useState(false)
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false)
  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false)

  const contasAtivas = useMemo(
    () => accounts.filter((c) => c.is_active !== false),
    [accounts]
  )

  const categoriasDaAba = useMemo(
    () => achatarCategorias(categories, type),
    [categories, type]
  )

  const carregarDependencias = useCallback(async () => {
    setCarregandoDeps(true)
    try {
      const [cats, accs] = await Promise.all([
        getCategories(),
        accountsProp && accountsProp.length > 0 ? Promise.resolve(accountsProp) : accountsService.getAccounts(),
      ])
      setCategories(cats ?? [])
      setAccounts(accs ?? [])
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar contas e categorias.",
        tentarDeNovo: carregarDependencias,
      })
    } finally {
      setCarregandoDeps(false)
    }
  }, [accountsProp])

  useEffect(() => {
    if (!open) return
    void carregarDependencias()
  }, [open, carregarDependencias])

  useEffect(() => {
    if (!open) return
    if (initialData) {
      setType(initialData.type)
      setAmount(initialData.amount)
      setDescription(initialData.description)
      setFrequency(initialData.frequency)
      setCategoryId(initialData.category ?? initialData.category_detail?.id ?? "")
      setAccountId(initialData.account ?? initialData.account_detail?.id ?? "")
      setStartDate(lerData(initialData.start_date))
      setEndDate(initialData.end_date ? lerData(initialData.end_date) : undefined)
      setTags(initialData.tags ?? [])
    } else {
      setType("EXPENSE")
      setAmount("")
      setDescription("")
      setFrequency("MONTHLY")
      setCategoryId("")
      setAccountId((atual) => atual || contasAtivas[0]?.id || "")
      setStartDate(new Date())
      setEndDate(undefined)
      setTags([])
    }
    setErros({})
  }, [open, initialData, contasAtivas])

  const trocarTipo = (novoTipo: RecurringType) => {
    setType(novoTipo)
    setErros((prev) => ({ ...prev, type: undefined, category: undefined }))
    if (categoryId) {
      const catsDoNovoTipo = achatarCategorias(categories, novoTipo)
      if (!catsDoNovoTipo.some((c) => c.id === categoryId)) {
        setCategoryId("")
      }
    }
  }

  const validar = (): boolean => {
    const novos: ErrosDeCampo = {}
    if (!maiorQueZero(amount)) {
      novos.amount = "O valor precisa ser maior que zero."
    }
    if (description.trim().length < 2) {
      novos.description = "Informe uma descrição para identificar a recorrência."
    }
    if (!accountId) {
      novos.account = "Selecione uma conta."
    }
    if (endDate && paraApi(endDate) < paraApi(startDate)) {
      novos.end_date = "A data final deve ser igual ou posterior à data de início."
    }
    setErros(novos)
    return Object.keys(novos).length === 0
  }

  const salvar = async (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (!validar()) return

    setSalvando(true)
    const payload: RecurringPayload = {
      description: description.trim(),
      amount,
      type,
      frequency,
      account: accountId,
      category: categoryId || null,
      start_date: paraApi(startDate),
      end_date: endDate ? paraApi(endDate) : null,
      ...(tagsLiberadas ? { tags } : {}),
    }

    try {
      if (isEdit && initialData) {
        await recurringService.update(initialData.id, payload)
        toast.success("Recorrência atualizada.")
      } else {
        await recurringService.create(payload)
        toast.success("Recorrência criada.")
      }
      void atualizarUso()
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }
      onSuccess()
      onOpenChange(false)
    } catch (error) {
      const formFake = {
        setError: (campo: string, { message }: { type: string; message: string }) => {
          setErros((prev) => ({ ...prev, [campo]: message }))
        },
      }
      tratarErro(error, {
        form: formFake,
        campos: {
          description: "description",
          amount: "amount",
          type: "type",
          frequency: "frequency",
          account: "account",
          category: "category",
          start_date: "start_date",
          end_date: "end_date",
          tags: "tags",
        },
        mensagemPadrao: "Não foi possível salvar a recorrência. Confira os campos e tente de novo.",
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <ModalDeFormulario
        aberto={open}
        onFechar={() => !salvando && onOpenChange(false)}
        titulo={isEdit ? "Editar recorrência" : "Nova recorrência"}
        descricao={
          isEdit
            ? "Atualiza a regra e os próximos lançamentos pendentes. O que já foi efetivado segue intacto."
            : "Defina uma regra contínua para entradas ou despesas que se repetem."
        }
        icone={Repeat}
        tamanho="md"
        onSubmit={salvar}
        semValidacaoNativa
        acoes={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={salvando}
            >
              Cancelar
            </Button>
            <Button type="submit" loading={salvando} disabled={salvando || carregandoDeps}>
              {isEdit ? "Salvar alterações" : "Criar recorrência"}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {/* Tipo */}
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo da recorrência">
            <Button
              type="button"
              variant="outline"
              aria-pressed={type === "EXPENSE"}
              onClick={() => trocarTipo("EXPENSE")}
              className={cn(
                "h-10 cursor-pointer gap-2 rounded-xl",
                type === "EXPENSE"
                  ? "border-gold-line bg-elevated text-foreground"
                  : "text-fg-secondary"
              )}
            >
              <ArrowDownCircle className="h-4 w-4 text-outflow" aria-hidden="true" />
              Despesa fixa
            </Button>
            <Button
              type="button"
              variant="outline"
              aria-pressed={type === "INCOME"}
              onClick={() => trocarTipo("INCOME")}
              className={cn(
                "h-10 cursor-pointer gap-2 rounded-xl",
                type === "INCOME"
                  ? "border-gold-line bg-elevated text-foreground"
                  : "text-fg-secondary"
              )}
            >
              <ArrowUpCircle className="h-4 w-4 text-inflow" aria-hidden="true" />
              Entrada fixa
            </Button>
          </div>

          {/* Valor em linha própria de destaque */}
          <div className="space-y-1.5">
            <Label htmlFor="rec-valor">Valor</Label>
            <MoneyInput
              id="rec-valor"
              variante="destaque"
              value={amount}
              placeholder="R$ 0,00"
              onValueChange={(val) => {
                setAmount(val ?? "")
                if (erros.amount) setErros((prev) => ({ ...prev, amount: undefined }))
              }}
            />
            {erros.amount && <p className="text-xs text-outflow">{erros.amount}</p>}
          </div>

          {/* Descrição e Frequência */}
          <SecaoDoFormulario titulo="Regra da repetição">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="rec-descricao">Descrição</Label>
                <Input
                  id="rec-descricao"
                  placeholder={type === "INCOME" ? "Ex.: Salário, Pró-labore" : "Ex.: HBO Max, Aluguel"}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value)
                    if (erros.description) setErros((prev) => ({ ...prev, description: undefined }))
                  }}
                />
                {erros.description && <p className="text-xs text-outflow">{erros.description}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rec-frequencia">Frequência</Label>
                <Select
                  value={frequency}
                  onValueChange={(v) => setFrequency(v as RecurringFrequency)}
                >
                  <SelectTrigger id="rec-frequencia" className="cursor-pointer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DAILY">Diária</SelectItem>
                    <SelectItem value="WEEKLY">Semanal</SelectItem>
                    <SelectItem value="MONTHLY">Mensal</SelectItem>
                    <SelectItem value="YEARLY">Anual</SelectItem>
                  </SelectContent>
                </Select>
                {erros.frequency && <p className="text-xs text-outflow">{erros.frequency}</p>}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="rec-conta">Conta</Label>
                  <button
                    type="button"
                    onClick={() => setIsAccountDialogOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-gold-line hover:underline"
                  >
                    <PlusCircle className="h-3 w-3" aria-hidden="true" />
                    Nova
                  </button>
                </div>
                <Select
                  value={accountId}
                  onValueChange={(val) => {
                    setAccountId(val)
                    if (erros.account) setErros((prev) => ({ ...prev, account: undefined }))
                  }}
                >
                  <SelectTrigger id="rec-conta" className="cursor-pointer">
                    <SelectValue placeholder={carregandoDeps ? "Carregando..." : "Selecione uma conta"} />
                  </SelectTrigger>
                  <SelectContent>
                    {contasAtivas.length === 0 ? (
                      <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                        <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                        Nenhuma conta ativa
                      </div>
                    ) : (
                      contasAtivas.map((conta) => {
                        const inst = resolverInstituicao(conta.institution, conta.name)
                        return (
                          <SelectItem key={conta.id} value={conta.id}>
                            <span className="flex items-center gap-2">
                              <LogoInstituicao
                                instituicao={inst}
                                corFallback={conta.color}
                                tipoConta={conta.type}
                                tamanho="xs"
                              />
                              <span className="truncate">{conta.name}</span>
                            </span>
                          </SelectItem>
                        )
                      })
                    )}
                  </SelectContent>
                </Select>
                {erros.account && <p className="text-xs text-outflow">{erros.account}</p>}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="rec-categoria">Categoria</Label>
                  <button
                    type="button"
                    onClick={() => setIsCategoryDialogOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-gold-line hover:underline"
                  >
                    <PlusCircle className="h-3 w-3" aria-hidden="true" />
                    Nova
                  </button>
                </div>
                <Select
                  value={categoryId || "__none__"}
                  onValueChange={(val) => {
                    setCategoryId(val === "__none__" ? "" : val)
                    if (erros.category) setErros((prev) => ({ ...prev, category: undefined }))
                  }}
                >
                  <SelectTrigger id="rec-categoria" className="cursor-pointer">
                    <SelectValue placeholder="Selecione uma categoria (opcional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Sem categoria</SelectItem>
                    {categoriasDaAba.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        <span className={cn("flex items-center gap-2", cat.isSubcategory && "pl-4")}>
                          {cat.isSubcategory && (
                            <CornerDownRight className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                          )}
                          <LucideIcon
                            name={cat.icon || cat.parentIcon}
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: cat.color || cat.parentColor || undefined }}
                          />
                          <span className="truncate">{cat.name}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {erros.category && <p className="text-xs text-outflow">{erros.category}</p>}
              </div>
            </div>
          </SecaoDoFormulario>

          {/* Datas */}
          <SecaoDoFormulario titulo="Vigência">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Data de início</Label>
                <Popover open={startCalOpen} onOpenChange={setStartCalOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full cursor-pointer justify-start gap-2 font-normal"
                    >
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      {format(startDate, "dd/MM/yyyy", { locale: ptBR })}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={startDate}
                      onSelect={(d) => {
                        if (d) {
                          setStartDate(d)
                          setStartCalOpen(false)
                          if (erros.start_date) setErros((prev) => ({ ...prev, start_date: undefined }))
                        }
                      }}
                      locale={ptBR}
                    />
                  </PopoverContent>
                </Popover>
                {erros.start_date && <p className="text-xs text-outflow">{erros.start_date}</p>}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Data final (opcional)</Label>
                  {endDate && (
                    <button
                      type="button"
                      onClick={() => setEndDate(undefined)}
                      className="cursor-pointer text-xs text-muted-foreground hover:text-foreground"
                    >
                      Limpar
                    </button>
                  )}
                </div>
                <Popover open={endCalOpen} onOpenChange={setEndCalOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className={cn(
                        "w-full cursor-pointer justify-start gap-2 font-normal",
                        !endDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      {endDate ? format(endDate, "dd/MM/yyyy", { locale: ptBR }) : "Sem data final"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={endDate}
                      onSelect={(d) => {
                        setEndDate(d)
                        setEndCalOpen(false)
                        if (erros.end_date) setErros((prev) => ({ ...prev, end_date: undefined }))
                      }}
                      locale={ptBR}
                    />
                  </PopoverContent>
                </Popover>
                <p className="text-[11px] text-muted-foreground">
                  Opcional. Deixe vazio para repetir sem prazo.
                </p>
                {erros.end_date && <p className="text-xs text-outflow">{erros.end_date}</p>}
              </div>
            </div>
          </SecaoDoFormulario>

          {tagsLiberadas && (
            <div className="space-y-1.5">
              <Label>Marcadores</Label>
              <TagSelector selectedTagIds={tags} onChange={setTags} />
              {erros.tags && <p className="text-xs text-outflow">{erros.tags}</p>}
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-fg-secondary">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-line" aria-hidden="true" />
            <span>
              Cria 1 regra ativa e gera cada lançamento pendente automaticamente perto do
              vencimento, avisando na central do sino.
            </span>
          </div>
        </div>
      </ModalDeFormulario>

      <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
        <DialogContent size="sm" layout="formulario" className="bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle>Nova categoria</DialogTitle>
          </DialogHeader>
          <CategoryForm
            defaultType={type}
            onSuccess={(criada) => {
              setIsCategoryDialogOpen(false)
              void carregarDependencias()
              if (criada?.id) {
                setCategoryId(criada.id)
                setErros((prev) => ({ ...prev, category: undefined }))
              }
            }}
            onCancel={() => setIsCategoryDialogOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <AccountFormDialog
        open={isAccountDialogOpen}
        onOpenChange={setIsAccountDialogOpen}
        onSuccess={(conta) => {
          void carregarDependencias()
          if (conta?.id) {
            setAccountId(conta.id)
            setErros((prev) => ({ ...prev, account: undefined }))
          }
        }}
      />
    </>
  )
}
