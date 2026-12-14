"use client"

import { useId } from "react"
import { Check, Info, PencilLine } from "lucide-react"

import { Button } from "@/components/ui/button"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type {
  DiagnosticoSobMedida,
  EstabilidadeDeRenda,
  PesoDasFixas,
  PrioridadeColdStart,
  RespostasColdStart,
} from "@/types/salario"

interface Opcao<T extends string> {
  valor: T
  rotulo: string
  apoio?: string
}

const OPCOES_PRIORIDADE: Opcao<PrioridadeColdStart>[] = [
  { valor: "debt", rotulo: "Sair do aperto e quitar dívidas" },
  { valor: "emergency", rotulo: "Montar minha reserva de segurança" },
  { valor: "goals", rotulo: "Juntar para planos e metas" },
  { valor: "invest", rotulo: "Fazer o dinheiro render mais" },
]

const OPCOES_RENDA: Opcao<EstabilidadeDeRenda>[] = [
  { valor: "stable", rotulo: "Sempre parecido", apoio: "Salário fixo" },
  { valor: "mixed", rotulo: "Varia um pouco", apoio: "Fixo com extras ou comissão" },
  { valor: "variable", rotulo: "Muda bastante", apoio: "Autônomo ou renda variável" },
]

const OPCOES_FIXAS: Opcao<PesoDasFixas>[] = [
  { valor: "low", rotulo: "Até metade", apoio: "Cerca de 50%" },
  { valor: "medium", rotulo: "Mais da metade", apoio: "Entre 60% e 70%" },
  { valor: "high", rotulo: "Quase tudo", apoio: "75% ou mais" },
]

export function respostasCompletas(
  respostas: Partial<RespostasColdStart>,
): respostas is RespostasColdStart {
  return Boolean(respostas.priority && respostas.income_stability && respostas.fixed_weight)
}

function rotuloDe<T extends string>(opcoes: Opcao<T>[], valor?: T): string | null {
  return opcoes.find((item) => item.valor === valor)?.rotulo ?? null
}

function sinaisDetectadosTexto(diagnostico?: DiagnosticoSobMedida | null): string | null {
  if (!diagnostico) return null
  const itens: string[] = []
  if (diagnostico.active_goals_count > 0) {
    const n = diagnostico.active_goals_count
    itens.push(`${n} ${n === 1 ? "destino ativo" : "destinos ativos"}`)
  }
  if (diagnostico.voucher_monthly && paraCentavos(diagnostico.voucher_monthly) > 0) {
    itens.push(`vale de ${formatarMoeda(diagnostico.voucher_monthly)}/mês`)
  }
  if (itens.length === 0) return null
  return `Já encontramos ${itens.join(" e ")} no seu cadastro e vamos incluir automaticamente.`
}

interface GrupoDeOpcoesProps<T extends string> {
  titulo: string
  opcoes: Opcao<T>[]
  selecionado?: T
  desabilitado?: boolean
  colunas?: "2" | "3"
  onSelecionar: (valor: T) => void
}

function GrupoDeOpcoes<T extends string>({
  titulo,
  opcoes,
  selecionado,
  desabilitado,
  colunas = "3",
  onSelecionar,
}: GrupoDeOpcoesProps<T>) {
  const idTitulo = useId()

  return (
    <div className="space-y-2">
      <p id={idTitulo} className="text-[14px] font-semibold text-fg">
        {titulo}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={idTitulo}
        className={cn(
          "grid grid-cols-1 gap-2",
          colunas === "2" ? "sm:grid-cols-2" : "sm:grid-cols-3",
        )}
      >
        {opcoes.map((opcao) => {
          const ativo = selecionado === opcao.valor
          return (
            <button
              key={opcao.valor}
              type="button"
              role="radio"
              aria-checked={ativo}
              disabled={desabilitado}
              onClick={() => onSelecionar(opcao.valor)}
              className={cn(
                "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                ativo
                  ? "border-gold-line/60 bg-gold/10 text-fg"
                  : "border-border-subtle bg-surface text-fg hover:border-border-strong hover:bg-elevated",
              )}
            >
              <span className="min-w-0">
                <span className="block text-[14px] font-medium leading-snug">{opcao.rotulo}</span>
                {opcao.apoio && (
                  <span className="block text-[12px] text-fg-secondary">{opcao.apoio}</span>
                )}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors duration-fast",
                  ativo
                    ? "border-gold-line bg-gold text-gold-ink"
                    : "border-border-strong bg-card",
                )}
              >
                {ativo && <Check className="h-3 w-3 stroke-[2.5]" />}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

interface QuestionarioSobMedidaProps {
  respostas: Partial<RespostasColdStart>
  onChange: (novas: Partial<RespostasColdStart>) => void
  diagnostico?: DiagnosticoSobMedida | null
  recolhido?: boolean
  onAlternarRecolhido?: () => void
  desabilitado?: boolean
}

export function QuestionarioSobMedida({
  respostas,
  onChange,
  diagnostico,
  recolhido = false,
  onAlternarRecolhido,
  desabilitado = false,
}: QuestionarioSobMedidaProps) {
  const avisoDetectados = sinaisDetectadosTexto(diagnostico)

  if (recolhido && respostasCompletas(respostas)) {
    const resumo = [
      rotuloDe(OPCOES_PRIORIDADE, respostas.priority),
      rotuloDe(OPCOES_RENDA, respostas.income_stability),
      `Contas: ${rotuloDe(OPCOES_FIXAS, respostas.fixed_weight)?.toLowerCase()}`,
    ]
      .filter(Boolean)
      .join(" · ")

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface px-3.5 py-2.5 text-[13px]">
        <p className="min-w-0 text-fg-secondary">
          <span className="font-medium text-fg">Suas respostas:</span> {resumo}
        </p>
        {onAlternarRecolhido && (
          <Button
            type="button"
            variant="ghost"
            className="h-9 px-2.5 text-[13px]"
            onClick={onAlternarRecolhido}
          >
            <PencilLine className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Alterar respostas
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5" aria-label="Perguntas para montar seu plano sob medida">
      {avisoDetectados && (
        <p className="flex items-start gap-2 rounded-lg bg-info/8 px-3.5 py-2.5 text-[13px] text-fg-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden="true" />
          <span>{avisoDetectados}</span>
        </p>
      )}

      <GrupoDeOpcoes
        titulo="1. Qual é a sua prioridade agora?"
        opcoes={OPCOES_PRIORIDADE}
        selecionado={respostas.priority}
        desabilitado={desabilitado}
        colunas="2"
        onSelecionar={(priority) => onChange({ ...respostas, priority })}
      />

      <GrupoDeOpcoes
        titulo="2. Como entra o seu dinheiro no mês?"
        opcoes={OPCOES_RENDA}
        selecionado={respostas.income_stability}
        desabilitado={desabilitado}
        colunas="3"
        onSelecionar={(income_stability) => onChange({ ...respostas, income_stability })}
      />

      <GrupoDeOpcoes
        titulo="3. Quanto do que entra vai para contas obrigatórias?"
        opcoes={OPCOES_FIXAS}
        selecionado={respostas.fixed_weight}
        desabilitado={desabilitado}
        colunas="3"
        onSelecionar={(fixed_weight) => onChange({ ...respostas, fixed_weight })}
      />
    </div>
  )
}
