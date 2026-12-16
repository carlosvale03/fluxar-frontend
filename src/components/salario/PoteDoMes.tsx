"use client"

import { useEffect, useId, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import {
  AlertTriangle,
  ArrowRightLeft,
  ChevronDown,
  Eye,
  HeartHandshake,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  ShieldCheck,
  Target,
  TrendingUp,
} from "lucide-react"
import { toast } from "sonner"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Zimi } from "@/components/brand/zimi"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { corDaParte, varDaParte } from "@/components/salario/BarraDaDivisao"
import { CategoriaDoPlano, type OpcaoDePote } from "@/components/salario/CategoriaDoPlano"
import { ContasDoPote, FICA_NA_CONTA_DA_ENTRADA, contasDoPote, ondeOPoteGuarda, type DestinoDoPote } from "@/components/salario/ContasDoPote"
import { LinhaDaExplicacao, SobreAParte } from "@/components/salario/SobreOModelo"
import { idDaClasseDaCategoria } from "@/components/salario/VigiaDeClasses"
import { useMovimentoReduzido } from "@/hooks/use-midia"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { Account } from "@/types/accounts"
import type { CategoriaDoPlanoDoMes, ContaDoPote, GastoPlanejado, MesDoPlano, ParteDoPlanoDoMes, PlanoDoMes } from "@/types/salario"

// Uma categoria do plano, com o pote atual: o id, null para "Fora dos potes"
// e undefined para "A distribuir"
export interface CategoriaParaOPote {
  id: string
  name: string
  part: string | null | undefined
}

interface PoteDoMesProps {
  parte: ParteDoPlanoDoMes
  // A posição do pote no plano, que escolhe a cor (a mesma da etapa 1)
  indice: number
  // A regra do pote no plano de divisão ("55%" ou "R$ 500,00")
  regra?: string | null
  // O modelo do plano, para a explicação do pote (a mesma da etapa 1)
  codigoDoModelo?: string | null
  // Os potes do plano, na ordem, para "Mudar de pote"
  potes: OpcaoDePote[]
  // PMES-21: todas as categorias do plano; as que já estão no pote ficam fora
  categorias: CategoriaParaOPote[]
  mes: MesDoPlano
  // PLANO-25: falso nos meses passados
  editavel: boolean
  // O plano do mês que a API devolveu depois de um ajuste
  onPlano: (plano: PlanoDoMes) => void
  // Uma categoria mudou de pote: o plano do mês é relido
  onMovida: () => void
  onAbrirGasto?: (gasto: GastoPlanejado) => void
  // Abre já na montagem (no desktop, os potes com categorias); o pote que
  // passa do valor vem aberto sempre
  abertoDeInicio?: boolean
  // AD-066: o destino do pote no plano salvo (as contas ou a meta)
  destino?: DestinoDoPote | null
  // Alguma entrada do mês já foi dividida: mostra quanto chegou às contas do pote
  comDivisao?: boolean
  // Contas cadastradas para exibir o ícone oficial da instituição vinculada
  contasBancarias?: Account[]
  // Total das entradas do mês em centavos, para a barra proporcional do pote vazio
  totalDoMesCentavos?: number | null
  // Pote com maior folga positiva para sugestão contextual quando um pote passa do teto
  poteComMaiorFolga?: { id: string; name: string; free: string } | null
  // Classes de saída marcadas no Vigia para destacar o pote e suas categorias
  classesVigiadas?: string[]
  // Abre o ajuste de % ou valor fixo direto da etapa de Potes
  onAjustarRegra?: (poteId: string) => void
  // Abre a edição de destino (conta/meta) do pote direto da etapa de Potes
  onEditarDestino?: (poteId: string) => void
}

function LogosDasContas({
  contas,
  contasBancarias,
  tamanho = "xs",
}: {
  contas: ContaDoPote[]
  contasBancarias?: Account[]
  tamanho?: "xs" | "sm"
}) {
  if (!contas.length) return null
  return (
    <span className="flex shrink-0 items-center -space-x-1" aria-hidden="true">
      {contas.slice(0, 3).map((conta) => {
        const completa = contasBancarias?.find((c) => c.id === conta.id)
        const inst = resolverInstituicao(completa?.institution, conta.name)
        return (
          <LogoInstituicao
            key={conta.id}
            instituicao={inst}
            corFallback={completa?.color ?? undefined}
            tipoConta={completa?.type}
            tamanho={tamanho}
          />
        )
      })}
    </span>
  )
}

