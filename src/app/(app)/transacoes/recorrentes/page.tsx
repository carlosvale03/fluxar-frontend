"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Edit, Plus, Repeat } from "lucide-react"

import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { TransactionFormDialog } from "@/components/transactions/transaction-form-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Paginacao } from "@/components/ui/paginacao"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Valor } from "@/components/ui/valor"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { lerData } from "@/lib/datas"
import { deCentavos, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { api } from "@/services/apiClient"
import { Transaction } from "@/types/transactions"

export default function RecurringTransactionsPage() {
  const { abrirRegistro } = useRegistroGlobal()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null)
  // CONTRATO-05: a lista é paginada, com total e controles
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)

  const fetchTransactions = async () => {
    try {
      setIsLoading(true)
      // CONTRATO-15: só as transações que pertencem a uma série recorrente
      const response = await api.get("/transactions/", { params: { is_recurring: "true", page } })
      setTransactions(response.data.results)
      setTotal(response.data.count)
      setTotalPages(response.data.total_pages)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar os lançamentos recorrentes.",
        tentarDeNovo: fetchTransactions,
      })
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchTransactions()
  }, [page])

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

  const abrirNovaRecorrencia = () => {
    abrirRegistro({ aba: "EXPENSE", recorrentePadrao: true })
  }

  const resumo = useMemo(() => {
    let entradas = 0
    let saidas = 0
    for (const t of transactions) {
      const valor = Math.abs(paraCentavos(t.amount))
      if (t.type === "INCOME") entradas += valor
      else if (t.type === "EXPENSE") saidas += valor
    }
    return {
      entradas: deCentavos(entradas),
      saidas: deCentavos(saidas),
    }
  }, [transactions])

  const getFrequencyLabel = (freq: string | undefined) => {
    switch (freq) {
      case "DAILY":
        return "Diária"
      case "WEEKLY":
        return "Semanal"
      case "MONTHLY":
        return "Mensal"
      case "YEARLY":
        return "Anual"
      default:
        return freq || "N/A"
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-6 md:px-6 md:py-8">
      <CabecalhoDePagina
        titulo="Recorrentes"
        apoio="Lançamentos que se repetem"
        acoes={
          <Button onClick={abrirNovaRecorrencia}>
            <Plus aria-hidden="true" /> Nova recorrência
          </Button>
        }
      />

      {!isLoading && transactions.length > 0 && (
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Card className="flex items-center justify-between px-4 py-3">
            <span className="label text-muted-foreground">Entradas fixas (página)</span>
            <Valor valor={resumo.entradas} direcao="entrada" tamanho="m" />
          </Card>
          <Card className="flex items-center justify-between px-4 py-3">
            <span className="label text-muted-foreground">Saídas fixas (página)</span>
            <Valor valor={resumo.saidas} direcao="saida" tamanho="m" />
          </Card>
        </div>
      )}

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Descrição</TableHead>
              <TableHead className="hidden sm:table-cell">Frequência</TableHead>
              <TableHead>Próxima data</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead className="w-px">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i} className="hover:bg-transparent">
                  <TableCell>
                    <Skeleton className="h-4 w-32" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="ml-auto h-4 w-24" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-8 w-8" />
                  </TableCell>
                </TableRow>
              ))
            ) : transactions.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="py-16">
                  <div className="flex flex-col items-center justify-center gap-2 text-center">
                    <Repeat className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                    <h2 className="text-sm font-medium">Nenhuma recorrência</h2>
                    <p className="text-sm text-fg-secondary">
                      Lançamentos que se repetem, como aluguel ou salário, aparecem aqui.
                    </p>
                    <Button variant="outline" size="sm" className="mt-2" onClick={abrirNovaRecorrencia}>
                      <Plus aria-hidden="true" /> Nova recorrência
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              transactions.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <span className="text-sm font-medium">{t.description}</span>
                      <span className="text-xs text-muted-foreground sm:hidden">
                        {getFrequencyLabel(t.frequency)}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge variant="secondary">{getFrequencyLabel(t.frequency)}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-sm text-muted-foreground">
                    {lerData(t.date).toLocaleDateString("pt-BR")}
                  </TableCell>
                  <TableCell className="text-right">
                    <Valor valor={t.amount} direcao={t.type === "EXPENSE" ? "saida" : "entrada"} />
                  </TableCell>
                  <TableCell className="pr-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEdit(t)}
                      aria-label={`Editar ${t.description}`}
                    >
                      <Edit aria-hidden="true" />
                      <span className="hidden sm:inline">Editar</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <Paginacao
          pagina={page}
          totalDePaginas={totalPages}
          total={total}
          rotulo="lançamentos"
          carregando={isLoading}
          onMudarPagina={setPage}
        />
      </Card>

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
    </div>
  )
}
