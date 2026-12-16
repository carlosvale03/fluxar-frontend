"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowUpRight, CheckCircle2, History, Landmark, RotateCcw } from "lucide-react"
import { toast } from "sonner"

import { Badge, type BadgeProps } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmacaoDestrutiva } from "@/components/ui/confirmacao-destrutiva"
import { Paginacao } from "@/components/ui/paginacao"
import { Skeleton } from "@/components/ui/skeleton"
import { usePlan } from "@/hooks/use-plan"
import { tratarErro } from "@/lib/erros"
import { desfazerImportacao, listarLotesImportacao } from "@/services/import-export"
import type { LoteDeImportacao } from "@/types/importacao"

const ROTULO_ORIGEM: Record<string, { rotulo: string; variante: BadgeProps["variant"] }> = {
  OFX: { rotulo: "OFX", variante: "outline" },
  PLANILHA: { rotulo: "Planilha", variante: "outline" },
  COMPLETA: { rotulo: "Planilha", variante: "outline" },
  TEXTO: { rotulo: "Texto colado", variante: "secondary" },
}

function formatarDataHora(iso: string): string {
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return iso
  return data.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function HistoricoDeImportacoes() {
  const { atualizarUso } = usePlan()
  const [lotes, setLotes] = useState<LoteDeImportacao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [pagina, setPagina] = useState(1)
  const [totalPaginas, setTotalPaginas] = useState(1)
  const [total, setTotal] = useState(0)
  const [loteParaDesfazer, setLoteParaDesfazer] = useState<LoteDeImportacao | null>(null)

  const carregar = useCallback(async (paginaAlvo: number) => {
    setCarregando(true)
    try {
      const dados = await listarLotesImportacao(paginaAlvo)
      setLotes(dados.results ?? [])
      setTotal(dados.count ?? 0)
      setTotalPaginas(Math.max(1, dados.total_pages ?? 1))
      setPagina(dados.current_page ?? paginaAlvo)
    } catch (erro) {
      tratarErro(erro, {
        mensagemPadrao: "Não foi possível carregar o histórico de importações.",
        tentarDeNovo: () => void carregar(paginaAlvo),
      })
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar(pagina)
  }, [carregar, pagina])

  const confirmarDesfazer = async () => {
    if (!loteParaDesfazer) return
    try {
      const resumo = await desfazerImportacao(loteParaDesfazer.batch_id)
      await atualizarUso()
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }

      const removidas = resumo.deleted_accounts.length
      const mantidas = resumo.kept_accounts.length
      if (removidas > 0 && mantidas > 0) {
        toast.success(
          `Importação desfeita: ${resumo.deleted_transactions} lançamentos e ${removidas} conta(s) removidos; ${mantidas} conta(s) com uso posterior foram mantidas.`
        )
      } else if (removidas > 0) {
        toast.success(
          `Importação desfeita: ${resumo.deleted_transactions} lançamentos e ${removidas} conta(s) criadas removidos.`
        )
      } else if (mantidas > 0) {
        toast.info(
          `Importação desfeita (${resumo.deleted_transactions} lançamentos removidos). ${mantidas} conta(s) foram mantidas por terem lançamentos ou vínculos manuais.`
        )
      } else {
        toast.success(`Importação desfeita: ${resumo.deleted_transactions} lançamentos removidos.`)
      }
      await carregar(pagina)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível desfazer esta importação." })
      throw erro
    }
  }

  return (
    <Card>
      <CardHeader className="p-5">
        <CardTitle role="heading" aria-level={2}>
          Histórico de importações
        </CardTitle>
        <CardDescription>
          Acompanhe seus lotes importados, filtre os lançamentos no Diário de Bordo ou desfaça uma importação para corrigir dados.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 p-5 pt-0">
        {carregando ? (
          <div className="space-y-3" aria-busy="true" aria-label="Carregando histórico">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between rounded-lg border border-border p-4">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-64" />
                </div>
                <Skeleton className="h-8 w-24" />
              </div>
            ))}
          </div>
        ) : lotes.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border py-10 text-center">
            <History className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">Nenhuma importação registrada ainda</p>
            <p className="max-w-md text-xs text-muted-foreground">
              Quando você importar um arquivo OFX, CSV/XLSX ou colar linhas de extrato, o lote aparecerá aqui.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
              {lotes.map((lote) => {
                const origem = ROTULO_ORIGEM[lote.tipo] ?? { rotulo: lote.tipo, variante: "outline" as const }
                const desfeita = Boolean(lote.desfeita_em)
                return (
                  <li
                    key={lote.batch_id}
                    className="flex flex-col gap-3 bg-card p-4 transition-colors hover:bg-muted/20 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={origem.variante}>{origem.rotulo}</Badge>
                        <span className="truncate text-sm font-medium text-foreground">
                          {lote.nome_arquivo || "Importação de dados"}
                        </span>
                        {desfeita ? (
                          <Badge variant="secondary">Desfeita</Badge>
                        ) : (
                          <Badge variant="success" className="gap-1">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Ativa
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{formatarDataHora(lote.criado_em)}</span>
                        <span>
                          {lote.total_importado} gravado(s)
                          {!desfeita && ` · ${lote.transacoes_atuais} ativo(s) no Diário`}
                        </span>
                        {lote.contas_criadas_count > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Landmark className="h-3 w-3" aria-hidden="true" />
                            {lote.contas_criadas_count} conta(s) criada(s)
                          </span>
                        )}
                        {lote.desfeita_em && (
                          <span>Desfeita em {formatarDataHora(lote.desfeita_em)}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {!desfeita && lote.transacoes_atuais > 0 && (
                        <Button asChild variant="outline" size="sm" className="cursor-pointer">
                          <Link href={`/transacoes?import_batch=${encodeURIComponent(lote.batch_id)}`}>
                            Ver lançamentos
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      )}
                      {lote.pode_desfazer && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="cursor-pointer text-outflow hover:bg-outflow/10 hover:text-outflow"
                          onClick={() => setLoteParaDesfazer(lote)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Desfazer
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>

            <Paginacao
              pagina={pagina}
              totalDePaginas={totalPaginas}
              total={total}
              rotulo={total === 1 ? "importação" : "importações"}
              onMudarPagina={setPagina}
            />
          </div>
        )}
      </CardContent>

      <ConfirmacaoDestrutiva
        aberta={loteParaDesfazer !== null}
        onAbertaChange={(aberto) => {
          if (!aberto) setLoteParaDesfazer(null)
        }}
        titulo={`Desfazer "${loteParaDesfazer?.nome_arquivo || "esta importação"}"?`}
        descricao={
          loteParaDesfazer ? (
            <>
              Os <strong>{loteParaDesfazer.transacoes_atuais}</strong> lançamento(s) ativos deste lote
              serão removidos do Diário de Bordo e os saldos recalculados.
              {loteParaDesfazer.contas_criadas_count > 0 && (
                <>
                  {" "}
                  As <strong>{loteParaDesfazer.contas_criadas_count}</strong> conta(s) criadas apenas por
                  esta importação (sem outros lançamentos) também serão apagadas.
                </>
              )}{" "}
              A cota mensal utilizada nesta importação não é devolvida.
            </>
          ) : (
            ""
          )
        }
        rotuloConfirmar="Desfazer importação"
        palavraConfirmacao="DESFAZER"
        onConfirmar={confirmarDesfazer}
      />
    </Card>
  )
}