// AD-065 e AD-066: depois de alguma divisão no mês, "R$ X já transferidos de
// R$ Y" ou, quando a divisão descontou saídas do pote, "R$ X transferidos +
// R$ Z já gastos = R$ X+Z de R$ Y"
function JaTransferido({ parte, comDivisao }: { parte: ParteDoPlanoDoMes; comDivisao: boolean }) {
  if (!comDivisao || parte.transferred === undefined || parte.amount === null) return null
  const jaGasto = paraCentavos(parte.already_spent ?? "0")
  const valor = (texto: string, forte = false) => (
    <span className={cn("font-mono tabular-nums", forte && "font-medium text-fg")}>{texto}</span>
  )
  return (
    <p className="flex items-center gap-1.5 text-[14px] text-fg-secondary">
      <ArrowRightLeft aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
      {jaGasto > 0 ? (
        <span>
          {valor(formatarMoeda(parte.transferred), true)} transferidos + {valor(formatarMoeda(deCentavos(jaGasto)), true)} já
          gastos = {valor(formatarMoeda(deCentavos(paraCentavos(parte.transferred) + jaGasto)), true)} de{" "}
          {valor(formatarMoeda(parte.amount))}
        </span>
      ) : (
        <span>
          {valor(formatarMoeda(parte.transferred), true)} já transferidos de {valor(formatarMoeda(parte.amount))}
        </span>
      )}
    </p>
  )
}

