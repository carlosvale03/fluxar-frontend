"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Plus, Scale, Search, SlidersHorizontal, Check, LayoutGrid, Layers, AlertTriangle } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Valor } from "@/components/ui/valor"
import { ConfirmacaoDestrutiva } from "@/components/ui/confirmacao-destrutiva"
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
    SheetFooter,
} from "@/components/ui/sheet"
import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { AccountCard } from "@/components/accounts/account-card"
import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { BalanceAdjustmentDialog } from "@/components/accounts/balance-adjustment-dialog"
import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { api, mensagemDeErro } from "@/services/apiClient"
import { accountsService, StatusDaConta } from "@/services/accounts"
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { Account, AccountType } from "@/types/accounts"
import { usePlan } from "@/hooks/use-plan"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { AvisoDeLimite } from "@/components/planos/aviso-de-limite"
import { cn } from "@/lib/utils"
import { deCentavos, lerValorDigitado, paraCentavos } from "@/lib/dinheiro"

const quickFilterOptions = [
    { label: "Todas", value: "ALL" },
    { label: "Conta Corrente", value: AccountType.CHECKING },
    { label: "Carteira", value: AccountType.WALLET },
    { label: "Poupança", value: AccountType.SAVINGS },
    { label: "Investimentos", value: AccountType.INVESTMENT },
    { label: "Cofrinhos", value: AccountType.PIGGY_BANK },
    { label: "Voucher", value: AccountType.VOUCHER },
]

const GRUPOS_CONTAS: {
    id: string
    titulo: string
    apoio: string
    tipos: AccountType[]
}[] = [
    {
        id: "dia-a-dia",
        titulo: "Dia a dia",
        apoio: "Conta corrente e carteira",
        tipos: [AccountType.CHECKING, AccountType.WALLET],
    },
    {
        id: "vouchers",
        titulo: "Vouchers e Benefícios",
        apoio: "Vale alimentação, refeição e benefícios",
        tipos: [AccountType.VOUCHER],
    },
    {
        id: "reservas",
        titulo: "Reservas e Cofrinhos",
        apoio: "Poupança e metas guardadas",
        tipos: [AccountType.SAVINGS, AccountType.PIGGY_BANK],
    },
    {
        id: "investimentos",
        titulo: "Investimentos",
        apoio: "Aplicações e corretoras",
        tipos: [AccountType.INVESTMENT],
    },
]

// Filtro ligado: contorno e texto em ouro de linha, com o ícone de marcado
// (a cor nunca é a única informação)
const classeDoFiltro = (ativo: boolean) =>
    cn(
        "transition-colors duration-fast",
        ativo ? "border-gold-line bg-elevated text-foreground" : "text-fg-secondary"
    )

