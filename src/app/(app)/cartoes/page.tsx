"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  Check,
  Filter,
  Plus,
  RotateCcw,
} from "lucide-react"
import { toast } from "sonner"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { ComprometidoProximosMeses } from "@/components/cards/comprometido-proximos-meses"
import { CreditCardFormDialog } from "@/components/cards/credit-card-form-dialog"
import {
  BarraDoLimite,
  CreditCardItem,
  USO_EM_ALERTA_CARTAO,
} from "@/components/cards/credit-card-item"
import { InvoiceList } from "@/components/cards/invoice-list"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { AvisoDeLimite } from "@/components/planos/aviso-de-limite"
import { AvisoDoPlano } from "@/components/planos/recurso-bloqueado"
import { InvoicePaymentDialog } from "@/components/transactions/invoice-payment-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmacaoDestrutiva } from "@/components/ui/confirmacao-destrutiva"
import { Label } from "@/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { usePlan } from "@/hooks/use-plan"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { api, mensagemDeErro } from "@/services/apiClient"
import { CreditCard as ICreditCard, Invoice } from "@/types/cards"

const TITULO = "Cartões"
const APOIO = "Cartões e faturas"

type FiltroSituacao = "TODOS" | "ALERTA" | "FATURA_ABERTA"

const classeDoFiltro = (ativo: boolean) =>
  cn(
    "transition-colors duration-fast",
    ativo ? "border-gold-line bg-elevated text-foreground" : "text-fg-secondary"
  )

function normalizarListaCartoes(dados: unknown): ICreditCard[] {
  if (Array.isArray(dados)) return dados as ICreditCard[]
  const paginado = dados as { results?: ICreditCard[] } | null | undefined
  return paginado?.results ?? []
}

function percentualUsoCartao(card: ICreditCard): number {
  const limite = paraCentavos(card.limit) || 0
  if (limite <= 0) return 0
  const disponivel = paraCentavos(card.available_limit)
  const utilizado = limite - disponivel
  return (utilizado / limite) * 100
}

// PERM-19 e PERM-22: com `cartoes` fechado, a tela mostra o aviso do plano no
// lugar dos cartões (sem "Novo cartão") e, abaixo, as faturas dos cartões que
// já existem, que continuam podendo ser pagas e estornadas
export default function CardsPage() {
  const { podeUsar } = usePlan()
  const cartoes = podeUsar("cartoes")
  if (cartoes === null) return null
  return cartoes ? <TelaDeCartoes /> : <FaturasComCartoesTravados />
}

// SPEC_DEVIATION: a spec lista /credit-cards/ entre as rotas da trava `cartoes`.
// Reason: PERM-22 exige pagar e estornar as faturas existentes; por isso a
// leitura dos cartões e das faturas segue liberada (decisão do design.md).
function FaturasComCartoesTravados() {
  const [cards, setCards] = useState<ICreditCard[]>([])
  const [faturaParaPagar, setFaturaParaPagar] = useState<Invoice | null>(null)
  // Recria as listas de faturas depois de pagar ou estornar
  const [versao, setVersao] = useState(0)

  const carregarCartoes = useCallback(async () => {
    try {
      const response = await api.get<ICreditCard[] | { results?: ICreditCard[] }>("/credit-cards/")
      setCards(normalizarListaCartoes(response.data))
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar os cartões.",
        tentarDeNovo: carregarCartoes,
      })
    }
  }, [])

  useEffect(() => {
    void carregarCartoes()
  }, [carregarCartoes])

  const estornar = async (invoice: Invoice) => {
    try {
      await api.post(`/invoices/${invoice.id}/unpay/`)
      toast.success("Pagamento desfeito.")
      setVersao((v) => v + 1)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível desfazer o pagamento. Tente de novo.",
      })
    }
  }

  return (
    <div className="container mx-auto max-w-7xl space-y-8 px-4 py-8 md:px-6">
      <CabecalhoDePagina titulo={TITULO} apoio={APOIO} className="pb-0" />

      <AvisoDoPlano />

      {cards.length > 0 && (
        <div className="space-y-6">
          <div className="space-y-1">
            <h2 className="display-m">Faturas dos seus cartões</h2>
            <p className="text-sm text-muted-foreground">
              Você continua podendo pagar e estornar as faturas dos cartões que já tem.
            </p>
          </div>
          {cards.map((card) => (
            <section
              key={`${card.id}-${versao}`}
              aria-label={`Faturas do ${card.name}`}
              className="space-y-3"
            >
              <h3 className="display-s">{card.name}</h3>
              <InvoiceList
                cardId={card.id}
                onPayInvoice={setFaturaParaPagar}
                onUnpayInvoice={estornar}
              />
            </section>
          ))}
        </div>
      )}

      <InvoicePaymentDialog
        open={!!faturaParaPagar}
        onOpenChange={(aberto) => {
          if (!aberto) setFaturaParaPagar(null)
        }}
        invoiceId={faturaParaPagar?.id}
        initialAmount={faturaParaPagar?.total_amount}
        onSuccess={() => {
          setFaturaParaPagar(null)
          setVersao((v) => v + 1)
        }}
      />
    </div>
  )
}

