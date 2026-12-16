"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Layers, LayoutGrid, Pause, Plus, Repeat, Trash2, Zap } from "lucide-react"
import { toast } from "sonner"

import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { AvisoDoPlano } from "@/components/planos/recurso-bloqueado"
import { RecorrenteCard } from "@/components/recurring/recorrente-card"
import { RecorrenteFormDialog } from "@/components/recurring/recorrente-form-dialog"
import { RecorrenteResumo, type FiltroRecorrente } from "@/components/recurring/recorrente-resumo"
import {
  ConfirmarEfetivacaoDialog,
  type LancamentoParaEfetivar,
} from "@/components/transactions/confirmar-efetivacao-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Paginacao } from "@/components/ui/paginacao"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { usePlan } from "@/hooks/use-plan"
import { lerData } from "@/lib/datas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { accountsService } from "@/services/accounts"
import { api } from "@/services/apiClient"
import { recurringService } from "@/services/recurring"
import type { Account } from "@/types/accounts"
import type { RecurringFrequency, RecurringItem, RecurringSummary } from "@/types/recurring"

function pesoMensalCentavos(item: RecurringItem): number {
  const bruto = Math.abs(paraCentavos(item.amount))
  const freq: RecurringFrequency = item.frequency
  if (freq === "YEARLY") return Math.round(bruto / 12)
  if (freq === "WEEKLY") return Math.round((bruto * 52) / 12)
  if (freq === "DAILY") return Math.round(bruto * 30)
  return bruto
}

