"use client"

import { useState } from "react"
import { Check, ChevronLeft, ChevronRight, Info } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ADistribuir } from "@/components/salario/ADistribuir"
import { CategoriaDoPlano } from "@/components/salario/CategoriaDoPlano"
import { EntradasDoMes } from "@/components/salario/EntradasDoMes"
import { TotalDoMes } from "@/components/salario/TotalDoMes"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { MesDoPlano, PlanoDoMes } from "@/types/salario"

export const PASSOS_DO_ASSISTENTE = ["Entradas", "Categorias nos potes", "Previstos"] as const

export const CONFIGURACAO_SALVA = "Configuração salva. Nos próximos meses é só conferir e aplicar."

interface AssistenteDoPlanoProps {
  // O plano do mês atual, com `first_time`
  plano: PlanoDoMes
  mes: MesDoPlano
  // O plano do mês que a API devolveu (entradas, valor esperado, previsto)
  onPlano: (plano: PlanoDoMes) => void
  // Uma categoria ganhou pote: o plano do mês é relido
  onRecarregar: () => void
  // Fecha o assistente; `concluido` quando terminou o passo "Previstos"
  onFechar: (concluido: boolean) => void
  // PMES-62: sem a entrada animada de cada passo
  reduzido?: boolean
}

// PMES-41: o passo 1 só avança com as entradas confirmadas ou o valor esperado
export const entradasProntas = (plano: PlanoDoMes) =>
  plano.incomes_confirmed === true || plano.total_origin === "entradas" || plano.total_origin === "informado"

// PMES-40 a PMES-45: o assistente da primeira vez, dentro da seção, com as
// três decisões que fazem o plano. "Fazer depois" e a conclusão gravam que
// ele já foi visto, para não voltar.
export function AssistenteDoPlano({ plano, mes, onPlano, onRecarregar, onFechar, reduzido = false }: AssistenteDoPlanoProps) {
  const [passo, setPasso] = useState(1)
  const [entradasAbertas, setEntradasAbertas] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const partes = plano.parts ?? []
  const potes = partes.map((p) => ({ id: p.id, name: p.name }))
  const aDistribuir = plano.to_distribute ?? []
  const prontas = entradasProntas(plano)
  const nome = PASSOS_DO_ASSISTENTE[passo - 1]

  // PMES-44 e PMES-45: o que já foi gravado fica; o assistente não volta
  const fechar = async (concluido: boolean) => {
    setEnviando(true)
    try {
      await salarioService.concluirAssistente()
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível salvar o fim do assistente. Tente de novo." })
    } finally {
      setEnviando(false)
      onFechar(concluido)
    }
  }

  return (
    <section aria-label="Assistente do plano do mês" className="space-y-5 rounded-xl border border-border-subtle bg-surface p-5 sm:p-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="display-s">Configure o plano do mês</p>
          <Button variant="ghost" size="sm" disabled={enviando} onClick={() => fechar(false)}>
            Fazer depois
          </Button>
        </div>
        <div className="flex items-center gap-3">
          <span className="label text-fg-muted">{`Passo ${passo} de ${PASSOS_DO_ASSISTENTE.length}`}</span>
          <span aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-elevated">
            <span
              className="block h-full rounded-full bg-gold-line motion-safe:transition-[width] motion-safe:duration-base motion-safe:ease-az-out"
              style={{ width: `${(passo / PASSOS_DO_ASSISTENTE.length) * 100}%` }}
            />
          </span>
        </div>
        <ol aria-label="Passos do assistente" className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
          {PASSOS_DO_ASSISTENTE.map((rotulo, i) => {
            const numero = i + 1
            const atual = numero === passo
            const feito = numero < passo
            return (
              <li key={rotulo} aria-current={atual ? "step" : undefined} className="flex items-center gap-2">
                {i > 0 && <ChevronRight aria-hidden className="h-4 w-4 text-fg-muted" />}
                <span
                  aria-hidden
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs tabular-nums",
                    atual
                      ? "bg-gold text-gold-ink"
                      : feito
                        ? "border border-border-strong text-inflow"
                        : "border border-border text-fg-muted",
                  )}
                >
                  {feito ? <Check className="h-3.5 w-3.5" /> : numero}
                </span>
                <span className={atual ? "font-medium text-fg" : "text-fg-muted"}>{rotulo}</span>
              </li>
            )
          })}
        </ol>
      </div>

      <div key={passo} className={cn("space-y-4", !reduzido && "animate-az-enter")}>
        <h3 className="text-[15px] font-semibold">{nome}</h3>

        {passo === 1 && (
          <>
            <p className="text-sm text-fg-secondary">
              Escolha as receitas que pagam este mês. Se o salário ainda não caiu, informe o valor esperado.
            </p>
            <TotalDoMes
              plano={plano}
              mes={mes}
              editavel
              onEscolherEntradas={() => setEntradasAbertas(true)}
              onPlano={onPlano}
            />
            <EntradasDoMes aberto={entradasAbertas} onOpenChange={setEntradasAbertas} mes={mes} editavel onPlano={onPlano} />
            {!prontas && (
              <p role="note" className="flex items-center gap-2 text-sm text-fg-secondary">
                <Info aria-hidden className="h-4 w-4 shrink-0 text-info" />
                Confirme as entradas ou informe o valor esperado para seguir.
              </p>
            )}
          </>
        )}

        {passo === 2 && (
          <>
            <p className="text-sm text-fg-secondary">
              Ponha cada categoria num pote. A escolha vale para todos os meses.
            </p>
            {aDistribuir.length > 0 ? (
              <ADistribuir categorias={aDistribuir} potes={potes} editavel onMudou={onRecarregar} />
            ) : (
              <p className="flex items-center gap-2 text-sm text-fg-secondary">
                <Check aria-hidden className="h-4 w-4 shrink-0 text-inflow" />
                Todas as categorias já estão num pote.
              </p>
            )}
          </>
        )}

        {passo === 3 && (
          <>
            <p className="text-sm text-fg-secondary">
              O previsto de cada categoria vem dos últimos meses. Ajuste o que precisar; o ajuste vale só para este mês.
            </p>
            {partes.every((p) => !p.categories.length) ? (
              <p className="text-sm text-fg-secondary">Nenhuma categoria nos potes ainda.</p>
            ) : (
              partes
                .filter((p) => p.categories.length > 0)
                .map((parte) => (
                  <div key={parte.id} className="space-y-1">
                    <p className="label text-fg-muted">{parte.name}</p>
                    <ul aria-label={`Previstos de ${parte.name}`} className="divide-y divide-border-subtle">
                      {parte.categories.map((categoria) => (
                        <CategoriaDoPlano
                          key={categoria.category}
                          categoria={categoria}
                          potes={potes}
                          mes={mes}
                          editavel
                          onPlano={onPlano}
                          onMovida={onRecarregar}
                        />
                      ))}
                    </ul>
                  </div>
                ))
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
        {passo > 1 ? (
          <Button variant="ghost" size="sm" onClick={() => setPasso(passo - 1)}>
            <ChevronLeft aria-hidden /> Voltar
          </Button>
        ) : (
          <span />
        )}
        {passo < PASSOS_DO_ASSISTENTE.length ? (
          <Button disabled={passo === 1 && !prontas} onClick={() => setPasso(passo + 1)}>
            Continuar <ChevronRight aria-hidden />
          </Button>
        ) : (
          <Button disabled={enviando} onClick={() => fechar(true)}>
            Concluir
          </Button>
        )}
      </div>
    </section>
  )
}
