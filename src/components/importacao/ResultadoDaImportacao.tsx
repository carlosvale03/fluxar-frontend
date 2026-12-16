"use client"

import { useState } from "react"
import Link from "next/link"
import { AlertCircle, CheckCircle2, Landmark, RotateCcw, Scissors, XCircle } from "lucide-react"
import { toast } from "sonner"

import { textoDasSugeridas } from "@/components/transactions/import-dialog"
import { Button } from "@/components/ui/button"
import { ConfirmacaoDestrutiva } from "@/components/ui/confirmacao-destrutiva"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { usePlan } from "@/hooks/use-plan"
import { tratarErro } from "@/lib/erros"
import { desfazerImportacao } from "@/services/import-export"
import type { RejeitadaDaImportacao, ResultadoDaImportacao as Resultado } from "@/types/importacao"

// IMPCOMP-49: "<aba>, linha <n>: <motivo>"
export function textoDaRejeitada({ sheet, line, reason }: RejeitadaDaImportacao): string {
  return sheet ? `${sheet}, linha ${line}: ${reason}` : `Linha ${line}: ${reason}`
}

interface ResultadoDaImportacaoProps {
  resultado: Resultado
  onFechar: () => void
  onDesfeito?: () => void
}

// IMPCOMP-49: os quatro totais, as contas criadas, os totais por aba e as
// rejeitadas com a aba, o número e o motivo
export function ResultadoDaImportacao({ resultado, onFechar, onDesfeito }: ResultadoDaImportacaoProps) {
  const { podeUsar, atualizarUso } = usePlan()
  const [confirmarDesfazer, setConfirmarDesfazer] = useState(false)
  const partilhaLiberada = podeUsar("gestao_do_salario") === true
  const abas = Object.entries(resultado.by_sheet ?? {})
  const contasCriadas = resultado.accounts_created ?? []

  // A cor acompanha o ícone e o rótulo em texto (DESIGN.md §2, princípio 3)
  const totais = [
    { rotulo: "Lidas", valor: resultado.total, cor: "text-foreground", icone: <span aria-hidden="true" className="font-mono text-sm text-muted-foreground">Σ</span> },
    { rotulo: "Gravadas", valor: resultado.imported, cor: "text-inflow", icone: <CheckCircle2 className="h-4 w-4 text-inflow" aria-hidden="true" /> },
    { rotulo: "Ignoradas", valor: resultado.ignored, cor: "text-info", icone: <AlertCircle className="h-4 w-4 text-info" aria-hidden="true" /> },
    { rotulo: "Rejeitadas", valor: resultado.rejected, cor: "text-outflow", icone: <XCircle className="h-4 w-4 text-outflow" aria-hidden="true" /> },
  ]

  const executarDesfazer = async () => {
    try {
      const resumo = await desfazerImportacao(resultado.batch_id)
      await atualizarUso()
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }
      const contasRem = resumo.deleted_accounts.length
      toast.success(
        contasRem > 0
          ? `Importação desfeita: ${resumo.deleted_transactions} lançamentos e ${contasRem} conta(s) criadas removidos.`
          : `Importação desfeita: ${resumo.deleted_transactions} lançamentos removidos.`
      )
      onDesfeito?.()
      onFechar()
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível desfazer esta importação." })
      throw erro
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {totais.map(({ rotulo, valor, cor, icone }) => (
          <div key={rotulo} className="space-y-1 rounded-md border border-border bg-card p-4">
            <div className="flex h-5 items-center">{icone}</div>
            <p className={`value-l ${cor}`}>{valor}</p>
            <p className="label text-muted-foreground">{rotulo}</p>
          </div>
        ))}
      </div>

      {(resultado.excluded > 0 || resultado.summary_rows > 0) && (
        <p className="text-center text-xs text-muted-foreground">
          {resultado.excluded > 0 && `${resultado.excluded} excluída${resultado.excluded === 1 ? "" : "s"} na revisão`}
          {resultado.excluded > 0 && resultado.summary_rows > 0 && " · "}
          {resultado.summary_rows > 0 &&
            `${resultado.summary_rows} linha${resultado.summary_rows === 1 ? "" : "s"} de total pulada${resultado.summary_rows === 1 ? "" : "s"}`}
        </p>
      )}

      {/* IMPORT-45: as sugeridas, com o atalho para a lista filtrada */}
      {resultado.suggested > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-info/30 bg-card p-4">
          <p className="text-sm text-foreground">{textoDasSugeridas(resultado.suggested)}</p>
          <Link
            href={`/transacoes?import_batch=${encodeURIComponent(resultado.batch_id)}&suggested_category=true`}
            onClick={onFechar}
            className="shrink-0 text-sm font-semibold text-gold-line underline-offset-4 hover:underline"
          >
            Revisar sugeridas
          </Link>
        </div>
      )}

      {resultado.imported > 0 && partilhaLiberada && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-gold/35 bg-card p-4">
          <div className="flex items-center gap-2.5">
            <Scissors className="h-4 w-4 shrink-0 text-gold-line" aria-hidden="true" />
            <p className="text-sm text-foreground">
              Recebeu salário neste arquivo? Divida nos potes antes de gastar.
            </p>
          </div>
          <Link
            href="/salario"
            onClick={onFechar}
            className="shrink-0 text-sm font-semibold text-gold-line underline-offset-4 hover:underline"
          >
            Ir para a Partilha
          </Link>
        </div>
      )}

      {contasCriadas.length > 0 && (
        <section aria-label="Contas criadas" className="space-y-2">
          <h3 className="label text-muted-foreground">Contas criadas</h3>
          <ul className="flex flex-wrap gap-2">
            {contasCriadas.map((conta) => (
              <li key={conta.id} className="flex items-center gap-1.5 rounded-full border border-border-strong px-3 py-1 text-sm">
                <Landmark className="h-3.5 w-3.5 text-fg-secondary" aria-hidden="true" /> {conta.name}
              </li>
            ))}
          </ul>
        </section>
      )}

      {abas.length > 0 && (
        <section aria-label="Totais por aba" className="overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {["Aba", "Gravadas", "Ignoradas", "Rejeitadas"].map((titulo, i) => (
                  <TableHead key={titulo} className={i > 0 ? "text-right" : undefined}>
                    {titulo}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {abas.map(([aba, totais]) => (
                <TableRow key={aba}>
                  <TableCell className="font-medium">{aba}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-inflow">{totais.imported}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-info">{totais.ignored}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-outflow">{totais.rejected}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      {resultado.rejected_rows.length > 0 && (
        <section aria-label="Linhas rejeitadas" className="space-y-2 rounded-lg border border-outflow/30 bg-card p-4">
          <h3 className="label text-outflow">Linhas rejeitadas</h3>
          <ul className="space-y-1">
            {resultado.rejected_rows.map((rejeitada) => (
              <li
                key={`${rejeitada.sheet}:${rejeitada.line}`}
                className="text-xs text-fg-secondary"
              >
                {textoDaRejeitada(rejeitada)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        {resultado.batch_id && (resultado.imported > 0 || contasCriadas.length > 0) ? (
          <Button
            type="button"
            variant="outline"
            className="cursor-pointer text-outflow hover:bg-outflow/10 hover:text-outflow"
            onClick={() => setConfirmarDesfazer(true)}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Desfazer importação
          </Button>
        ) : (
          <span />
        )}
        <Button className="w-full cursor-pointer sm:w-auto" onClick={onFechar}>
          Fechar
        </Button>
      </div>

      <ConfirmacaoDestrutiva
        aberta={confirmarDesfazer}
        onAbertaChange={setConfirmarDesfazer}
        titulo="Desfazer esta importação?"
        descricao="Todos os lançamentos gravados neste lote serão removidos do Diário de Bordo e os saldos recalculados. Contas criadas exclusivamente por este arquivo (sem outros lançamentos) também serão apagadas. A cota mensal usada nesta importação não é devolvida."
        rotuloConfirmar="Desfazer importação"
        palavraConfirmacao="DESFAZER"
        onConfirmar={executarDesfazer}
      />
    </div>
  )
}
