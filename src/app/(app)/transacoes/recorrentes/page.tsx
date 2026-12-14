"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Layers, LayoutGrid, Plus, Repeat } from "lucide-react"
import { toast } from "sonner"

import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { AvisoDoPlano } from "@/components/planos/recurso-bloqueado"
import { RecorrenteCard } from "@/components/recurring/recorrente-card"
import { RecorrenteResumo, type FiltroRecorrente } from "@/components/recurring/recorrente-resumo"
import { TransactionDeleteDialog } from "@/components/transactions/transaction-delete-dialog"
import { TransactionFormDialog } from "@/components/transactions/transaction-form-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Paginacao } from "@/components/ui/paginacao"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { usePlan } from "@/hooks/use-plan"
import { deCentavos, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { accountsService } from "@/services/accounts"
import { api } from "@/services/apiClient"
import type { Account } from "@/types/accounts"
import type { Transaction } from "@/types/transactions"

export default function RecurringTransactionsPage() {
  const { abrirRegistro } = useRegistroGlobal()
  const { podeUsar } = usePlan()
  const bloqueado = podeUsar("transacoes_recorrentes") === false

  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null)
  const [transactionToDelete, setTransactionToDelete] = useState<Transaction | null>(null)
  const [efetivandoId, setEfetivandoId] = useState<string | null>(null)

  const [filtro, setFiltro] = useState<FiltroRecorrente>("ALL")
  const [modoVisao, setModoVisao] = useState<"agrupado" | "grade">("agrupado")

  // CONTRATO-05: a lista é paginada, com total e controles
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)

  const fetchTransactions = useCallback(async () => {
    if (bloqueado) {
      setIsLoading(false)
      return
    }
    try {
      setIsLoading(true)
      // CONTRATO-15: só as transações que pertencem a uma série recorrente
      const response = await api.get("/transactions/", { params: { is_recurring: "true", page } })
      setTransactions(response.data.results ?? [])
      setTotal(response.data.count ?? 0)
      setTotalPages(response.data.total_pages ?? 1)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar os lançamentos recorrentes.",
        tentarDeNovo: fetchTransactions,
      })
    } finally {
      setIsLoading(false)
    }
  }, [bloqueado, page])

  useEffect(() => {
    void fetchTransactions()
  }, [fetchTransactions])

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

  const fetchTransactionsRef = useRef(fetchTransactions)
  fetchTransactionsRef.current = fetchTransactions
  useEffect(() => {
    const aoCriar = () => {
      void fetchTransactionsRef.current()
    }
    window.addEventListener("azimute:transacao-criada", aoCriar)
    return () => window.removeEventListener("azimute:transacao-criada", aoCriar)
  }, [])

  const handleEdit = (transaction: Transaction) => {
    setSelectedTransaction(transaction)
    setIsCreateOpen(true)
  }

  const handleEfetivar = async (transaction: Transaction) => {
    setEfetivandoId(transaction.id)
    try {
      await api.patch(`/transactions/${transaction.id}/`, { status: "COMPLETED" })
      toast.success("Lançamento efetivado.")
      void fetchTransactions()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível efetivar o lançamento." })
    } finally {
      setEfetivandoId(null)
    }
  }

  const abrirNovaRecorrencia = () => {
    abrirRegistro({ aba: "EXPENSE", recorrentePadrao: true })
  }

  const resumo = useMemo(() => {
    let entradasCentavos = 0
    let saidasCentavos = 0
    let pendentesCentavos = 0
    let entradasQtd = 0
    let saidasQtd = 0
    let pendentesQtd = 0

    for (const t of transactions) {
      const valor = Math.abs(paraCentavos(t.amount))
      if (t.type === "INCOME") {
        entradasCentavos += valor
        entradasQtd += 1
      } else {
        saidasCentavos += valor
        saidasQtd += 1
      }
      if (t.status === "PENDING") {
        pendentesCentavos += valor
        pendentesQtd += 1
      }
    }

    return {
      entradasCentavos,
      saidasCentavos,
      balancoCentavos: entradasCentavos - saidasCentavos,
      pendentesCentavos,
      entradasQtd,
      saidasQtd,
      pendentesQtd,
    }
  }, [transactions])

  const filtradas = useMemo(() => {
    if (filtro === "INCOME") return transactions.filter((t) => t.type === "INCOME")
    if (filtro === "EXPENSE") return transactions.filter((t) => t.type !== "INCOME")
    if (filtro === "PENDING") return transactions.filter((t) => t.status === "PENDING")
    return transactions
  }, [transactions, filtro])

  const grupos = useMemo(() => {
    const entradas = filtradas.filter((t) => t.type === "INCOME")
    const saidas = filtradas.filter((t) => t.type !== "INCOME")

    const soma = (itens: Transaction[]) =>
      itens.reduce((acc, t) => acc + Math.abs(paraCentavos(t.amount)), 0)

    const lista: {
      id: string
      titulo: string
      direcao: "entrada" | "saida"
      itens: Transaction[]
      subtotalCentavos: number
    }[] = []

    if (entradas.length > 0) {
      lista.push({
        id: "entradas",
        titulo: "Entradas fixas",
        direcao: "entrada",
        itens: entradas,
        subtotalCentavos: soma(entradas),
      })
    }
    if (saidas.length > 0) {
      lista.push({
        id: "saidas",
        titulo: "Saídas fixas",
        direcao: "saida",
        itens: saidas,
        subtotalCentavos: soma(saidas),
      })
    }
    return lista
  }, [filtradas])

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-6 md:px-6 md:py-8">
      <CabecalhoDePagina
        titulo="Recorrentes"
        apoio="Lançamentos que se repetem"
        acoes={
          !bloqueado ? (
            <Button onClick={abrirNovaRecorrencia}>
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
            entradasCentavos={resumo.entradasCentavos}
            saidasCentavos={resumo.saidasCentavos}
            balancoCentavos={resumo.balancoCentavos}
            pendentesCentavos={resumo.pendentesCentavos}
            entradasQtd={resumo.entradasQtd}
            saidasQtd={resumo.saidasQtd}
            pendentesQtd={resumo.pendentesQtd}
            total={total}
            paginaAtualQtd={transactions.length}
            totalPaginas={totalPages}
            filtroAtivo={filtro}
            carregando={isLoading}
            onAlternarFiltro={setFiltro}
            onNovaRecorrencia={abrirNovaRecorrencia}
          />

          {!isLoading && transactions.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar recorrências">
                {(
                  [
                    { id: "ALL", rotulo: "Todas" },
                    { id: "INCOME", rotulo: "Entradas fixas" },
                    { id: "EXPENSE", rotulo: "Saídas fixas" },
                    { id: "PENDING", rotulo: "Pendentes" },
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
                      onClick={() => setFiltro(item.id)}
                      className={cn(
                        "rounded-full transition-colors duration-fast",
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
          ) : transactions.length === 0 ? (
            <Card className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-16 text-center">
              <Repeat className="mb-3 h-7 w-7 text-muted-foreground" aria-hidden="true" />
              <h2 className="display-s text-foreground">Nenhuma recorrência</h2>
              <p className="mx-auto mb-6 mt-2 max-w-sm text-sm text-fg-secondary">
                Lançamentos que se repetem, como aluguel ou salário, aparecem aqui.
              </p>
              <Button variant="outline" onClick={abrirNovaRecorrencia}>
                <Plus aria-hidden="true" /> Nova recorrência
              </Button>
            </Card>
          ) : filtradas.length === 0 ? (
            <Card className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-14 text-center">
              <Repeat className="mb-3 h-7 w-7 text-muted-foreground" aria-hidden="true" />
              <h2 className="display-s text-foreground">Nenhuma recorrência neste filtro</h2>
              <p className="mx-auto mb-5 mt-2 max-w-sm text-sm text-fg-secondary">
                Ajuste o filtro selecionado para ver os demais lançamentos da página.
              </p>
              <Button variant="outline" onClick={() => setFiltro("ALL")}>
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
                        {grupo.itens.length} {grupo.itens.length === 1 ? "lançamento" : "lançamentos"}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="label text-muted-foreground">Subtotal</span>
                      <Valor
                        valor={deCentavos(grupo.subtotalCentavos)}
                        direcao={grupo.direcao}
                        className="text-sm font-semibold"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {grupo.itens.map((t) => {
                      const valor = Math.abs(paraCentavos(t.amount))
                      const participacao =
                        grupo.subtotalCentavos > 0 ? (valor / grupo.subtotalCentavos) * 100 : 0
                      return (
                        <RecorrenteCard
                          key={t.id}
                          transaction={t}
                          accounts={accounts}
                          participacaoPercentual={participacao}
                          efetivando={efetivandoId === t.id}
                          onEdit={handleEdit}
                          onDelete={setTransactionToDelete}
                          onEfetivar={handleEfetivar}
                        />
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 pb-6 md:grid-cols-2 lg:grid-cols-3">
              {filtradas.map((t) => {
                const ehEntrada = t.type === "INCOME"
                const baseGrupo = ehEntrada ? resumo.entradasCentavos : resumo.saidasCentavos
                const participacao =
                  baseGrupo > 0 ? (Math.abs(paraCentavos(t.amount)) / baseGrupo) * 100 : 0
                return (
                  <RecorrenteCard
                    key={t.id}
                    transaction={t}
                    accounts={accounts}
                    participacaoPercentual={participacao}
                    efetivando={efetivandoId === t.id}
                    onEdit={handleEdit}
                    onDelete={setTransactionToDelete}
                    onEfetivar={handleEfetivar}
                  />
                )
              })}
            </div>
          )}

          {!isLoading && (totalPages > 1 || total > 0) && (
            <Card className="overflow-hidden rounded-2xl">
              <Paginacao
                pagina={page}
                totalDePaginas={totalPages}
                total={total}
                rotulo="lançamentos"
                carregando={isLoading}
                onMudarPagina={setPage}
              />
            </Card>
          )}
        </>
      )}

      <TransactionFormDialog
        open={isCreateOpen}
        onOpenChange={(aberto) => {
          setIsCreateOpen(aberto)
          if (!aberto) setSelectedTransaction(null)
        }}
        onSuccess={fetchTransactions}
        type={selectedTransaction?.type === "INCOME" ? "INCOME" : "EXPENSE"}
        initialData={selectedTransaction}
      />

      <TransactionDeleteDialog
        open={transactionToDelete !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setTransactionToDelete(null)
        }}
        onSuccess={fetchTransactions}
        transaction={transactionToDelete}
      />
    </div>
  )
}