function mesmoConjuntoTipos(atual: AccountType[], alvo: AccountType[]): boolean {
    return atual.length === alvo.length && alvo.every((t) => atual.includes(t))
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedAccount, setSelectedAccount] = useState<Account | undefined>(undefined)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isAdjustmentOpen, setIsAdjustmentOpen] = useState(false)
  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null)

  // Filter States
  const [filterTypes, setFilterTypes] = useState<AccountType[]>([])
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false)
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "INACTIVE" | "ALL">("ACTIVE")
  const [selectedBanks, setSelectedBanks] = useState<string[]>([])
  const [minBalance, setMinBalance] = useState("")
  const [maxBalance, setMaxBalance] = useState("")
  const [modoVisao, setModoVisao] = useState<"agrupado" | "grade">("agrupado")

  const { limiteAtingido, atualizarUso } = usePlan()
  const { abrirConferirSaldos, abrirRegistro } = useRegistroGlobal()

  // Extract unique institutions from registered accounts
  const availableBanks = Array.from(new Set(accounts.map(a => a.institution).filter(Boolean))) as string[]

  // PERM-18 e PERM-20: o limite e o uso vêm do acesso do /auth/me
  const hasReachedLimit = limiteAtingido("limite_contas")

  // SALDO-53: "Ativas" usa a lista padrão; "Inativas" e "Todas" pedem ao
  // backend as contas inativas também
  const statusDaBusca: StatusDaConta | undefined =
    statusFilter === "INACTIVE" ? "inactive" : statusFilter === "ALL" ? "all" : undefined
  // Só a resposta da busca mais recente vale (o filtro pode mudar no meio)
  const ultimaBusca = useRef(0)

  const fetchAccounts = useCallback(async () => {
    const busca = ++ultimaBusca.current
    try {
      setIsLoading(true)
      const data = await accountsService.getAccounts(statusDaBusca)
      if (busca === ultimaBusca.current) setAccounts(data || [])
    } catch {
      if (busca === ultimaBusca.current) toast.error("Não foi possível carregar as contas. Recarregue a página.")
    } finally {
      if (busca === ultimaBusca.current) setIsLoading(false)
    }
  }, [statusDaBusca])

  useEffect(() => {
    fetchAccounts()
  }, [fetchAccounts])

  useEffect(() => {
    const aoCriar = () => {
      void fetchAccounts()
    }
    window.addEventListener("azimute:transacao-criada", aoCriar)
    return () => window.removeEventListener("azimute:transacao-criada", aoCriar)
  }, [fetchAccounts])

  const filteredAccounts = accounts.filter(acc => {
      const matchesType = filterTypes.length === 0 || filterTypes.includes(acc.type as AccountType)
      const matchesStatus = statusFilter === "ALL" || (statusFilter === "ACTIVE" ? acc.is_active : !acc.is_active)
      const matchesBank = selectedBanks.length === 0 || (acc.institution && selectedBanks.includes(acc.institution))

      // CONTRATO-16: o saldo chega como texto; a comparação é feita em centavos
      const balance = paraCentavos(acc.balance)
      const minimo = lerValorDigitado(minBalance, { negativo: true })
      const maximo = lerValorDigitado(maxBalance, { negativo: true })
      const matchesMin = minimo === null || balance >= paraCentavos(minimo)
      const matchesMax = maximo === null || balance <= paraCentavos(maximo)

      return matchesType && matchesStatus && matchesBank && matchesMin && matchesMax
  })

  const resetFilters = () => {
      setFilterTypes([])
      setStatusFilter("ACTIVE")
      setSelectedBanks([])
      setMinBalance("")
      setMaxBalance("")
      toast.info("Filtros de volta ao padrão.")
  }

  const toggleFilterType = (type: AccountType) => {
      setFilterTypes(prev =>
          prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]
      )
  }

  const toggleBank = (bank: string) => {
      setSelectedBanks(prev =>
          prev.includes(bank) ? prev.filter(b => b !== bank) : [...prev, bank]
      )
  }

  const handleEdit = (account: Account) => {
    setSelectedAccount(account)
    setIsFormOpen(true)
  }

  const handleAdjustment = (account: Account) => {
    setSelectedAccount(account)
    setIsAdjustmentOpen(true)
  }

  const handleDeleteClick = (account: Account) => {
    setAccountToDelete(account)
  }

  const confirmDelete = async () => {
    if (!accountToDelete) return
    try {
      await api.delete(`/accounts/${accountToDelete.id}/`)
    } catch (error) {
      // SALDO-32 e SALDO-33: o backend diz o que resolver antes de excluir;
      // a confirmação continua aberta
      toast.error(mensagemDeErro(error, "Não foi possível excluir a conta. Tente de novo."))
      throw error
    }
    toast.success("Conta excluída.")
    // PERM-20: o item excluído sai do uso dos limites do /auth/me
    void atualizarUso()
    fetchAccounts() // Refresh list
  }

  // SALDO-51 e SALDO-52: reativar volta a conta às listas e pode esbarrar no
  // limite de contas do plano
  const handleReactivate = async (account: Account) => {
    try {
      await accountsService.reactivateAccount(account.id)
      toast.success("Conta reativada.")
      void atualizarUso()
      fetchAccounts()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível reativar a conta. Tente de novo." })
    }
  }

  const handleFormSuccess = () => {
    fetchAccounts()
    setIsFormOpen(false)
    setSelectedAccount(undefined)
  }

  const handleCreateClick = () => {
      setSelectedAccount(undefined)
      setIsFormOpen(true)
  }

  const activeFiltersCount = (filterTypes.length > 0 && (filterTypes.length !== 2 || !filterTypes.includes(AccountType.CHECKING) || !filterTypes.includes(AccountType.WALLET)) ? 1 : 0) +
                             (statusFilter !== "ACTIVE" ? 1 : 0) +
                             (selectedBanks.length) +
                             (minBalance !== "" ? 1 : 0) +
                             (maxBalance !== "" ? 1 : 0)

  const resumo = useMemo(() => {
    const ativas = accounts.filter((a) => a.is_active)
    let total = 0
    let disponivel = 0
    let reservas = 0
    let investimentos = 0
    const negativas: Account[] = []

    for (const conta of ativas) {
      const centavos = paraCentavos(conta.balance)
      total += centavos
      if (centavos < 0) negativas.push(conta)

      if (
        conta.type === AccountType.CHECKING ||
        conta.type === AccountType.WALLET ||
        conta.type === AccountType.VOUCHER
      ) {
        disponivel += centavos
      } else if (conta.type === AccountType.SAVINGS || conta.type === AccountType.PIGGY_BANK) {
        reservas += centavos
      } else if (conta.type === AccountType.INVESTMENT) {
        investimentos += centavos
      }
    }

    return { ativas, total, disponivel, reservas, investimentos, negativas }
  }, [accounts])

  const leituraZimi = useMemo((): {
    estado: ZimiEstado
    titulo: string
    fala: string
    acaoConferir: boolean
  } => {
    if (resumo.ativas.length === 0) {
      return {
        estado: "boas-vindas",
        titulo: "Suas contas num só lugar",
        fala: "Cadastre sua conta principal ou carteira para acompanhar os saldos.",
        acaoConferir: false,
      }
    }
    if (resumo.negativas.length > 0) {
      const nomes = resumo.negativas.slice(0, 2).map((c) => c.name).join(", ")
      const extra = resumo.negativas.length > 2 ? ` e mais ${resumo.negativas.length - 2}` : ""
      return {
        estado: "desvio",
        titulo:
          resumo.negativas.length === 1
            ? "1 conta no vermelho"
            : `${resumo.negativas.length} contas no vermelho`,
        fala: `Atenção em ${nomes}${extra}. Vale conferir o extrato ou ajustar o saldo atual.`,
        acaoConferir: true,
      }
    }
    if (resumo.reservas <= 0 && resumo.investimentos <= 0) {
      return {
        estado: "analisando",
        titulo: "Tudo no dia a dia",
        fala: "Suas contas estão positivas. Separar uma poupança ou cofrinho ajuda a proteger o mês.",
        acaoConferir: false,
      }
    }
    return {
      estado: "no-rumo",
      titulo: "Saldos equilibrados",
      fala: "Você já separa o dinheiro do dia a dia das suas reservas e aplicações.",
      acaoConferir: false,
    }
  }, [resumo])

  const totalPositivoGeral = useMemo(
    () =>
      filteredAccounts
        .filter((a) => a.is_active && paraCentavos(a.balance) > 0)
        .reduce((acc, a) => acc + paraCentavos(a.balance), 0),
    [filteredAccounts]
  )

  const gruposFiltrados = useMemo(() => {
    const mapeados = GRUPOS_CONTAS.map((grupo) => {
      const itens = filteredAccounts.filter((a) => grupo.tipos.includes(a.type as AccountType))
      const subtotalCentavos = itens
        .filter((a) => a.is_active)
        .reduce((acc, a) => acc + paraCentavos(a.balance), 0)
      const totalPositivoGrupo = itens
        .filter((a) => a.is_active && paraCentavos(a.balance) > 0)
        .reduce((acc, a) => acc + paraCentavos(a.balance), 0)
      return { ...grupo, itens, subtotalCentavos, totalPositivoGrupo }
    }).filter((g) => g.itens.length > 0)

    return mapeados
  }, [filteredAccounts])

  const alternarGrupoResumo = (tipos: AccountType[]) => {
    setFilterTypes((prev) => (mesmoConjuntoTipos(prev, tipos) ? [] : tipos))
  }

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8 md:px-6">
      <CabecalhoDePagina
        titulo="Contas"
        apoio="Saldos das contas e carteiras"
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={abrirConferirSaldos}
              disabled={isLoading || accounts.filter((a) => a.is_active).length === 0}
            >
              <Scale aria-hidden="true" /> Conferir saldos
            </Button>
            <Button onClick={handleCreateClick} disabled={isLoading || hasReachedLimit}>
              <Plus aria-hidden="true" /> Nova conta
            </Button>
          </div>
        }
      />

      {/* PERM-20: uso e limite de contas do plano */}
      <div className="mb-6">
        <AvisoDeLimite chave="limite_contas" rotulo="contas" />
      </div>

      {/* Faixa de Resumo Consolidado + Zimi contextual */}
      {!isLoading && resumo.ativas.length > 0 && (
        <section aria-label="Posição das contas" className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="rounded-2xl lg:col-span-8">
            <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="label text-muted-foreground">Saldo consolidado</p>
                  <Valor
                    valor={deCentavos(resumo.total)}
                    direcao={resumo.total < 0 ? "saida" : "neutro"}
                    tamanho="l"
                    className="mt-1 block text-2xl sm:text-3xl"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="font-mono text-xs">
                    {resumo.ativas.length} {resumo.ativas.length === 1 ? "conta ativa" : "contas ativas"}
                  </Badge>
                  {resumo.negativas.length > 0 && (
                    <Badge variant="destructive" className="gap-1 text-xs">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      {resumo.negativas.length} {resumo.negativas.length === 1 ? "negativa" : "negativas"}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => alternarGrupoResumo([AccountType.CHECKING, AccountType.WALLET, AccountType.VOUCHER])}
                  aria-pressed={mesmoConjuntoTipos(filterTypes, [AccountType.CHECKING, AccountType.WALLET, AccountType.VOUCHER])}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast",
                    mesmoConjuntoTipos(filterTypes, [AccountType.CHECKING, AccountType.WALLET, AccountType.VOUCHER])
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Disponível</p>
                  <Valor
                    valor={deCentavos(resumo.disponivel)}
                    direcao={resumo.disponivel < 0 ? "saida" : "neutro"}
                    className="mt-1 block text-base font-semibold"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => alternarGrupoResumo([AccountType.SAVINGS, AccountType.PIGGY_BANK])}
                  aria-pressed={mesmoConjuntoTipos(filterTypes, [AccountType.SAVINGS, AccountType.PIGGY_BANK])}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast",
                    mesmoConjuntoTipos(filterTypes, [AccountType.SAVINGS, AccountType.PIGGY_BANK])
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Reservas</p>
                  <Valor
                    valor={deCentavos(resumo.reservas)}
                    direcao="neutro"
                    className="mt-1 block text-base font-semibold"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => alternarGrupoResumo([AccountType.INVESTMENT])}
                  aria-pressed={mesmoConjuntoTipos(filterTypes, [AccountType.INVESTMENT])}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast",
                    mesmoConjuntoTipos(filterTypes, [AccountType.INVESTMENT])
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Investimentos</p>
                  <Valor
                    valor={deCentavos(resumo.investimentos)}
                    direcao="neutro"
                    className="mt-1 block text-base font-semibold"
                  />
                </button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border-subtle bg-surface lg:col-span-4">
            <CardContent className="flex h-full items-center gap-3.5 p-5">
              <div className="shrink-0">
                <Zimi estado={leituraZimi.estado} tamanho={60} interativo ignorarPreferencia />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-semibold text-foreground">{leituraZimi.titulo}</p>
                <p className="text-xs leading-relaxed text-fg-secondary">{leituraZimi.fala}</p>
                {leituraZimi.acaoConferir && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={abrirConferirSaldos}
                    className="mt-1 h-7 px-2.5 text-xs"
                  >
                    <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                    Conferir saldos agora
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Filter System */}
      <div className="mb-6 flex flex-col items-stretch gap-3 md:flex-row md:items-center md:justify-between">
          <div className="hidden max-w-full flex-wrap items-center gap-2 md:flex" role="group" aria-label="Tipos de conta">
              <Button
                variant="outline"
                size="sm"
                aria-pressed={filterTypes.length === 0}
                onClick={() => setFilterTypes([])}
                className={cn("rounded-full", classeDoFiltro(filterTypes.length === 0))}
              >
                  {filterTypes.length === 0 && <Check aria-hidden="true" />}
                  Todas
              </Button>
              {quickFilterOptions.filter(o => o.value !== "ALL").map((opt) => {
                  const isActive = filterTypes.includes(opt.value as AccountType)
                  return (
                    <Button
                        key={opt.value}
                        variant="outline"
                        size="sm"
                        aria-pressed={isActive}
                        onClick={() => toggleFilterType(opt.value as AccountType)}
                        className={cn("rounded-full", classeDoFiltro(isActive))}
                    >
                        {isActive && <Check aria-hidden="true" />}
                        {opt.label}
                    </Button>
                  )
              })}
          </div>

          <div className="flex items-center gap-2 md:ml-auto">
          <div
            role="group"
            aria-label="Modo de visualização"
            className="inline-flex rounded-lg border border-border bg-surface p-0.5"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={modoVisao === "agrupado"}
              onClick={() => setModoVisao("agrupado")}
              className={cn(
                "h-8 gap-1.5 rounded-md px-2.5 text-xs",
                modoVisao === "agrupado" ? "bg-elevated text-foreground shadow-xs" : "text-fg-secondary"
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Agrupado
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={modoVisao === "grade"}
              onClick={() => setModoVisao("grade")}
              className={cn(
                "h-8 gap-1.5 rounded-md px-2.5 text-xs",
                modoVisao === "grade" ? "bg-elevated text-foreground shadow-xs" : "text-fg-secondary"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              Grade
            </Button>
          </div>

          <Sheet open={isFilterSheetOpen} onOpenChange={setIsFilterSheetOpen}>
              <SheetTrigger asChild>
                  <Button variant="outline" className="flex-1 md:w-auto md:flex-none">
                      <SlidersHorizontal aria-hidden="true" />
                      Filtros avançados
                      {activeFiltersCount > 0 && (
                          <Badge className="ml-1" aria-label={`${activeFiltersCount} ${activeFiltersCount === 1 ? "filtro ativo" : "filtros ativos"}`}>{activeFiltersCount}</Badge>
                      )}
                  </Button>
              </SheetTrigger>
              <SheetContent side="right" className="flex w-full flex-col overflow-hidden p-0 sm:max-w-md">
                  <div className="flex-1 overflow-y-auto p-6">
                      <SheetHeader className="mb-6 sm:text-left">
                          <SheetTitle>Filtros avançados</SheetTitle>
                          <SheetDescription>Filtre as contas por tipo, instituição, saldo e status.</SheetDescription>
                      </SheetHeader>

                      <div className="space-y-6">
                          {/* Account Type Filter (Mobile mostly, but useful for all) */}
                          <fieldset className="space-y-2">
                              <legend className="label mb-2 text-muted-foreground">Tipos de conta</legend>
                              <div className="grid grid-cols-2 gap-2">
                                  {quickFilterOptions.filter(o => o.value !== "ALL").map((opt) => {
                                      const isActive = filterTypes.includes(opt.value as AccountType)
                                      return (
                                          <Button
                                            key={opt.value}
                                            variant="outline"
                                            size="sm"
                                            aria-pressed={isActive}
                                            onClick={() => toggleFilterType(opt.value as AccountType)}
                                            className={cn("h-10 justify-start", classeDoFiltro(isActive))}
                                          >
                                              <span
                                                aria-hidden="true"
                                                className={cn(
                                                  "flex h-4 w-4 items-center justify-center rounded-sm border",
                                                  isActive ? "border-gold-line text-gold-line" : "border-border-strong"
                                                )}
                                              >
                                                  {isActive && <Check className="!size-3" />}
                                              </span>
                                              {opt.label}
                                          </Button>
                                      )
                                  })}
                              </div>
                          </fieldset>

                          {/* Institution Filter (Multi-select Buttons) */}
                          <fieldset className="space-y-2">
                              <div className="mb-2 flex items-end justify-between">
                                  <legend className="label text-muted-foreground">Bancos e instituições</legend>
                                  {selectedBanks.length > 0 && (
                                      <Button variant="link" size="sm" className="h-auto px-0" onClick={() => setSelectedBanks([])}>
                                          Limpar seleção
                                      </Button>
                                  )}
                              </div>

                              {availableBanks.length > 0 ? (
                                  <div className="flex flex-wrap gap-2">
                                      {availableBanks.map((bank) => {
                                          const isActive = selectedBanks.includes(bank)
                                          const inst = resolverInstituicao(bank)
                                          return (
                                              <Button
                                                key={bank}
                                                variant="outline"
                                                size="sm"
                                                aria-pressed={isActive}
                                                onClick={() => toggleBank(bank)}
                                                className={cn("gap-2 rounded-full", classeDoFiltro(isActive))}
                                              >
                                                  {isActive && <Check aria-hidden="true" />}
                                                  <LogoInstituicao instituicao={inst} tamanho="xs" />
                                                  <span>{inst?.nome ?? bank}</span>
                                              </Button>
                                          )
                                      })}
                                  </div>
                              ) : (
                                  <p className="rounded-md border border-dashed border-border-strong p-4 text-center text-sm text-muted-foreground">
                                      Nenhuma instituição nas suas contas.
                                  </p>
                              )}
                          </fieldset>

                          {/* Balance Range Filter */}
                          <fieldset className="space-y-2">
                              <legend className="label mb-2 text-muted-foreground">Faixa de saldo (R$)</legend>
                              <div className="grid grid-cols-2 gap-3">
                                  <div className="space-y-1">
                                      <Label htmlFor="saldo-minimo" className="text-xs text-muted-foreground">Mínimo</Label>
                                      <Input
                                        id="saldo-minimo"
                                        type="number"
                                        inputMode="decimal"
                                        placeholder="0,00"
                                        className="font-mono"
                                        value={minBalance}
                                        onChange={(e) => setMinBalance(e.target.value)}
                                      />
                                  </div>
                                  <div className="space-y-1">
                                      <Label htmlFor="saldo-maximo" className="text-xs text-muted-foreground">Máximo</Label>
                                      <Input
                                        id="saldo-maximo"
                                        type="number"
                                        inputMode="decimal"
                                        placeholder="0,00"
                                        className="font-mono"
                                        value={maxBalance}
                                        onChange={(e) => setMaxBalance(e.target.value)}
                                      />
                                  </div>
                              </div>
                          </fieldset>

                          {/* Status Filter */}
                          <fieldset className="space-y-2">
                              <legend className="label mb-2 text-muted-foreground">Status da conta</legend>
                              <div className="grid grid-cols-3 gap-2">
                                  {(["ACTIVE", "INACTIVE", "ALL"] as const).map((s) => (
                                      <Button
                                        key={s}
                                        variant="outline"
                                        size="sm"
                                        aria-pressed={statusFilter === s}
                                        onClick={() => setStatusFilter(s)}
                                        className={cn("h-10", classeDoFiltro(statusFilter === s))}
                                      >
                                          {s === "ACTIVE" ? "Ativas" : s === "INACTIVE" ? "Inativas" : "Todas"}
                                      </Button>
                                  ))}
                              </div>
                          </fieldset>
                      </div>
                  </div>

                  <SheetFooter className="border-t border-border p-6">
                      <div className="flex w-full gap-2">
                          <Button variant="ghost" onClick={resetFilters} className="flex-1">
                              Voltar ao padrão
                          </Button>
                          <Button onClick={() => setIsFilterSheetOpen(false)} className="flex-1">
                              Aplicar filtros
                          </Button>
                      </div>
                  </SheetFooter>
              </SheetContent>
          </Sheet>
          </div>
      </div>

      {isLoading ? (
        // AZ-34: o esqueleto tem a forma do card da conta (nome, saldo e rodapé)
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Carregando contas">
            {[1, 2, 3].map((i) => (
                <div key={i} className="flex h-44 flex-col gap-4 rounded-lg border border-border p-5">
                    <div className="flex items-center gap-3">
                        <Skeleton className="h-10 w-10 rounded-md" />
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-3 w-20" />
                        </div>
                    </div>
                    <Skeleton className="h-6 w-36" />
                    <Skeleton className="mt-auto h-3 w-24" />
                </div>
            ))}
        </div>
      ) : accounts.length === 0 && statusFilter === "ACTIVE" ? (
          // AZ-34: sem conta nenhuma, o estado vazio traz o Zimi e leva ao cadastro
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-14 text-center">
              <div className="mb-3">
                  <Zimi estado="boas-vindas" tamanho={72} interativo ignorarPreferencia />
              </div>
              <h2 className="display-s">Nenhuma conta cadastrada</h2>
              <p className="mx-auto mb-6 mt-2 max-w-sm text-sm text-muted-foreground">
                  Cadastre uma conta ou carteira para registrar lançamentos e acompanhar o saldo.
              </p>
              <Button onClick={handleCreateClick} disabled={hasReachedLimit}>
                  <Plus aria-hidden="true" /> Cadastrar conta
              </Button>
          </div>
      ) : filteredAccounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-strong px-6 py-16 text-center">
              <Search className="mb-4 h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <h2 className="display-s">Nenhum resultado</h2>
              <p className="mx-auto mb-6 mt-2 max-w-sm text-sm text-muted-foreground">
                  Nenhuma conta com estes filtros. Ajuste a busca ou volte ao padrão.
              </p>
              <Button variant="outline" onClick={resetFilters}>
                 Limpar filtros
              </Button>
          </div>
      ) : (
        <section aria-labelledby="lista-de-contas" className="pb-10">
        {/* AZ-36: o título da lista mantém a hierarquia (h1 > h2 > h3 do card) */}
        <h2 id="lista-de-contas" className="sr-only">Suas contas</h2>
        {modoVisao === "agrupado" ? (
          <div className="space-y-8">
            {gruposFiltrados.map((grupo) => (
              <div key={grupo.id} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle pb-2">
                  <div className="flex items-baseline gap-2.5">
                    <h3 className="display-s text-foreground">{grupo.titulo}</h3>
                    <span className="text-xs text-muted-foreground">
                      {grupo.itens.length} {grupo.itens.length === 1 ? "conta" : "contas"}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="label text-muted-foreground">Subtotal</span>
                    <Valor
                      valor={deCentavos(grupo.subtotalCentavos)}
                      direcao={grupo.subtotalCentavos < 0 ? "saida" : "neutro"}
                      className="text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {grupo.itens.map((acc) => {
                    const positivo = paraCentavos(acc.balance)
                    const participacao =
                      acc.is_active && positivo > 0 && grupo.totalPositivoGrupo > 0
                        ? (positivo / grupo.totalPositivoGrupo) * 100
                        : 0
                    return (
                      <AccountCard
                        key={acc.id}
                        account={acc}
                        participacaoPercentual={participacao}
                        onEdit={handleEdit}
                        onDelete={handleDeleteClick}
                        onAdjustment={handleAdjustment}
                        onReactivate={handleReactivate}
                        onQuickRegister={(conta) =>
                          abrirRegistro({ aba: "EXPENSE", valoresIniciais: { accountId: conta.id } })
                        }
                      />
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredAccounts.map((acc) => {
              const positivo = paraCentavos(acc.balance)
              const participacao =
                acc.is_active && positivo > 0 && totalPositivoGeral > 0
                  ? (positivo / totalPositivoGeral) * 100
                  : 0
              return (
                <AccountCard
                  key={acc.id}
                  account={acc}
                  participacaoPercentual={participacao}
                  onEdit={handleEdit}
                  onDelete={handleDeleteClick}
                  onAdjustment={handleAdjustment}
                  onReactivate={handleReactivate}
                  onQuickRegister={(conta) =>
                    abrirRegistro({ aba: "EXPENSE", valoresIniciais: { accountId: conta.id } })
                  }
                />
              )
            })}
          </div>
        )}
        </section>
      )}

      {/* Account Form Dialog */}
      <AccountFormDialog
        open={isFormOpen}
        onOpenChange={(val) => {
            setIsFormOpen(val)
            if (!val) setSelectedAccount(undefined)
        }}
        account={selectedAccount}
        onSuccess={handleFormSuccess}
        onUpdated={fetchAccounts}
      />

      {/* Balance Adjustment Dialog */}
      <BalanceAdjustmentDialog
        open={isAdjustmentOpen}
        onOpenChange={(val) => {
            setIsAdjustmentOpen(val)
            if (!val) setSelectedAccount(undefined)
        }}
        account={selectedAccount}
        onSuccess={fetchAccounts}
      />

      {/* AZ-25: confirmação destrutiva com o impacto da exclusão */}
      <ConfirmacaoDestrutiva
        aberta={!!accountToDelete}
        onAbertaChange={(aberta) => !aberta && setAccountToDelete(null)}
        titulo={`Excluir a conta ${accountToDelete?.name ?? ""}?`}
        descricao={
          <>
            A conta sai das listas e dos totais, e os lançamentos ligados a ela podem ficar sem conta de origem.
            Só é possível excluir com o saldo zerado e sem lançamentos pendentes. Isso não pode ser desfeito;
            para só tirar a conta das listas, inative-a na edição.
          </>
        }
        rotuloConfirmar="Excluir conta"
        onConfirmar={confirmDelete}
      />
    </div>
  )
}
