"use client"

import { useId, useState } from "react"
import { format } from "date-fns"
import { AlertTriangle, CalendarClock, ChevronDown, Info, Landmark, Repeat } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { ContasNaSoma } from "@/components/salario/ContasNaSoma"
import { useMovimentoReduzido } from "@/hooks/use-midia"
import { lerData, nomeDoMes } from "@/lib/datas"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type {
  ComprometidoDoMes as Comprometido,
  ItemDoComprometido,
  MesDoPlano,
  PlanoDoMes,
  SituacaoDoComprometido,
} from "@/types/salario"

interface ComprometidoDoMesProps {
  comprometido: Comprometido
  // O salário do mês; nulo sem entradas nem valor esperado
  total: string | null
  mes: MesDoPlano
  editavel: boolean
  onPlano: (plano: PlanoDoMes) => void
}

// AD-069: o texto e a cor de cada situação, sempre com texto além da cor
const SITUACOES: Record<SituacaoDoComprometido, { texto: string; classe: string }> = {
  paid: { texto: "Pago", classe: "bg-elevated text-fg-secondary" },
  pending: { texto: "A pagar", classe: "bg-outflow/10 text-outflow" },
  expected: { texto: "Vai repetir", classe: "bg-info/10 text-info" },
  late: { texto: "Atrasado", classe: "bg-warn/12 text-warn" },
}

const quantidadeDeGastos = (n: number) => `${n} ${n === 1 ? "gasto" : "gastos"}`

