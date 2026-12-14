"use client"

import { useCallback, useEffect, useState } from "react"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Calendar, ShoppingBag } from "lucide-react"

import { Badge, type BadgeProps } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  BlocoDeDetalhes,
  Detalhe,
  ModalDeDetalhes,
  SecaoDeDetalhes,
} from "@/components/ui/modal-de-detalhes"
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
import { lerData, nomeDoMes } from "@/lib/datas"
import { tratarErro } from "@/lib/erros"
import { api } from "@/services/apiClient"
import { Invoice } from "@/types/cards"

interface Transaction {
  id: string
  description: string
  amount: number
  date: string
  purchase_date?: string | null
  category_detail?: {
    name: string
    color: string
  }
  status: string
  is_installment: boolean
  installment_number?: number
  installment_total?: number
}

interface InvoiceDetailsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: Invoice | null
}

const STATUS_FATURA: Record<string, { rotulo: string; variante: BadgeProps["variant"] }> = {
  PAID: { rotulo: "Paga", variante: "success" },
  CLOSED: { rotulo: "Fechada", variante: "info" },
  OPEN: { rotulo: "Aberta", variante: "warning" },
  OVERDUE: { rotulo: "Vencida", variante: "destructive" },
}

export function InvoiceDetailsDialog({
  open,
  onOpenChange,
  invoice,
}: InvoiceDetailsDialogProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [isLoading, setIsLoading] = useState(false)

  const fetchTransactions = useCallback(async () => {
    if (!invoice) return
    setIsLoading(true)
    try {
      // FATURA-44: todas as compras da fatura, sem paginação
      const response = await api.get<Transaction[] | { results?: Transaction[] }>(
        `/invoices/${invoice.id}/transactions/`
      )
      const raw = response.data
      setTransactions(Array.isArray(raw) ? raw : (raw?.results ?? []))
    } catch (error) {
      // CONTRATO-33: nenhuma falha silenciosa
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar as compras da fatura.",
        tentarDeNovo: fetchTransactions,
      })
    } finally {
      setIsLoading(false)
    }
  }, [invoice])

  useEffect(() => {
    if (open && invoice) {
      void fetchTransactions()
    }
  }, [open, invoice, fetchTransactions])

  const statusInfo = invoice ? STATUS_FATURA[invoice.status] : undefined

  return (
    <ModalDeDetalhes
      aberto={open}
      onFechar={() => onOpenChange(false)}
      titulo="Detalhes da fatura"
      descricao={invoice ? `${nomeDoMes(invoice.month)} de ${invoice.year}` : undefined}
      icone={ShoppingBag}
      selo={
        statusInfo ? (
          <Badge variant={statusInfo.variante}>{statusInfo.rotulo}</Badge>
        ) : undefined
      }
      tamanho="lg"
      className="sm:max-w-3xl"
      acoes={
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Fechar
        </Button>
      }
    >
      {invoice && (
        <SecaoDeDetalhes titulo="Resumo do período" colunas={2}>
          <Detalhe
            rotulo="Total da fatura"
            valor={<Valor valor={invoice.total_amount} direcao="neutro" tamanho="l" />}
          />
          <Detalhe
            rotulo="Vencimento"
            icone={Calendar}
            valor={
              invoice.due_date ? (
                <span className="font-mono">
                  {format(lerData(invoice.due_date), "dd/MM/yyyy")}
                </span>
              ) : undefined
            }
          />
        </SecaoDeDetalhes>
      )}

      <BlocoDeDetalhes titulo="Compras e lançamentos">
        {isLoading ? (
          <div
            className="space-y-3 py-2"
            aria-busy="true"
            aria-label="Carregando as compras da fatura"
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong py-12 text-center text-muted-foreground">
            <ShoppingBag className="h-6 w-6" aria-hidden="true" />
            <p className="text-sm">Nenhum lançamento nesta fatura.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Data</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="pr-4 text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="whitespace-nowrap pl-4 font-mono text-xs text-muted-foreground">
                      {/* FATURA-16: data da compra; compras antigas só têm a data gravada */}
                      {format(lerData(tx.purchase_date || tx.date), "dd 'de' MMMM", {
                        locale: ptBR,
                      })}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm">{tx.description}</span>
                        {tx.is_installment && (
                          <Badge variant="secondary">
                            {tx.installment_number}/{tx.installment_total}
                          </Badge>
                        )}
                      </div>
                      {tx.category_detail && (
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          {/* A cor da categoria é dado do usuário (P-08) */}
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: tx.category_detail.color }}
                          />
                          {tx.category_detail.name}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <Valor valor={tx.amount} direcao="neutro" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </BlocoDeDetalhes>
    </ModalDeDetalhes>
  )
}