function TelaDeCartoes() {
  const [cards, setCards] = useState<ICreditCard[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedCard, setSelectedCard] = useState<ICreditCard | undefined>(undefined)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [cardToDelete, setCardToDelete] = useState<ICreditCard | null>(null)

  // Filter States
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false)
  const [selectedInstitutions, setSelectedInstitutions] = useState<string[]>([])
  const [statusFilter, setStatusFilter] = useState<FiltroSituacao>("TODOS")
  const [versaoCompras, setVersaoCompras] = useState(0)

  const ultimaBusca = useRef(0)

  const { limiteAtingido, atualizarUso } = usePlan()
  const { abrirRegistro } = useRegistroGlobal()

  // Extract unique institutions from registered cards
  const availableInstitutions = useMemo(
    () => Array.from(new Set(cards.map((c) => c.institution).filter(Boolean))) as string[],
    [cards]
  )

  // PERM-18 e PERM-20: o limite e o uso vêm do acesso do /auth/me
  const hasReachedLimit = limiteAtingido("limite_cartoes")

  const fetchCards = useCallback(async () => {
    const busca = ++ultimaBusca.current
    try {
      setIsLoading(true)
      const response = await api.get<ICreditCard[] | { results?: ICreditCard[] }>("/credit-cards/")
      const lista = normalizarListaCartoes(response.data)
      if (busca === ultimaBusca.current) setCards(lista)
    } catch (error) {
      if (busca === ultimaBusca.current) {
        tratarErro(error, {
          mensagemPadrao: "Não foi possível carregar os cartões.",
          tentarDeNovo: fetchCards,
        })
      }
    } finally {
      if (busca === ultimaBusca.current) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchCards()
  }, [fetchCards])

  useEffect(() => {
    const aoAtualizar = () => {
      void fetchCards()
      setVersaoCompras((v) => v + 1)
    }
    window.addEventListener("azimute:transacao-criada", aoAtualizar)
    return () => window.removeEventListener("azimute:transacao-criada", aoAtualizar)
  }, [fetchCards])

  const resumo = useMemo(() => {
    let faturaAtualTotal = 0
    let limiteTotal = 0
    let limiteDisponivel = 0
    const emAlerta: ICreditCard[] = []
    const comFaturaAberta: ICreditCard[] = []

    for (const card of cards) {
      const fatura = paraCentavos(card.current_invoice_total)
      const limite = paraCentavos(card.limit) || 0
      const disponivel = paraCentavos(card.available_limit)
      const percentual = percentualUsoCartao(card)

      faturaAtualTotal += fatura
      limiteTotal += limite
      limiteDisponivel += disponivel

      if (percentual >= USO_EM_ALERTA_CARTAO) {
        emAlerta.push(card)
      }
      if (fatura > 0) {
        comFaturaAberta.push(card)
      }
    }

    const utilizadoTotal = limiteTotal - limiteDisponivel
    const percentualUsoGeral = limiteTotal > 0 ? (utilizadoTotal / limiteTotal) * 100 : 0

    return {
      faturaAtualTotal,
      limiteTotal,
      limiteDisponivel,
      utilizadoTotal,
      percentualUsoGeral,
      emAlerta,
      comFaturaAberta,
    }
  }, [cards])

  const leituraZimi = useMemo((): {
    estado: ZimiEstado
    titulo: string
    fala: string
    acaoAlerta: boolean
  } => {
    if (resumo.emAlerta.length > 0) {
      const nomes = resumo.emAlerta
        .slice(0, 2)
        .map((c) => c.name)
        .join(", ")
      const extra = resumo.emAlerta.length > 2 ? ` e mais ${resumo.emAlerta.length - 2}` : ""
      return {
        estado: "desvio",
        titulo:
          resumo.emAlerta.length === 1
            ? "1 cartão perto do limite"
            : `${resumo.emAlerta.length} cartões perto do limite`,
        fala: `Atenção em ${nomes}${extra}. O uso já chegou a ${USO_EM_ALERTA_CARTAO}% ou mais do limite.`,
        acaoAlerta: true,
      }
    }
    if (resumo.percentualUsoGeral >= 70) {
      return {
        estado: "analisando",
        titulo: "Uso elevado do limite",
        fala: "Mais de 70% do limite consolidado está comprometido neste ciclo.",
        acaoAlerta: false,
      }
    }
    if (resumo.faturaAtualTotal === 0) {
      return {
        estado: "no-rumo",
        titulo: "Faturas zeradas",
        fala: "Nenhuma compra registrada na fatura atual dos seus cartões.",
        acaoAlerta: false,
      }
    }
    return {
      estado: "no-rumo",
      titulo: "Limites sob controle",
      fala: "Todos os cartões seguem abaixo da faixa de alerta neste ciclo.",
      acaoAlerta: false,
    }
  }, [resumo])

  const filteredCards = useMemo(() => {
    return cards.filter((card) => {
      const matchesInstitution =
        selectedInstitutions.length === 0 ||
        (card.institution && selectedInstitutions.includes(card.institution))
      if (!matchesInstitution) return false

      if (statusFilter === "ALERTA") {
        return percentualUsoCartao(card) >= USO_EM_ALERTA_CARTAO
      }
      if (statusFilter === "FATURA_ABERTA") {
        return paraCentavos(card.current_invoice_total) > 0
      }
      return true
    })
  }, [cards, selectedInstitutions, statusFilter])

  const resetFilters = () => {
    setSelectedInstitutions([])
    setStatusFilter("TODOS")
    toast.info("Filtros de volta ao padrão.")
  }

  const handleEdit = (card: ICreditCard) => {
    setSelectedCard(card)
    setIsFormOpen(true)
  }

  const handleDeleteClick = (card: ICreditCard) => {
    setCardToDelete(card)
  }

  const confirmDelete = async () => {
    if (!cardToDelete) return
    try {
      await api.delete(`/credit-cards/${cardToDelete.id}/`)
    } catch (error) {
      // A confirmação continua aberta
      toast.error(mensagemDeErro(error, "Não foi possível excluir o cartão. Tente de novo."))
      throw error
    }
    toast.success("Cartão excluído.")
    // PERM-20: o item excluído sai do uso dos limites do /auth/me
    void atualizarUso()
    setVersaoCompras((v) => v + 1)
    void fetchCards()
  }

  const handleFormSuccess = () => {
    void fetchCards()
    setVersaoCompras((v) => v + 1)
    setIsFormOpen(false)
    setSelectedCard(undefined)
  }

  const handleCreateClick = () => {
    setSelectedCard(undefined)
    setIsFormOpen(true)
  }

  const toggleInstitution = (inst: string) => {
    setSelectedInstitutions((prev) =>
      prev.includes(inst) ? prev.filter((i) => i !== inst) : [...prev, inst]
    )
  }

  const filtrosSituacao: {
    id: FiltroSituacao
    rotulo: string
    quantidade: number
  }[] = [
    { id: "TODOS", rotulo: "Todos", quantidade: cards.length },
    { id: "ALERTA", rotulo: "Em alerta", quantidade: resumo.emAlerta.length },
    {
      id: "FATURA_ABERTA",
      rotulo: "Com fatura aberta",
      quantidade: resumo.comFaturaAberta.length,
    },
  ]

  const temFiltroAtivo = selectedInstitutions.length > 0 || statusFilter !== "TODOS"

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8 md:px-6">
      <CabecalhoDePagina
        titulo={TITULO}
        apoio={APOIO}
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            {cards.length > 0 && (
              <Button
                variant="outline"
                onClick={() =>
                  abrirRegistro({
                    aba: "CARD",
                    valoresIniciais: { cardId: filteredCards[0]?.id ?? cards[0]?.id },
                  })
                }
              >
                <Plus aria-hidden="true" /> Nova compra
              </Button>
            )}

            <Button onClick={handleCreateClick} disabled={isLoading || hasReachedLimit}>
              <Plus aria-hidden="true" /> Novo cartão
            </Button>
          </div>
        }
      />

      {/* PERM-20: uso e limite de cartões do plano */}
      <div className="mb-6">
        <AvisoDeLimite chave="limite_cartoes" rotulo="cartões" />
      </div>

      {/* Resumo consolidado + Zimi contextual */}
      {!isLoading && cards.length > 0 && (
        <section
          aria-label="Resumo dos cartões"
          className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
            <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="label text-muted-foreground">Fatura atual total</p>
                  <Valor
                    valor={deCentavos(resumo.faturaAtualTotal)}
                    direcao="neutro"
                    tamanho="l"
                    className="mt-1 block text-2xl sm:text-3xl"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="font-mono text-xs">
                    {cards.length} {cards.length === 1 ? "cartão" : "cartões"}
                  </Badge>
                  {resumo.emAlerta.length > 0 && (
                    <Badge variant="warning" className="gap-1 text-xs">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      {resumo.emAlerta.length} em alerta
                    </Badge>
                  )}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-border-subtle bg-surface/60 p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <p className="label text-muted-foreground">Limite disponível</p>
                    <Valor
                      valor={deCentavos(resumo.limiteDisponivel)}
                      direcao={resumo.limiteDisponivel < 0 ? "saida" : "neutro"}
                      className="mt-0.5 block text-base font-semibold"
                    />
                  </div>
                  <div className="sm:text-right">
                    <p className="label text-muted-foreground">Limite total</p>
                    <Valor
                      valor={deCentavos(resumo.limiteTotal)}
                      direcao="neutro"
                      className="mt-0.5 block text-base font-semibold"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>Uso geral do limite</span>
                    <span className="font-mono">
                      Utilizado: {formatarMoeda(deCentavos(resumo.utilizadoTotal))}
                    </span>
                  </div>
                  <BarraDoLimite
                    utilizado={resumo.utilizadoTotal}
                    limite={resumo.limiteTotal}
                  />
                </div>
              </div>

              <div
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
                role="group"
                aria-label="Filtrar cartões por situação"
              >
                {filtrosSituacao.map((item) => {
                  const ativo = statusFilter === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStatusFilter(item.id)}
                      aria-pressed={ativo}
                      className={cn(
                        "flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 text-left transition-colors duration-fast",
                        ativo
                          ? "border-gold-line bg-elevated text-foreground"
                          : "border-border-subtle bg-surface text-fg-secondary hover:border-border-strong hover:bg-elevated/60 hover:text-foreground"
                      )}
                    >
                      <span className="flex items-center gap-2 text-sm font-medium">
                        {ativo && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-gold-line" aria-hidden="true" />
                        )}
                        <span>{item.rotulo}</span>
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {item.quantidade}
                      </span>
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-4">
            <CardContent className="flex h-full items-center gap-3.5 p-5">
              <div className="shrink-0">
                <Zimi
                  estado={leituraZimi.estado}
                  tamanho={60}
                  interativo
                  ignorarPreferencia
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-semibold text-foreground">
                  {leituraZimi.titulo}
                </p>
                <p className="text-xs leading-relaxed text-fg-secondary">
                  {leituraZimi.fala}
                </p>
                {leituraZimi.acaoAlerta && statusFilter !== "ALERTA" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setStatusFilter("ALERTA")}
                    className="mt-1 h-7 px-2.5 text-xs"
                  >
                    Ver cartões em alerta
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Barra de filtros por instituição */}
      {!isLoading && cards.length > 0 && (
        <div className="mb-6 flex flex-col items-stretch gap-3 md:flex-row md:items-center md:justify-between">
          {availableInstitutions.length > 0 && (
            <div
              className="flex max-w-full flex-wrap items-center gap-2"
              role="group"
              aria-label="Filtrar por instituição"
            >
              <Button
                variant="outline"
                size="sm"
                aria-pressed={selectedInstitutions.length === 0}
                onClick={() => setSelectedInstitutions([])}
                className={cn(
                  "rounded-full",
                  classeDoFiltro(selectedInstitutions.length === 0)
                )}
              >
                {selectedInstitutions.length === 0 && <Check aria-hidden="true" />}
                Todas as instituições
              </Button>
              {availableInstitutions.map((inst) => {
                const ativo = selectedInstitutions.includes(inst)
                const resolvida = resolverInstituicao(inst)
                return (
                  <Button
                    key={inst}
                    variant="outline"
                    size="sm"
                    aria-pressed={ativo}
                    onClick={() => toggleInstitution(inst)}
                    className={cn("gap-2 rounded-full", classeDoFiltro(ativo))}
                  >
                    {ativo && <Check aria-hidden="true" />}
                    <LogoInstituicao instituicao={resolvida} tamanho="xs" />
                    <span>{resolvida?.nome ?? inst}</span>
                  </Button>
                )
              })}
            </div>
          )}

          <div className="flex items-center gap-2 md:ml-auto">
            {temFiltroAtivo && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw aria-hidden="true" />
                Limpar filtros
              </Button>
            )}

            <Sheet open={isFilterSheetOpen} onOpenChange={setIsFilterSheetOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "flex-1 md:w-auto md:flex-none",
                    selectedInstitutions.length > 0 && "border-gold-line"
                  )}
                >
                  <Filter aria-hidden="true" />
                  Filtros
                  {selectedInstitutions.length > 0 && (
                    <Badge
                      className="ml-1"
                      aria-label={`${selectedInstitutions.length} ${
                        selectedInstitutions.length === 1 ? "filtro ativo" : "filtros ativos"
                      }`}
                    >
                      {selectedInstitutions.length}
                    </Badge>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent className="flex flex-col overflow-hidden p-0 sm:max-w-md">
                <div className="flex-1 overflow-y-auto p-6">
                  <SheetHeader className="mb-6 sm:text-left">
                    <SheetTitle>Filtros</SheetTitle>
                    <SheetDescription>
                      Mostre só os cartões das instituições escolhidas.
                    </SheetDescription>
                  </SheetHeader>

                  <fieldset className="space-y-3">
                    <div className="flex items-center justify-between">
                      <legend className="label text-muted-foreground">Instituições</legend>
                      {selectedInstitutions.length > 0 && (
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto px-0"
                          onClick={() => setSelectedInstitutions([])}
                        >
                          Limpar
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {availableInstitutions.length > 0 ? (
                        availableInstitutions.map((inst) => {
                          const marcada = selectedInstitutions.includes(inst)
                          const resolvida = resolverInstituicao(inst)
                          return (
                            <div
                              key={inst}
                              className={cn(
                                "flex items-center gap-3 rounded-md border p-3 transition-colors duration-fast",
                                marcada
                                  ? "border-gold-line bg-elevated"
                                  : "border-border hover:bg-elevated"
                              )}
                            >
                              <Checkbox
                                id={`inst-${inst}`}
                                checked={marcada}
                                onCheckedChange={() => toggleInstitution(inst)}
                              />
                              <LogoInstituicao instituicao={resolvida} tamanho="xs" />
                              <Label
                                htmlFor={`inst-${inst}`}
                                className="flex-1 cursor-pointer text-sm"
                              >
                                {resolvida?.nome ?? inst}
                              </Label>
                            </div>
                          )
                        })
                      ) : (
                        <p className="rounded-md border border-dashed border-border-strong p-4 text-center text-sm text-muted-foreground">
                          Nenhuma instituição nos seus cartões.
                        </p>
                      )}
                    </div>
                  </fieldset>
                </div>

                <SheetFooter className="border-t border-border p-6">
                  <div className="flex w-full gap-2">
                    <Button variant="ghost" className="flex-1" onClick={resetFilters}>
                      <RotateCcw aria-hidden="true" /> Limpar
                    </Button>
                    <Button
                      className="flex-1"
                      onClick={() => setIsFilterSheetOpen(false)}
                    >
                      Ver resultados
                    </Button>
                  </div>
                </SheetFooter>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      )}

      {isLoading ? (
        // AZ-34: o esqueleto tem a forma do card do cartão (nome, fatura, limite e ações)
        <div
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Carregando cartões"
        >
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex h-56 flex-col gap-5 rounded-2xl border border-border p-5"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-6 w-32" />
              </div>
              <Skeleton className="mt-auto h-1.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : cards.length === 0 ? (
        // AZ-34: sem cartão nenhum, o estado vazio traz o Zimi e leva ao cadastro
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-14 text-center">
          <div className="mb-3">
            <Zimi estado="boas-vindas" tamanho={72} interativo ignorarPreferencia />
          </div>
          <h2 className="display-s">Nenhum cartão cadastrado</h2>
          <p className="mx-auto mb-6 mt-2 max-w-md text-sm text-muted-foreground">
            Cadastre um cartão de crédito para acompanhar as faturas e o limite.
          </p>
          <Button onClick={handleCreateClick} disabled={hasReachedLimit}>
            <Plus aria-hidden="true" /> Cadastrar cartão
          </Button>
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-16 text-center">
          <Filter className="mb-4 h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <h2 className="display-s">Nenhum cartão com estes filtros</h2>
          <p className="mx-auto mb-6 mt-2 max-w-md text-sm text-muted-foreground">
            Limpe os filtros para ver todos os cartões.
          </p>
          <Button onClick={resetFilters} variant="outline">
            Limpar filtros
          </Button>
        </div>
      ) : (
        <section aria-labelledby="lista-de-cartoes">
          {/* AZ-36: o título da lista mantém a hierarquia (h1 > h2 > h3 do card) */}
          <h2 id="lista-de-cartoes" className="sr-only">
            Seus cartões
          </h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredCards.map((card) => (
              <CreditCardItem
                key={card.id}
                card={card}
                onEdit={handleEdit}
                onDelete={handleDeleteClick}
                onQuickPurchase={(cartao) =>
                  abrirRegistro({
                    aba: "CARD",
                    valoresIniciais: { cardId: cartao.id },
                  })
                }
              />
            ))}
          </div>
        </section>
      )}

      {!isLoading && cards.length > 0 && (
        <ComprometidoProximosMeses versao={versaoCompras} className="mb-0 mt-8" />
      )}

      {/* Card Form Dialog */}
      <CreditCardFormDialog
        open={isFormOpen}
        onOpenChange={(val) => {
          setIsFormOpen(val)
          if (!val) setSelectedCard(undefined)
        }}
        card={selectedCard}
        onSuccess={handleFormSuccess}
      />

      {/* AZ-25: confirmação destrutiva com o impacto da exclusão */}
      <ConfirmacaoDestrutiva
        aberta={!!cardToDelete}
        onAbertaChange={(aberta) => !aberta && setCardToDelete(null)}
        titulo={`Excluir o cartão ${cardToDelete?.name ?? ""}?`}
        descricao="O histórico de faturas deste cartão pode ser perdido e os lançamentos ligados a ele ficarão sem cartão. Isso não pode ser desfeito."
        rotuloConfirmar="Excluir cartão"
        onConfirmar={confirmDelete}
      />
    </div>
  )
}