// AD-069: o dinheiro comprometido do mês, acima das etapas da Partilha. O
// salário, o comprometido (a pagar, que se repete e já pago) e o não
// comprometido (o "Livre" do plano desconta o previsto inteiro), com a barra
// do salário; o aviso dos atrasados e do que está fora dos potes; e, aberta,
// a linha do tempo do mês com "Não repete mais" em cada gasto que se repete.
// AD-070: "Somar o dinheiro em conta" acrescenta o dinheiro das contas
// marcadas, sem o salário que caiu nelas, e o não comprometido passa a
// contar com ele; as contas se escolhem numa janela, e o resumo só diz
// "N de M contas".
export function ComprometidoDoMes({ comprometido, total, mes, editavel, onPlano }: ComprometidoDoMesProps) {
  const reduzido = useMovimentoReduzido()
  const idDaLista = useId()
  const [aberto, setAberto] = useState(false)
  const [marcando, setMarcando] = useState<string | null>(null)
  const [contasAbertas, setContasAbertas] = useState(false)
  const [salvandoContas, setSalvandoContas] = useState(false)
  const idDoInterruptor = useId()
  const nome = nomeDoMes(mes.month)
  const itens = comprometido.items
  if (!itens.length) return null

  const emConta = comprometido.accounts
  const comContas = emConta?.show === true
  const salario = total !== null ? paraCentavos(total) : 0
  // AD-070: com as contas, o não comprometido conta com o dinheiro delas
  const naoComprometido = comContas ? emConta.free : comprometido.free
  const livre = naoComprometido !== null ? paraCentavos(naoComprometido) : null
  // A barra é sobre o salário (e o dinheiro em conta); sem nada, sobre o comprometido
  const base = Math.max(
    salario + (comContas ? Math.max(paraCentavos(emConta.balance_without_salary), 0) : 0),
    paraCentavos(comprometido.total),
    1,
  )
  const segmentos = [
    // Com as contas, o já pago já saiu delas e não ocupa a barra
    {
      chave: "pago",
      valor: comContas ? 0 : paraCentavos(comprometido.paid),
      classe: "bg-fg-muted",
    },
    {
      chave: "a-pagar",
      valor: paraCentavos(comprometido.to_pay),
      classe: "bg-outflow",
    },
    {
      chave: "repete",
      valor: paraCentavos(comprometido.repeats),
      classe: "bg-outflow/45",
    },
  ]

  async function escolherContas(mostrar: boolean, contas?: string[]) {
    setSalvandoContas(true)
    try {
      onPlano(
        await salarioService.escolherContas(mes, {
          show: mostrar,
          accounts: contas,
        }),
      )
      if (contas) setContasAbertas(false)
    } catch (erro) {
      tratarErro(erro, {
        mensagemPadrao: "Não foi possível salvar as contas. Tente de novo.",
      })
    } finally {
      setSalvandoContas(false)
    }
  }

  async function marcar(item: ItemDoComprometido, repete: boolean) {
    if (!item.key || !item.category) return
    setMarcando(item.key)
    try {
      onPlano(
        await salarioService.marcarRepeticao(mes, {
          key: item.key,
          category: item.category,
          repeats: repete,
        }),
      )
      if (!repete) {
        toast.success(`"${item.description}" não repete mais.`, {
          action: { label: "Desfazer", onClick: () => void marcar(item, true) },
        })
      }
    } catch (erro) {
      tratarErro(erro, {
        mensagemPadrao: "Não foi possível salvar. Tente de novo.",
      })
    } finally {
      setMarcando(null)
    }
  }

  return (
    <section
      aria-label={`Comprometido de ${nome}`}
      className="space-y-5 rounded-xl border border-border-subtle bg-surface p-5 sm:p-6"
    >
      <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-4", comContas ? "lg:grid-cols-4" : "sm:grid-cols-3")}>
        <div className="space-y-1">
          <dt className="text-[14px] font-medium text-fg-secondary">Salário de {nome}</dt>
          <dd className="value-l tabular-nums">{total !== null ? formatarMoeda(total) : "—"}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-[14px] font-medium text-fg-secondary">Já comprometido</dt>
          <dd className="value-l text-outflow tabular-nums">{formatarMoeda(comprometido.total)}</dd>
        </div>
        {comContas && (
          <div className="space-y-1">
            <dt className="text-[14px] font-medium text-fg-secondary">Em conta, fora o salário</dt>
            <dd className="value-l tabular-nums">{formatarMoeda(emConta.balance_without_salary)}</dd>
            <dd>
              <Button
                variant="ghost"
                className="-ml-2 h-8 px-2 text-[13px] text-fg-secondary"
                onClick={() => setContasAbertas(true)}
              >
                <Landmark aria-hidden /> {emConta.included_count} de {emConta.items.length} contas
              </Button>
            </dd>
          </div>
        )}
        <div className={cn("space-y-1", !comContas && "col-span-2 sm:col-span-1")}>
          <dt className="text-[14px] font-medium text-fg-secondary">Não comprometido</dt>
          <dd className={cn("value-l tabular-nums", livre !== null && (livre < 0 ? "text-outflow" : "text-inflow"))}>
            {naoComprometido !== null ? formatarMoeda(naoComprometido) : "—"}
          </dd>
          {comContas && <dd className="text-[13px] text-fg-secondary">Salário + em conta − o que ainda vai sair</dd>}
        </div>
      </dl>

      <div className="space-y-2">
        {/* A barra do salário: pago, a pagar e o que se repete; o resto é o livre */}
        <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-inflow/20">
          {segmentos.map((s) =>
            s.valor > 0 ? (
              <span
                key={s.chave}
                data-segmento={s.chave}
                className={cn("h-full", s.classe, !reduzido && "transition-[flex-basis] duration-base")}
                style={{ flexBasis: `${(s.valor / base) * 100}%` }}
              />
            ) : null,
          )}
        </div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-fg-secondary">
          <Legenda classe="bg-outflow" texto="A pagar" valor={comprometido.to_pay} />
          <Legenda classe="bg-outflow/45" texto="Se repetem" valor={comprometido.repeats} />
          {!comContas && paraCentavos(comprometido.paid) > 0 && (
            <Legenda classe="bg-fg-muted" texto="Já pago" valor={comprometido.paid} />
          )}
          {naoComprometido !== null && (
            <Legenda classe="bg-inflow/20" texto="Não comprometido" valor={naoComprometido} />
          )}
        </p>
      </div>

      {(comprometido.late_count > 0 || paraCentavos(comprometido.outside) > 0) && (
        <div className="space-y-2">
          {comprometido.late_count > 0 && (
            <p role="note" className="flex items-start gap-2 rounded-md bg-warn/12 px-4 py-3 text-[14px] text-fg">
              <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              {quantidadeDeGastos(comprometido.late_count)} com a data passada e ainda não{" "}
              {comprometido.late_count === 1 ? "pago" : "pagos"}.
            </p>
          )}
          {paraCentavos(comprometido.outside) > 0 && (
            <p role="note" className="flex items-start gap-2 rounded-md bg-info/10 px-4 py-3 text-[14px] text-fg">
              <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-info" />
              <span>
                <span className="font-mono font-medium tabular-nums">{formatarMoeda(comprometido.outside)}</span> estão
                em categorias fora dos potes ou sem categoria. Esse dinheiro também sai do salário.
              </span>
            </p>
          )}
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <Button
            variant="ghost"
            className="-ml-3 h-10 px-3 text-[14px]"
            aria-expanded={aberto}
            aria-controls={idDaLista}
            onClick={() => setAberto((a) => !a)}
          >
            <CalendarClock aria-hidden />
            {aberto ? "Esconder" : "Ver"} os {quantidadeDeGastos(itens.length)} de {nome}
            <ChevronDown aria-hidden className={cn("transition-transform duration-base", aberto && "rotate-180")} />
          </Button>
          {emConta && (
            <span className="flex items-center gap-3">
              <Switch
                id={idDoInterruptor}
                checked={comContas}
                disabled={salvandoContas}
                onCheckedChange={(ligado) => void escolherContas(ligado)}
              />
              <label htmlFor={idDoInterruptor} className="cursor-pointer text-[14px]">
                Somar o dinheiro em conta
              </label>
            </span>
          )}
        </div>

        {aberto && (
          <ol
            id={idDaLista}
            aria-label={`Gastos comprometidos de ${nome}`}
            className="mt-2 divide-y divide-border-subtle border-y border-border-subtle"
          >
            {itens.map((item) => (
              <LinhaDoGasto
                key={item.id ?? `${item.key}-${item.category}`}
                item={item}
                editavel={editavel}
                ocupado={marcando !== null}
                onNaoRepete={() => void marcar(item, false)}
              />
            ))}
          </ol>
        )}
      </div>

      {emConta && (
        <ContasNaSoma
          aberta={contasAbertas}
          onOpenChange={setContasAbertas}
          contas={emConta.items}
          salvando={salvandoContas}
          onSalvar={(marcadas) => void escolherContas(true, marcadas)}
        />
      )}
    </section>
  )
}

function Legenda({ classe, texto, valor }: { classe: string; texto: string; valor: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={cn("h-2 w-2 rounded-full", classe)} />
      {texto} <span className="font-mono font-medium text-fg tabular-nums">{formatarMoeda(valor)}</span>
    </span>
  )
}

function LinhaDoGasto({
  item,
  editavel,
  ocupado,
  onNaoRepete,
}: {
  item: ItemDoComprometido
  editavel: boolean
  ocupado: boolean
  onNaoRepete: () => void
}) {
  const situacao = SITUACOES[item.status]
  const repete = item.origin === "repeat"
  const onde = [item.category_name ?? "Sem categoria", item.part?.name ?? "Fora dos potes"].join(" · ")
  return (
    <li
      aria-label={item.description}
      className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 py-3"
    >
      <span className="font-mono text-[14px] text-fg-muted tabular-nums">
        {repete && <span className="sr-only">por volta de </span>}
        {format(lerData(item.date), repete ? "~dd/MM" : "dd/MM")}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[15px] font-semibold leading-[22px] [overflow-wrap:anywhere]">{item.description}</span>
          <span className={cn("rounded-md px-1.5 py-0.5 text-[12px] font-medium", situacao.classe)}>
            {situacao.texto}
          </span>
        </span>
        <span className="text-[14px] text-fg-secondary">{onde}</span>
        {repete && editavel && item.key && item.category && (
          <span>
            <Button
              variant="ghost"
              className="-ml-2 h-8 px-2 text-[13px] text-fg-secondary"
              disabled={ocupado}
              onClick={onNaoRepete}
            >
              <Repeat aria-hidden /> Não repete mais
            </Button>
          </span>
        )}
      </span>
      <span
        className={cn(
          "justify-self-end font-mono text-[15px] font-medium tabular-nums",
          item.status === "paid" ? "text-fg-secondary" : "text-outflow",
        )}
      >
        {formatarMoeda(item.amount)}
      </span>
    </li>
  )
}