export default function RecurringTransactionsPage() {
  const { podeUsar } = usePlan()
  const bloqueado = podeUsar("transacoes_recorrentes") === false

  const [series, setSeries] = useState<RecurringItem[]>([])
  const [summary, setSummary] = useState<RecurringSummary | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [isFormOpen, setIsFormOpen] = useState(false)
  const [selectedSeries, setSelectedSeries] = useState<RecurringItem | null>(null)
  const [seriesToDelete, setSeriesToDelete] = useState<RecurringItem | null>(null)
  const [seriesToAnticipate, setSeriesToAnticipate] = useState<RecurringItem | null>(null)
  const [pendenteParaEfetivar, setPendenteParaEfetivar] = useState<LancamentoParaEfetivar | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [efetivandoId, setEfetivandoId] = useState<string | null>(null)
  const [alternandoId, setAlternandoId] = useState<string | null>(null)
  const [gerandoId, setGerandoId] = useState<string | null>(null)
  const [cancelandoPendenteId, setCancelandoPendenteId] = useState<string | null>(null)

  const [filtro, setFiltro] = useState<FiltroRecorrente>("ALL")
  const [modoVisao, setModoVisao] = useState<"agrupado" | "grade">("agrupado")

  // CONTRATO-05: a lista é paginada, com total e controles
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)

  const fetchSeries = useCallback(async () => {
    if (bloqueado) {
      setIsLoading(false)
      return
    }
    try {
      setIsLoading(true)
      const params = {
        page,
        type: filtro === "INCOME" || filtro === "EXPENSE" ? filtro : undefined,
        status: filtro === "ACTIVE" || filtro === "PAUSED" ? filtro : undefined,
      } as const
      const data = await recurringService.list(params)
      setSeries(data.results ?? [])
      setTotal(data.count ?? 0)
      setTotalPages(data.total_pages ?? 1)
      setSummary(data.summary ?? null)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar as recorrências.",
        tentarDeNovo: fetchSeries,
      })
    } finally {
      setIsLoading(false)
    }
  }, [bloqueado, page, filtro])

  useEffect(() => {
    void fetchSeries()
  }, [fetchSeries])

  useEffect(() => {
    if (bloqueado) return
    let ativo = true
    accountsService
      .getAccounts()
      .then((lista) => {
        if (ativo) setAccounts(lista ?? [])
      })
      .catch(() => {
        if (ativo) setAccounts([])
      })
    return () => {
      ativo = false
    }
  }, [bloqueado])

  const fetchSeriesRef = useRef(fetchSeries)
  fetchSeriesRef.current = fetchSeries
  useEffect(() => {
    const aoAtualizar = () => {
      void fetchSeriesRef.current()
    }
    window.addEventListener("azimute:transacao-criada", aoAtualizar)
    return () => window.removeEventListener("azimute:transacao-criada", aoAtualizar)
  }, [])

  const alterarFiltro = (novoFiltro: FiltroRecorrente) => {
    setFiltro(novoFiltro)
    setPage(1)
  }

  const abrirNovaRecorrencia = () => {
    setSelectedSeries(null)
    setIsFormOpen(true)
  }

  const handleEdit = (item: RecurringItem) => {
    setSelectedSeries(item)
    setIsFormOpen(true)
  }

  const handleToggle = async (item: RecurringItem) => {
    setAlternandoId(item.id)
    try {
      const atualizada = await recurringService.toggle(item.id)
      toast.success(atualizada.is_active ? "Recorrência retomada." : "Recorrência pausada.")
      void fetchSeries()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível atualizar o status da recorrência." })
    } finally {
      setAlternandoId(null)
    }
  }

  const abrirConfirmarEfetivar = (transactionId: string, item: RecurringItem) => {
    const pendente = item.next_pending_transaction
    if (!pendente) return
    const conta = item.account ? accounts.find((a) => a.id === item.account) : undefined
    setPendenteParaEfetivar({
      id: transactionId,
      description: item.description,
      amount: pendente.amount || item.amount,
      date: pendente.date,
      type: item.type,
      accountName: conta?.name ?? item.account_detail?.name ?? null,
    })
  }

  const confirmarEfetivacao = async () => {
    if (!pendenteParaEfetivar) return
    const id = pendenteParaEfetivar.id
    setEfetivandoId(id)
    try {
      await api.patch(`/transactions/${id}/`, { status: "COMPLETED" })
      toast.success("Lançamento efetivado.")
      setPendenteParaEfetivar(null)
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }
      void fetchSeries()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível efetivar o lançamento." })
    } finally {
      setEfetivandoId(null)
    }
  }

  const confirmarAntecipacao = async () => {
    if (!seriesToAnticipate) return
    const item = seriesToAnticipate
    setGerandoId(item.id)
    try {
      await recurringService.generateNow(item.id)
      toast.success("Próximo lançamento gerado como pendente.")
      setSeriesToAnticipate(null)
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }
      void fetchSeries()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível antecipar o lançamento." })
    } finally {
      setGerandoId(null)
    }
  }

  const handleCancelarPendente = async (transactionId: string, item: RecurringItem) => {
    setCancelandoPendenteId(transactionId)
    try {
      await recurringService.cancelPending(item.id, transactionId)
      toast.success("Lançamento pendente desfeito.")
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }
      void fetchSeries()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível desfazer o lançamento pendente." })
    } finally {
      setCancelandoPendenteId(null)
    }
  }

  const confirmarExclusao = async () => {
    if (!seriesToDelete) return
    setIsDeleting(true)
    try {
      const resultado = await recurringService.remove(seriesToDelete.id)
      if (resultado.action === "deactivated") {
        toast.info(
          resultado.detail ||
            "Recorrência inativada porque já possui lançamentos vinculados. Os lançamentos continuam no Diário de Bordo."
        )
      } else {
        toast.success("Recorrência excluída.")
      }
      setSeriesToDelete(null)
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }
      void fetchSeries()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível excluir a recorrência." })
    } finally {
      setIsDeleting(false)
    }
  }

  const grupos = useMemo(() => {
    const entradas = series.filter((s) => s.type === "INCOME")
    const saidas = series.filter((s) => s.type !== "INCOME")
    const somaMensal = (itens: RecurringItem[]) =>
      itens.filter((s) => s.is_active).reduce((acc, s) => acc + pesoMensalCentavos(s), 0)

    const lista: {
      id: string
      titulo: string
      direcao: "entrada" | "saida"
      itens: RecurringItem[]
      subtotalMensalCentavos: number
    }[] = []

    if (entradas.length > 0) {
      lista.push({
        id: "entradas",
        titulo: "Entradas fixas",
        direcao: "entrada",
        itens: entradas,
        subtotalMensalCentavos: somaMensal(entradas),
      })
    }
    if (saidas.length > 0) {
      lista.push({
        id: "saidas",
        titulo: "Saídas fixas",
        direcao: "saida",
        itens: saidas,
        subtotalMensalCentavos: somaMensal(saidas),
      })
    }
    return lista
  }, [series])

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-6 md:px-6 md:py-8">
      <CabecalhoDePagina
        titulo="Recorrentes"
        apoio="Regras contínuas que geram lançamentos perto do vencimento"
        acoes={
          !bloqueado ? (
            <Button onClick={abrirNovaRecorrencia} className="cursor-pointer">
              <Plus aria-hidden="true" /> Nova recorrência
            </Button>
          ) : undefined
        }
      />

      {bloqueado ? (
        <AvisoDoPlano titulo="Recorrentes" />
      ) : (
        <>
          <RecorrenteResumo
            summary={summary}
            filtroAtivo={filtro}
            carregando={isLoading}
            onAlternarFiltro={alterarFiltro}
            onNovaRecorrencia={abrirNovaRecorrencia}
          />

          {!isLoading && (total > 0 || filtro !== "ALL") && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar recorrências">
                {(
                  [
                    { id: "ALL", rotulo: "Todas" },
                    { id: "ACTIVE", rotulo: "Ativas" },
                    { id: "PAUSED", rotulo: "Pausadas" },
                    { id: "INCOME", rotulo: "Entradas fixas" },
                    { id: "EXPENSE", rotulo: "Saídas fixas" },
                  ] as const
                ).map((item) => {
                  const ativo = filtro === item.id
                  return (
                    <Button
                      key={item.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-pressed={ativo}
                      onClick={() => alterarFiltro(item.id)}
                      className={cn(
                        "cursor-pointer rounded-full transition-colors duration-fast",
                        ativo ? "border-gold-line bg-elevated text-foreground" : "text-fg-secondary"
                      )}
                    >
                      {item.rotulo}
                    </Button>
                  )
                })}
              </div>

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
                    "h-8 cursor-pointer gap-1.5 rounded-md px-2.5 text-xs",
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
                    "h-8 cursor-pointer gap-1.5 rounded-md px-2.5 text-xs",
                    modoVisao === "grade" ? "bg-elevated text-foreground shadow-xs" : "text-fg-secondary"
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  Grade
                </Button>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Carregando recorrências">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex h-48 flex-col gap-4 rounded-2xl border border-border p-5">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-10 w-10 rounded-lg" />
                    <div className="flex flex-col gap-2">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-32" />
                  <Skeleton className="mt-auto h-3 w-28" />
                </div>
              ))}
            </div>
          ) : series.length === 0 && filtro === "ALL" ? (
            <Card className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-16 text-center">
              <Repeat className="mb-3 h-7 w-7 text-muted-foreground" aria-hidden="true" />
              <h2 className="display-s text-foreground">Nenhuma recorrência</h2>
              <p className="mx-auto mb-6 mt-2 max-w-sm text-sm text-fg-secondary">
                Cadastre uma vez e o sistema cria cada lançamento pendente perto do vencimento.
              </p>
              <Button variant="outline" onClick={abrirNovaRecorrencia} className="cursor-pointer">
                <Plus aria-hidden="true" /> Nova recorrência
              </Button>
            </Card>
          ) : series.length === 0 ? (
            <Card className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-14 text-center">
              <Repeat className="mb-3 h-7 w-7 text-muted-foreground" aria-hidden="true" />
              <h2 className="display-s text-foreground">Nenhuma recorrência neste filtro</h2>
              <p className="mx-auto mb-5 mt-2 max-w-sm text-sm text-fg-secondary">
                Ajuste o filtro selecionado para ver as demais regras cadastradas.
              </p>
              <Button variant="outline" onClick={() => alterarFiltro("ALL")} className="cursor-pointer">
                Limpar filtro
              </Button>
            </Card>
          ) : modoVisao === "agrupado" ? (
            <div className="space-y-8 pb-6">
              {grupos.map((grupo) => (
                <section key={grupo.id} aria-label={grupo.titulo} className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle pb-2">
                    <div className="flex items-baseline gap-2.5">
                      <h2 className="display-s text-foreground">{grupo.titulo}</h2>
                      <span className="text-xs text-muted-foreground">
                        {grupo.itens.length} {grupo.itens.length === 1 ? "regra" : "regras"}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="label text-muted-foreground">Peso mensal</span>
                      <Valor
                        valor={deCentavos(grupo.subtotalMensalCentavos)}
                        direcao={grupo.direcao}
                        className="text-sm font-semibold"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {grupo.itens.map((item) => (
                      <RecorrenteCard
                        key={item.id}
                        recurring={item}
                        accounts={accounts}
                        efetivando={efetivandoId === item.next_pending_transaction?.id}
                        alternando={alternandoId === item.id}
                        gerando={gerandoId === item.id}
                        cancelandoPendente={cancelandoPendenteId === item.next_pending_transaction?.id}
                        onEdit={handleEdit}
                        onDelete={setSeriesToDelete}
                        onToggle={handleToggle}
                        onEfetivarPendente={abrirConfirmarEfetivar}
                        onCancelarPendente={(txId, serie) => void handleCancelarPendente(txId, serie)}
                        onGerarAgora={setSeriesToAnticipate}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 pb-6 md:grid-cols-2 lg:grid-cols-3">
              {series.map((item) => (
                <RecorrenteCard
                  key={item.id}
                  recurring={item}
                  accounts={accounts}
                  efetivando={efetivandoId === item.next_pending_transaction?.id}
                  alternando={alternandoId === item.id}
                  gerando={gerandoId === item.id}
                  cancelandoPendente={cancelandoPendenteId === item.next_pending_transaction?.id}
                  onEdit={handleEdit}
                  onDelete={setSeriesToDelete}
                  onToggle={handleToggle}
                  onEfetivarPendente={abrirConfirmarEfetivar}
                  onCancelarPendente={(txId, serie) => void handleCancelarPendente(txId, serie)}
                  onGerarAgora={setSeriesToAnticipate}
                />
              ))}
            </div>
          )}

          {!isLoading && (totalPages > 1 || total > 0) && (
            <Card className="overflow-hidden rounded-2xl">
              <Paginacao
                pagina={page}
                totalDePaginas={totalPages}
                total={total}
                rotulo="recorrências"
                carregando={isLoading}
                onMudarPagina={setPage}
              />
            </Card>
          )}
        </>
      )}

      <RecorrenteFormDialog
        open={isFormOpen}
        onOpenChange={(aberto) => {
          setIsFormOpen(aberto)
          if (!aberto) setSelectedSeries(null)
        }}
        onSuccess={() => void fetchSeries()}
        initialData={selectedSeries}
        accounts={accounts}
      />

      <Dialog
        open={seriesToAnticipate !== null}
        onOpenChange={(aberto) => {
          if (!aberto && gerandoId === null) setSeriesToAnticipate(null)
        }}
      >
        <DialogContent size="sm" layout="formulario" className="bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle>
              {seriesToAnticipate?.description
                ? `Antecipar "${seriesToAnticipate.description}"?`
                : "Antecipar próximo lançamento?"}
            </DialogTitle>
            <DialogDescription>
              Veja o que acontece ao gerar agora em vez de esperar o aviso automático perto do vencimento:
            </DialogDescription>
          </DialogHeader>

          {seriesToAnticipate && (
            <ul className="space-y-2 rounded-xl border border-border-subtle bg-surface p-3.5 text-xs leading-relaxed text-fg-secondary">
              <li>
                <strong className="text-foreground">1. Cria um lançamento pendente</strong> de{" "}
                <span className="font-mono font-medium text-foreground">
                  {formatarMoeda(seriesToAnticipate.amount)}
                </span>{" "}
                para{" "}
                <span className="font-mono font-medium text-foreground">
                  {seriesToAnticipate.next_due_date
                    ? lerData(seriesToAnticipate.next_due_date).toLocaleDateString("pt-BR")
                    : "a próxima data"}
                </span>
                . O saldo da conta só muda quando você efetivar.
              </li>
              <li>
                <strong className="text-foreground">2. Avança o ciclo da regra</strong> para a
                data seguinte do calendário, evitando duplicar perto do vencimento.
              </li>
              <li>
                <strong className="text-foreground">3. Reversível enquanto pendente:</strong> se
                mudar de ideia, basta clicar em <strong className="text-foreground">Desfazer</strong>{" "}
                no próprio card para cancelar esse pendente e restaurar o ciclo.
              </li>
            </ul>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSeriesToAnticipate(null)}
              disabled={gerandoId !== null}
              className="cursor-pointer"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => void confirmarAntecipacao()}
              loading={gerandoId !== null}
              className="cursor-pointer"
            >
              <Zap aria-hidden="true" />
              Confirmar antecipação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmarEfetivacaoDialog
        open={pendenteParaEfetivar !== null}
        onOpenChange={(aberto) => {
          if (!aberto && efetivandoId === null) setPendenteParaEfetivar(null)
        }}
        lancamento={pendenteParaEfetivar}
        carregando={efetivandoId !== null}
        onConfirmar={confirmarEfetivacao}
      />

      {(() => {
        const temLancamentos = (seriesToDelete?.generated_count ?? 0) > 0
        const jaInativaComHistorico = temLancamentos && !seriesToDelete?.is_active

        const tituloExclusao = jaInativaComHistorico
          ? `"${seriesToDelete?.description ?? "Recorrência"}" possui lançamentos vinculados`
          : temLancamentos
            ? `Inativar "${seriesToDelete?.description ?? "recorrência"}"?`
            : seriesToDelete?.description
              ? `Excluir "${seriesToDelete.description}"?`
              : "Excluir recorrência?"

        const descricaoExclusao = jaInativaComHistorico
          ? "Esta regra já está inativa e possui lançamentos vinculados no Diário de Bordo, por isso permanece protegida no banco para manter o histórico intacto."
          : temLancamentos
            ? "Como esta recorrência já gerou lançamentos, ela não será removida do banco: a regra será apenas inativada para parar de gerar novos ciclos, mantendo todos os lançamentos já criados (efetivados e pendentes) no Diário de Bordo."
            : "Esta recorrência ainda não possui lançamentos vinculados e será removida definitivamente."

        return (
          <Dialog
            open={seriesToDelete !== null}
            onOpenChange={(aberto) => {
              if (!aberto && !isDeleting) setSeriesToDelete(null)
            }}
          >
            <DialogContent size="sm" layout="formulario" className="bg-card text-card-foreground">
              <DialogHeader>
                <DialogTitle>{tituloExclusao}</DialogTitle>
                <DialogDescription>{descricaoExclusao}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                {jaInativaComHistorico ? (
                  <Button
                    type="button"
                    onClick={() => setSeriesToDelete(null)}
                    className="cursor-pointer"
                  >
                    Entendi
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => setSeriesToDelete(null)}
                      disabled={isDeleting}
                      className="cursor-pointer"
                    >
                      Cancelar
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => void confirmarExclusao()}
                      loading={isDeleting}
                      className="cursor-pointer"
                    >
                      {temLancamentos ? (
                        <Pause aria-hidden="true" />
                      ) : (
                        <Trash2 aria-hidden="true" />
                      )}
                      {temLancamentos ? "Inativar recorrência" : "Excluir recorrência"}
                    </Button>
                  </>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )
      })()}
    </div>
  )
}