// AD-066 e AD-068: num pote com mais de uma conta, uma linha por conta com o
// papel dela e quanto cabe nela no mês ("Banco Inter · recebe as
// transferências · R$ 1.940,35") e, quando já chegou dinheiro nela, "R$ X de
// R$ Y já está nela". Substitui a lista das contas do pote
function DivisaoNasContas({ parte }: { parte: ParteDoPlanoDoMes }) {
  const contas = parte.accounts_split ?? []
  if (contas.length < 2) return null
  return (
    <ul aria-label={`Quanto cabe em cada conta de ${parte.name}`} className="space-y-0.5 text-[14px]">
      {contas.map((conta) => (
        <li key={conta.id} className="flex flex-wrap items-center gap-x-1.5">
          <Landmark aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
          <span className="font-medium">{conta.name}</span>
          <span className="text-[13px] text-fg-secondary">
            · {conta.primary ? "recebe as transferências" : "também guarda"} ·
          </span>
          <span className="font-mono font-medium tabular-nums">{formatarMoeda(conta.amount)}</span>
          {paraCentavos(conta.received) > 0 && (
            <span className="text-[13px] text-fg-secondary">
              (<span className="font-mono tabular-nums">{formatarMoeda(conta.received)}</span> de{" "}
              <span className="font-mono tabular-nums">{formatarMoeda(conta.amount)}</span> já está nela)
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

const quantidadeDeCategorias = (n: number) => `${n} ${n === 1 ? "categoria" : "categorias"}`

// PMES-60 e o "Pote" do DESIGN.md: recipiente na cor do pote com o líquido
// no nível do previsto sobre o valor, limitado a 100%, e a onda no topo. Acima
// do valor, borda e líquido em alerta. O nível sobe por transform (motion-fill).
function NivelDoPote({ indice, nivel, passa }: { indice: number; nivel: number; passa: boolean }) {
  const reduzido = useMovimentoReduzido()
  const recipiente = useRef<HTMLSpanElement>(null)
  // A onda só roda com o pote na tela
  const [visivel, setVisivel] = useState(true)

  useEffect(() => {
    const alvo = recipiente.current
    if (!alvo || typeof IntersectionObserver === "undefined") return
    const observador = new IntersectionObserver(([entrada]) => setVisivel(entrada.isIntersecting))
    observador.observe(alvo)
    return () => observador.disconnect()
  }, [])

  const cor = passa ? "var(--az-warn)" : varDaParte(indice)

  return (
    <span
      ref={recipiente}
      aria-hidden="true"
      data-pote=""
      className="relative block h-[52px] w-11 shrink-0 overflow-hidden rounded-[10px_10px_14px_14px] border-2 bg-canvas"
      style={{ borderColor: cor }}
    >
      <span
        data-nivel={nivel}
        className={cn(
          "absolute inset-0 block opacity-85",
          passa ? "bg-warn" : corDaParte(indice),
          !reduzido && "animate-az-fill transition-transform duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
        )}
        style={{ transform: `translateY(${100 - nivel}%)` }}
      >
        {nivel > 0 && (
          <svg
            viewBox="0 0 88 10"
            className={cn("absolute -top-2 left-0 h-2.5 w-[88px]", !reduzido && visivel && "animate-az-onda")}
            style={{ fill: cor }}
          >
            <path d="M0 6 Q 5.5 0 11 6 T 22 6 T 33 6 T 44 6 T 55 6 T 66 6 T 77 6 T 88 6 V10 H0 Z" />
          </svg>
        )}
      </span>
    </span>
  )
}

// PMES-21: a lista das categorias que não estão no pote; escolher uma move
// a categoria para ele, para todos os meses
function AdicionarCategorias({
  parte,
  categorias,
  mes,
  onPlano,
  onMovida,
  compacto = false,
}: {
  parte: { id: string; name: string }
  categorias: CategoriaParaOPote[]
  mes?: MesDoPlano
  onPlano?: (plano: PlanoDoMes) => void
  onMovida: () => void
  // No pote de guardar, o gatilho é discreto, na linha compacta
  compacto?: boolean
}) {
  const [aberta, setAberta] = useState(false)
  const [gravando, setGravando] = useState(false)
  const idDoRotulo = useId()
  const fora = categorias
    .filter((c) => c.part !== parte.id)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }))

  const adicionar = async (categoria: CategoriaParaOPote) => {
    setGravando(true)
    try {
      const resposta = await salarioService.moverCategoria(categoria.id, parte.id, mes)
      toast.success("Salvo para os próximos meses.")
      setAberta(false)
      if (resposta?.month_plan && onPlano) onPlano(resposta.month_plan)
      else onMovida()
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível mudar o pote da categoria. Tente de novo." })
    } finally {
      setGravando(false)
    }
  }

  return (
    <Popover open={aberta} onOpenChange={setAberta}>
      <PopoverTrigger asChild>
        {compacto ? (
          <Button
            variant="ghost"
            className="h-10 px-2 text-[13px] font-normal text-fg-secondary underline-offset-4 hover:underline"
            aria-label={`Adicionar categorias a ${parte.name}`}
          >
            <Plus aria-hidden /> Adicionar categorias
          </Button>
        ) : (
          <Button variant="outline" className="h-10 text-[14px]">
            <Plus aria-hidden /> Adicionar categorias
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1.5">
        <p id={idDoRotulo} className="px-2.5 pb-1.5 pt-1 text-[13px] font-medium text-fg-muted">
          Adicionar a {parte.name}
        </p>
        {fora.length ? (
          <ul aria-labelledby={idDoRotulo} aria-busy={gravando || undefined} className="max-h-72 space-y-0.5 overflow-y-auto">
            {fora.map((categoria) => (
              <li key={categoria.id}>
                <button
                  type="button"
                  disabled={gravando}
                  onClick={() => void adicionar(categoria)}
                  className="flex min-h-10 w-full items-center rounded-md px-2.5 py-1.5 text-left text-[14px] outline-none transition-colors duration-fast hover:bg-elevated focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {categoria.name}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2.5 py-2 text-sm text-fg-secondary">Todas as categorias já estão neste pote.</p>
        )}
      </PopoverContent>
    </Popover>
  )
}

function iconeDoPoteDeGuardar(nome: string, destino?: DestinoDoPote | null) {
  const normalizado = nome.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
  if (normalizado.includes("reserva") || normalizado.includes("emerg") || normalizado.includes("segur")) {
    return ShieldCheck
  }
  if (normalizado.includes("invest") || normalizado.includes("liberdade") || normalizado.includes("aposent") || normalizado.includes("patrim")) {
    return TrendingUp
  }
  if (normalizado.includes("doac")) {
    return HeartHandshake
  }
  if (destino?.destination_type === "GOAL") {
    return Target
  }
  return PiggyBank
}

// Fluxo da Partilha, etapa 3: card próprio para potes de guardar, reserva e
// investimento (sem categorias de gasto, AD-066), com ícone contextual,
// valor separado no mês, destino editável e progresso real de transferência.
function PoteVazio({
  parte,
  indice,
  regra,
  codigoDoModelo,
  categorias,
  mes,
  editavel,
  onPlano,
  onMovida,
  destino,
  comDivisao = false,
  contasBancarias,
  onAjustarRegra,
  onEditarDestino,
}: Pick<
  PoteDoMesProps,
  | "parte"
  | "indice"
  | "regra"
  | "codigoDoModelo"
  | "categorias"
  | "mes"
  | "editavel"
  | "onPlano"
  | "onMovida"
  | "destino"
  | "comDivisao"
  | "contasBancarias"
  | "totalDoMesCentavos"
  | "onAjustarRegra"
  | "onEditarDestino"
>) {
  const IconePote = iconeDoPoteDeGuardar(parte.name, destino)
  const comGasto = parte.spent !== null && paraCentavos(parte.spent) > 0
  const contasVinculadas = contasDoPote(destino, parte.accounts)
  const valorPote = parte.amount !== null ? paraCentavos(parte.amount) : 0
  const corPote = varDaParte(indice)
  const guardado =
    ondeOPoteGuarda(destino, parte.accounts) ??
    (destino?.destination_type === "SALARY_ACCOUNT"
      ? FICA_NA_CONTA_DA_ENTRADA
      : "Sem conta escolhida")
  const temTransferido = comDivisao && parte.transferred !== undefined && parte.amount !== null
  const transferidoCentavos = temTransferido
    ? paraCentavos(parte.transferred!) + paraCentavos(parte.already_spent ?? "0")
    : 0
  const progressoTransferencia =
    temTransferido && valorPote > 0
      ? Math.min(100, Math.round((transferidoCentavos / valorPote) * 100))
      : 0

  return (
    <section
      aria-label={parte.name}
      data-pote-vazio=""
      className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-fast hover:border-border-strong"
    >
      <div
        className="flex items-start justify-between gap-3 px-4 py-3.5"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${corPote} 14%, transparent) 0%, color-mix(in srgb, ${corPote} 4%, transparent) 65%, transparent 100%)`,
        }}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: `color-mix(in srgb, ${corPote} 14%, transparent)`,
              borderColor: `color-mix(in srgb, ${corPote} 35%, transparent)`,
              color: corPote,
            }}
          >
            <IconePote className="h-5 w-5" />
          </span>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="m-0 text-[15px] font-semibold leading-snug text-foreground">{parte.name}</h3>
              <SobreAParte nome={parte.name} codigoDoModelo={codigoDoModelo} className="-my-1.5" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {regra &&
                (editavel && onAjustarRegra ? (
                  <button
                    type="button"
                    onClick={() => onAjustarRegra(parte.id)}
                    aria-label={`Ajustar divisão de ${parte.name}`}
                    title="Ajustar percentual ou valor"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[12.5px] font-medium text-foreground shadow-xs tabular-nums transition-colors hover:border-gold-line/50 hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>{regra}</span>
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="rounded-md border border-border-subtle bg-surface/80 px-1.5 py-0.5 font-mono text-[12.5px] text-fg-secondary tabular-nums">
                    {regra}
                  </span>
                ))}
            </div>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <span className="block text-[11px] font-medium uppercase tracking-wide text-fg-muted">Separado</span>
          <span className="font-mono text-[17px] font-semibold text-foreground tabular-nums">
            {parte.amount === null ? "—" : formatarMoeda(parte.amount)}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 border-t border-border-subtle/70 bg-card px-4 py-3">
        <div className="space-y-2.5">
          {editavel && onEditarDestino ? (
            <button
              type="button"
              onClick={() => onEditarDestino(parte.id)}
              aria-label={`Editar destino de ${parte.name}`}
              title="Trocar conta ou destino"
              className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface/60 px-2.5 py-1 text-[13px] font-medium text-fg-secondary shadow-xs transition-colors hover:border-gold-line/50 hover:bg-gold/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {contasVinculadas.length > 0 ? (
                <LogosDasContas contas={contasVinculadas} contasBancarias={contasBancarias} tamanho="xs" />
              ) : (
                <Landmark aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
              )}
              <span className="truncate">{guardado}</span>
              <Pencil className="h-3 w-3 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5 text-[13.5px] text-fg-secondary">
              {contasVinculadas.length > 0 ? (
                <LogosDasContas contas={contasVinculadas} contasBancarias={contasBancarias} tamanho="xs" />
              ) : (
                <Landmark aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
              )}
              <span className="truncate">{guardado}</span>
            </span>
          )}

          {temTransferido ? (
            <div className="space-y-1.5">
              <JaTransferido parte={parte} comDivisao={comDivisao} />
              {valorPote > 0 && (
                <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                  <div
                    className={cn("h-full rounded-full transition-all duration-300", corDaParte(indice))}
                    style={{ width: `${progressoTransferencia}%` }}
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="text-[12.5px] text-fg-secondary">
              {destino?.destination_type === "SALARY_ACCOUNT"
                ? "Fica separado na conta da entrada."
                : "Separado para transferir na etapa Transações."}
            </p>
          )}

          {comGasto && (
            <p className="text-[13px] text-fg-secondary">
              Já saiu <span className="font-mono font-medium text-fg tabular-nums">{formatarMoeda(parte.spent)}</span>
            </p>
          )}
        </div>

        {editavel && (
          <div className="flex items-center justify-end border-t border-border-subtle/60 pt-2">
            <AdicionarCategorias parte={parte} categorias={categorias} mes={mes} onPlano={onPlano} onMovida={onMovida} compacto />
          </div>
        )}
      </div>
    </section>
  )
}

// PMES-21, PMES-25 a PMES-27, PMES-30, PMES-34 e PMES-60 (com PLANO-14,
// PLANO-22 e PLANO-33) no fluxo da Partilha, etapa 3: um pote do mês, numa
// linha da lista de potes (sem cartão). A linha-resumo traz o nível, o nome,
// a regra, a barra do previsto, o valor, o livre ou "Passa R$ X" e o que já
// saiu; abaixo, a explicação do pote. Abre e fecha as categorias, e vem
// aberto quando o previsto passa do valor. Sem categoria, vira a linha
// compacta.
export function PoteDoMes(props: PoteDoMesProps) {
  if (!props.parte.categories.length) return <PoteVazio {...props} />
  return <PoteComCategorias {...props} />
}

function PoteComCategorias({
  parte,
  indice,
  regra,
  codigoDoModelo,
  potes,
  categorias,
  mes,
  editavel,
  onPlano,
  onMovida,
  onAbrirGasto,
  abertoDeInicio = false,
  destino,
  comDivisao = false,
  contasBancarias,
  poteComMaiorFolga,
  classesVigiadas = [],
  onAjustarRegra,
  onEditarDestino,
}: PoteDoMesProps) {
  const reduzido = useMovimentoReduzido()
  const idDoCorpo = useId()
  const passa = parte.excess !== null && paraCentavos(parte.excess) > 0
  const [aberto, setAberto] = useState(passa || abertoDeInicio)
  const [passavaAntes, setPassavaAntes] = useState(passa)
  const [mostrarZeradas, setMostrarZeradas] = useState(false)

  // PMES-26: o pote que passa a estourar depois de um ajuste se abre
  if (passa !== passavaAntes) {
    setPassavaAntes(passa)
    if (passa) setAberto(true)
  }

  const valor = parte.amount !== null ? paraCentavos(parte.amount) : 0
  const previsto = paraCentavos(parte.forecast_total)
  const razao = valor > 0 ? Math.min(previsto / valor, 1) : previsto > 0 ? 1 : 0
  // AD-069: o comprometido é parte do previsto e vem na frente da barra
  const comprometido = paraCentavos(parte.committed ?? "0")
  const razaoComprometida = valor > 0 ? Math.min(comprometido / valor, 1) : comprometido > 0 ? 1 : 0
  const nivel = Math.round(razao * 1000) / 10
  // PMES-30: o que já saiu e a barra só com gasto no mês
  const comGasto = parte.spent !== null && paraCentavos(parte.spent) > 0
  const contasVinculadas = contasDoPote(destino, parte.accounts)
  const corPote = passa ? "var(--az-warn)" : varDaParte(indice)

  const situacao = passa ? `passou ${formatarMoeda(parte.excess)}` : `sobrou ${parte.free === null ? "—" : formatarMoeda(parte.free)}`
  const rotulo = `${parte.name}: previsto ${formatarMoeda(parte.forecast_total)} de ${
    parte.amount === null ? "—" : formatarMoeda(parte.amount)
  }, ${situacao}`
  const mediaHistorica =
    parte.historical_average && paraCentavos(parte.historical_average) > 0 ? parte.historical_average : null
  const aderencia = mediaHistorica ? (parte.adherence_status ?? null) : null
  const diferencaAderencia =
    parte.adherence_delta !== null && parte.adherence_delta !== undefined
      ? Math.abs(paraCentavos(parte.adherence_delta))
      : null

  const ativas = parte.categories.filter(
    (c) => paraCentavos(c.forecast) > 0 || (c.spent !== null && paraCentavos(c.spent) > 0),
  )
  const zeradas = parte.categories.filter(
    (c) => paraCentavos(c.forecast) === 0 && (c.spent === null || paraCentavos(c.spent) === 0),
  )
  const temGrupoZerado = ativas.length > 0 && zeradas.length > 0
  const categoriasVisiveis = temGrupoZerado && !mostrarZeradas ? ativas : [...ativas, ...zeradas]
  const maiorCategoria = parte.categories.reduce<CategoriaDoPlanoDoMes | null>((maior, atual) => {
    if (!maior || paraCentavos(atual.forecast) > paraCentavos(maior.forecast)) return atual
    return maior
  }, null)

  const gastoCentavos = comGasto ? paraCentavos(parte.spent!) : 0
  const percentualUsado = previsto > 0 ? Math.round((gastoCentavos / previsto) * 100) : 0
  const acimaDoPrevisto = previsto > 0 && gastoCentavos > previsto
  const larguraGastoBarra = previsto > 0 ? Math.min(100, Math.round((gastoCentavos / previsto) * 100)) : 0
  const vigiadasNoPote = classesVigiadas.length
    ? parte.categories.filter((c) => {
        const classeId = idDaClasseDaCategoria(c)
        return Boolean(classeId && classesVigiadas.includes(classeId))
      })
    : []
  const totalVigiadoCentavos = vigiadasNoPote.reduce((soma, c) => soma + paraCentavos(c.forecast), 0)

  return (
    <section
      aria-label={parte.name}
      className="overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-fast hover:border-border-strong"
    >
      <div
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${corPote} 14%, transparent) 0%, color-mix(in srgb, ${corPote} 4%, transparent) 55%, transparent 100%)`,
        }}
      >
        <h3 className="m-0">
          <button
            type="button"
            aria-label={rotulo}
            aria-expanded={aberto}
            aria-controls={idDoCorpo}
            onClick={() => setAberto((a) => !a)}
            className="grid w-full cursor-pointer grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 text-left transition-colors duration-fast hover:bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[44px_minmax(0,1fr)_auto_20px] sm:gap-5"
          >
            <NivelDoPote indice={indice} nivel={nivel} passa={passa} />

            <span className="flex min-w-0 flex-col gap-2">
              <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span className="text-[16px] font-semibold leading-[22px]">{parte.name}</span>
                {regra && (
                  <span className="rounded-md border border-border-subtle bg-surface/80 px-1.5 py-0.5 font-mono text-[13px] text-fg-secondary tabular-nums">
                    {regra}
                  </span>
                )}
                {aderencia === "tight" && (
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium text-warn">
                    <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Média acima do pote
                  </span>
                )}
                {vigiadasNoPote.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-gold/12 px-1.5 py-0.5 text-[12px] font-medium text-fg tabular-nums">
                    <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {formatarMoeda(deCentavos(totalVigiadoCentavos))} vigiado
                  </span>
                )}
              </span>
              {/* A barra do previsto na cor do pote, com o comprometido na frente,
                  em cor cheia; muda por transform */}
              <span className="relative block h-2 overflow-hidden rounded-full bg-border-subtle">
                <span
                  data-barra-do-previsto=""
                  className={cn(
                    "absolute inset-0 block origin-left rounded-full",
                    passa ? "bg-warn" : corDaParte(indice),
                    comprometido > 0 && "opacity-45",
                    !reduzido && "transition-transform duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                  )}
                  style={{ transform: `scaleX(${razao})` }}
                />
                {comprometido > 0 && (
                  <span
                    data-barra-do-comprometido=""
                    className={cn(
                      "absolute inset-0 block origin-left rounded-full",
                      passa ? "bg-warn" : corDaParte(indice),
                      !reduzido && "transition-transform duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                    )}
                    style={{ transform: `scaleX(${razaoComprometida})` }}
                  />
                )}
              </span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-fg-secondary">
                {contasVinculadas.length > 0 && (
                  <LogosDasContas contas={contasVinculadas} contasBancarias={contasBancarias} tamanho="xs" />
                )}
                <span>
                  Previsto <span className="font-mono font-medium text-fg tabular-nums">{formatarMoeda(parte.forecast_total)}</span>
                </span>
                {comprometido > 0 && (
                  <span>
                    Comprometido{" "}
                    <span className="font-mono font-medium text-fg tabular-nums">{formatarMoeda(parte.committed)}</span>
                  </span>
                )}
                {comGasto && (
                  <span>
                    Já saiu <span className="font-mono font-medium text-fg tabular-nums">{formatarMoeda(parte.spent)}</span>
                  </span>
                )}
                <span>{quantidadeDeCategorias(parte.categories.length)}</span>
              </span>
            </span>

            <span className="flex flex-col items-end gap-1">
              <span className="font-mono text-[16px] font-medium leading-[22px] tabular-nums">
                {parte.amount === null ? "—" : formatarMoeda(parte.amount)}
              </span>
              {passa ? (
                // PMES-26 e PMES-34: fundo tingido e ícone, sem listra lateral
                <span
                  data-excesso=""
                  className="inline-flex items-center gap-1 rounded-md bg-warn/12 px-2 py-0.5 font-mono text-[14px] text-warn tabular-nums"
                >
                  <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
                  Passou {formatarMoeda(parte.excess)}
                </span>
              ) : (
                parte.free !== null && (
                  <span
                    className={cn(
                      "font-mono text-[14px] tabular-nums",
                      paraCentavos(parte.free) < 0 ? "text-outflow" : "text-inflow",
                    )}
                  >
                    Sobrou {formatarMoeda(parte.free)}
                  </span>
                )
              )}
            </span>

            <ChevronDown
              aria-hidden
              className={cn("hidden h-5 w-5 text-fg-secondary transition-transform duration-base sm:block", aberto && "rotate-180")}
            />
          </button>
        </h3>
      </div>

      <AnimatePresence initial={false}>
        {aberto && (
          <motion.div
            key="categorias"
            id={idDoCorpo}
            initial={reduzido ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduzido ? undefined : { opacity: 0, y: -6, transition: { duration: 0.12, ease: "easeIn" } }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="border-t border-border-subtle px-5 pb-4 pt-3.5 sm:pl-[84px]"
          >
            {/* Bloco A: Resumo contextual do pote (contas, regra, média e progresso real) */}
            <div className="mb-4 space-y-2.5 rounded-xl bg-surface/70 p-3.5">
              {(parte.accounts_split?.length ?? 0) > 1 ? (
                <div className="flex items-start gap-2.5">
                  <LogosDasContas contas={contasVinculadas} contasBancarias={contasBancarias} tamanho="sm" />
                  <div className="min-w-0 flex-1">
                    <DivisaoNasContas parte={parte} />
                  </div>
                </div>
              ) : contasVinculadas.length > 0 ? (
                <div className="flex items-start gap-2.5">
                  <LogosDasContas contas={contasVinculadas} contasBancarias={contasBancarias} tamanho="sm" />
                  <div className="min-w-0 flex-1">
                    <ContasDoPote nome={parte.name} destino={destino} contas={parte.accounts} />
                  </div>
                </div>
              ) : (
                <ContasDoPote nome={parte.name} destino={destino} contas={parte.accounts} />
              )}

              <JaTransferido parte={parte} comDivisao={comDivisao} />
              <LinhaDaExplicacao nome={parte.name} codigoDoModelo={codigoDoModelo} />

              {editavel && (onAjustarRegra || onEditarDestino) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {onAjustarRegra && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onAjustarRegra(parte.id)}
                      className="h-8 cursor-pointer gap-1.5 rounded-lg border-border bg-card px-3 text-[12.5px] font-medium text-foreground shadow-xs transition-colors hover:border-gold-line/50 hover:bg-gold/10 hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Ajustar % ou valor
                    </Button>
                  )}
                  {onEditarDestino && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onEditarDestino(parte.id)}
                      className="h-8 cursor-pointer gap-1.5 rounded-lg border-border bg-card px-3 text-[12.5px] font-medium text-foreground shadow-xs transition-colors hover:border-gold-line/50 hover:bg-gold/10 hover:text-foreground"
                    >
                      <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                      Editar destino
                    </Button>
                  )}
                </div>
              )}

              {mediaHistorica && aderencia && (
                <p className="text-[13px] text-fg-secondary tabular-nums">
                  Média de 3 meses:{" "}
                  <span className="font-mono font-medium text-fg">{formatarMoeda(mediaHistorica)}</span>{" "}
                  {aderencia === "aligned" && "(dentro do pote)"}
                  {aderencia === "tight" && diferencaAderencia !== null && diferencaAderencia > 0 && (
                    <span className="font-medium text-warn">
                      ({formatarMoeda(deCentavos(diferencaAderencia))} acima deste pote)
                    </span>
                  )}
                  {aderencia === "slack" && diferencaAderencia !== null && diferencaAderencia > 0 && (
                    <span className="font-medium text-info">
                      (costuma sobrar {formatarMoeda(deCentavos(diferencaAderencia))})
                    </span>
                  )}
                </p>
              )}

              {comGasto && previsto > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
                    <span className="text-fg-secondary">Gasto no mês</span>
                    <span className="font-mono tabular-nums">
                      <span className={cn("font-medium", acimaDoPrevisto ? "text-warn" : "text-fg")}>
                        {formatarMoeda(parte.spent!)}
                      </span>{" "}
                      <span className="text-fg-secondary">de {formatarMoeda(parte.forecast_total)} previsto</span>{" "}
                      <span className={cn("font-medium", acimaDoPrevisto ? "text-warn" : "text-fg-secondary")}>
                        {acimaDoPrevisto ? `(${percentualUsado - 100}% acima)` : `(${percentualUsado}% usado)`}
                      </span>
                    </span>
                  </div>
                  <div
                    role="img"
                    aria-label={`Já saiu do previsto: ${formatarMoeda(parte.spent!)} de ${formatarMoeda(parte.forecast_total)}, ${
                      acimaDoPrevisto ? `${percentualUsado - 100}% acima do limite` : `${percentualUsado}% usado`
                    }`}
                    className="h-2 w-full overflow-hidden rounded-full bg-border-subtle"
                  >
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        acimaDoPrevisto ? "bg-warn" : corDaParte(indice),
                      )}
                      style={{ width: `${larguraGastoBarra}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Bloco B: Ajuda contextual do Zimi quando o pote passa do teto */}
            {passa && (
              <div className="mb-4 flex items-center gap-3 rounded-xl bg-warn/8 px-3.5 py-2.5">
                <div className="shrink-0">
                  <Zimi estado="desvio" tamanho={36} ignorarPreferencia />
                </div>
                <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-foreground">
                  Passou <span className="font-mono font-semibold text-warn">{formatarMoeda(parte.excess)}</span> aqui.{" "}
                  {maiorCategoria && paraCentavos(maiorCategoria.forecast) > 0
                    ? `Tente baixar o limite de ${maiorCategoria.category_name}`
                    : "Reduza o limite de uma categoria"}
                  {poteComMaiorFolga && poteComMaiorFolga.id !== parte.id
                    ? `, ou mova uma categoria para ${poteComMaiorFolga.name} (folga de ${formatarMoeda(poteComMaiorFolga.free)}).`
                    : " ou mova uma categoria para outro pote."}
                </p>
              </div>
            )}

            {/* Bloco C: Cabeçalho de coluna + lista de categorias (zeradas recolhidas) */}
            <div className="flex items-center justify-between px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Categoria</span>
              <span className="pr-11">Limite do mês</span>
            </div>

            <ul aria-label={`Categorias de ${parte.name}`} className="divide-y divide-border-subtle">
              {categoriasVisiveis.map((categoria) => (
                <CategoriaDoPlano
                  key={categoria.category}
                  categoria={categoria}
                  potes={potes}
                  mes={mes}
                  editavel={editavel}
                  onPlano={onPlano}
                  onMovida={onMovida}
                  onAbrirGasto={onAbrirGasto}
                  contas={parte.accounts}
                  contasBancarias={contasBancarias}
                  classesVigiadas={classesVigiadas}
                />
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {temGrupoZerado ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setMostrarZeradas((m) => !m)}
                  className="h-9 px-2.5 text-[13px] text-fg-secondary hover:text-foreground"
                >
                  {mostrarZeradas
                    ? "Ocultar sem limite definido"
                    : `+ Mostrar ${zeradas.length} sem limite definido (R$ 0,00)`}
                </Button>
              ) : (
                <span />
              )}
              {editavel && (
                <AdicionarCategorias parte={parte} categorias={categorias} mes={mes} onPlano={onPlano} onMovida={onMovida} />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
