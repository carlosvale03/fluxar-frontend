"use client"

import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { format } from "date-fns"
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, Landmark, Lock, LockOpen, Plus, Save, Shuffle, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { BarraDaDivisao, PontoDaCor, corDaParte } from "@/components/salario/BarraDaDivisao"
import { FICA_NA_CONTA_DA_ENTRADA } from "@/components/salario/ContasDoPote"
import { SobreAParte } from "@/components/salario/SobreOModelo"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { MoneyInput } from "@/components/ui/money-input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { lerData } from "@/lib/datas"
import { deCentavos, formatarMoeda, lerValorDigitado, maiorQueZero, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import {
  baseDaPrevia,
  montarBarra,
  percentualParaCampo,
  porcentagemNoHistorico,
  repartirPercentual,
  textoDaBase,
  textoDoPercentual,
} from "@/lib/salario"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import { AccountType, type Account } from "@/types/accounts"
import type { Goal } from "@/types/goals"
import type {
  ContaDoPote,
  ParteEnviada,
  PlanoDoSalario,
  ReferenciaDaParte,
  ReferenciasDoSalario,
  RegraDaParte,
  TipoDeDestino,
} from "@/types/salario"

// Uma parte como chega ao editor: do plano salvo ou de um modelo
export interface ParteInicial {
  // AD-059: só as partes do plano salvo têm id
  id?: string
  name: string
  rule_type: RegraDaParte
  value: string
  destination_type: TipoDeDestino | null
  account?: string | null
  goal?: string | null
  destination_name?: string | null
  // AD-066: as contas do pote e as contas a mais (sem a primeira)
  accounts?: ContaDoPote[]
  extra_accounts?: string[]
  reference: ReferenciaDaParte
  goal_monthly_needed?: string | null
  goal_target_date?: string | null
}

interface Rascunho {
  chave: string
  name: string
  rule_type: RegraDaParte
  // Percentual: o texto do campo ("33,33"); valor fixo: o texto da API ("1234.56")
  valor: string
  // "SALARY_ACCOUNT", "ACCOUNT:<id>", "GOAL:<id>" ou "" (sem destino)
  destino: string
  // AD-066: as contas que também guardam o dinheiro do pote, além da primeira
  extras: string[]
  reference: ReferenciaDaParte
  inicial: ParteInicial | null
}

type ErrosDaParte = Partial<Record<"name" | "value" | "destination" | "extras", string>>

const CONTA_DO_SALARIO = "SALARY_ACCOUNT"
let proximaChave = 0
const novaChave = () => `parte-${++proximaChave}`

function destinoDaParte(parte: ParteInicial): string {
  if (parte.destination_type === "SALARY_ACCOUNT") return CONTA_DO_SALARIO
  if (parte.destination_type === "ACCOUNT" && parte.account) return `ACCOUNT:${parte.account}`
  if (parte.destination_type === "GOAL" && parte.goal) return `GOAL:${parte.goal}`
  return ""
}

function rascunhoDe(parte: ParteInicial): Rascunho {
  return {
    chave: novaChave(),
    name: parte.name,
    rule_type: parte.rule_type,
    valor: parte.rule_type === "PERCENT" ? percentualParaCampo(parte.value) : parte.value,
    destino: destinoDaParte(parte),
    extras: parte.extra_accounts ?? (parte.accounts ?? []).filter((c) => !c.primary).map((c) => c.id),
    reference: parte.reference,
    inicial: parte,
  }
}

// O que conta como mudança no editor, para pedir confirmação ao trocar de modelo
const assinatura = (partes: Rascunho[]) =>
  JSON.stringify(partes.map((p) => [p.name, p.rule_type, p.valor, p.destino, p.extras]))

function destinoEnviado(destino: string): Pick<ParteEnviada, "destination_type" | "account" | "goal"> {
  if (destino === CONTA_DO_SALARIO) return { destination_type: "SALARY_ACCOUNT", account: null, goal: null }
  if (destino.startsWith("ACCOUNT:")) return { destination_type: "ACCOUNT", account: destino.slice(8), goal: null }
  if (destino.startsWith("GOAL:")) return { destination_type: "GOAL", account: null, goal: destino.slice(5) }
  return { destination_type: null, account: null, goal: null }
}

// AD-066: as contas a mais só valem no pote com destino em conta, sem repetir a primeira
function extrasEnviadas(parte: Rascunho): string[] {
  if (!parte.destino.startsWith("ACCOUNT:")) return []
  const primeira = parte.destino.slice(8)
  return parte.extras.filter((id) => id !== primeira)
}

// O valor da parte para a API, ou null quando o campo não tem um valor
function valorEnviado(parte: Rascunho): string | null {
  if (parte.rule_type === "PERCENT") return lerValorDigitado(parte.valor)
  return parte.valor ? parte.valor : null
}

// O percentual da parte em centésimos de ponto (5000 = 50%); vazio vale zero
function centesimosDe(parte: Rascunho): number {
  const valor = lerValorDigitado(parte.valor)
  return valor === null ? 0 : paraCentavos(valor)
}

interface EdicaoDoPercentual {
  chave: string
  // Soma das outras partes travadas
  travadas: number
  // As outras partes não travadas e preenchidas, com o percentual de antes da edição
  livres: { chave: string; centesimos: number }[]
}

// O erro do valor da parte antes de salvar, ou undefined. O backend recusa
// percentual zerado e valor fixo abaixo de um centavo (SALARIO-08, SALARIO-09)
function erroDoValor(parte: Rascunho): string | undefined {
  const valor = valorEnviado(parte)
  if (valor === null) return "Informe um valor."
  if (parte.rule_type === "PERCENT" && !(paraCentavos(valor) > 0)) return "O percentual precisa ser maior que zero."
  if (parte.rule_type === "FIXED" && !(paraCentavos(valor) >= 1)) return "O valor precisa ser de pelo menos R$ 0,01."
  return undefined
}

// SALARIO-55: quanto a meta pede por mês para chegar na data
// SALARIO-05: os destinos agrupados por tipo de conta, nesta ordem
const GRUPOS_DE_CONTAS: { tipo: AccountType; rotulo: string }[] = [
  { tipo: AccountType.CHECKING, rotulo: "Contas correntes" },
  { tipo: AccountType.SAVINGS, rotulo: "Poupanças" },
  { tipo: AccountType.WALLET, rotulo: "Carteiras" },
  { tipo: AccountType.VOUCHER, rotulo: "Vales / Benefícios" },
  { tipo: AccountType.INVESTMENT, rotulo: "Investimentos" },
  { tipo: AccountType.PIGGY_BANK, rotulo: "Cofrinhos" },
]

// Por nome, em português, sem diferenciar acento nem maiúscula
function porNome<T extends { name: string }>(a: T, b: T): number {
  return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" })
}

function pedidoDaMeta(parte: Rascunho, metas: Goal[]): { mensal: string; data: string } | null {
  if (!parte.destino.startsWith("GOAL:")) return null
  const id = parte.destino.slice(5)
  const inicial = parte.inicial
  if (inicial && inicial.goal === id && inicial.goal_monthly_needed && inicial.goal_target_date) {
    return { mensal: inicial.goal_monthly_needed, data: inicial.goal_target_date }
  }
  const meta = metas.find((m) => m.id === id)
  if (meta?.target_date && meta.suggested_monthly_saving && maiorQueZero(meta.suggested_monthly_saving)) {
    return { mensal: meta.suggested_monthly_saving, data: meta.target_date }
  }
  return null
}

// AD-066: as contas que também guardam o dinheiro do pote, além da primeira,
// que recebe as transferências. Lista de contas ativas com caixa de marcar,
// sem a primeira, aberta por um botão com quantas estão marcadas
function ContasAMais({
  rotulo,
  chave,
  primeira,
  grupos,
  marcadas,
  aberta,
  onAlternar,
  onMarcar,
}: {
  rotulo: string
  chave: string
  primeira: string
  grupos: { rotulo: string; contas: Account[] }[]
  marcadas: string[]
  aberta: boolean
  onAlternar: () => void
  onMarcar: (id: string, marcar: boolean) => void
}) {
  const contas = grupos.flatMap((g) => g.contas).filter((c) => c.id !== primeira)
  const quantas = marcadas.filter((id) => contas.some((c) => c.id === id)).length
  const idDaLista = `contas-a-mais-${chave}`
  if (!contas.length) return null
  return (
    <div className="pl-[18px] pr-12">
      <Button
        type="button"
        variant="ghost"
        className="-ml-2 h-10 gap-1.5 px-2 text-[14px] font-medium text-fg-secondary"
        aria-expanded={aberta}
        aria-controls={idDaLista}
        aria-label={`Outras contas de ${rotulo}`}
        onClick={onAlternar}
      >
        {quantas ? `Também guarda em ${quantas} ${quantas === 1 ? "conta" : "contas"}` : "Outras contas do pote"}
        <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform duration-fast", aberta && "rotate-180")} />
      </Button>
      {aberta && (
        <fieldset id={idDaLista} className="mt-1 rounded-md bg-elevated p-2">
          <legend className="sr-only">Contas que também guardam {rotulo}</legend>
          <p className="px-2 pb-1 text-[13px] text-fg-secondary">
            A primeira conta recebe as transferências. Marque as que também guardam o dinheiro deste pote.
          </p>
          <ul className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {contas.map((conta) => {
              const id = `${idDaLista}-${conta.id}`
              return (
                <li key={conta.id}>
                  <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] hover:bg-surface">
                    <Checkbox
                      id={id}
                      checked={marcadas.includes(conta.id)}
                      onCheckedChange={(marcar) => onMarcar(conta.id, marcar === true)}
                    />
                    <span className="min-w-0 truncate">{conta.name}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </fieldset>
      )}
    </div>
  )
}

interface EditorDoPlanoProps {
  partesIniciais: ParteInicial[]
  contas: Account[]
  metas: Goal[]
  referencias: ReferenciasDoSalario | null
  // O salário do mês na tela, base das prévias; sem ele, a média
  salarioDoMes?: { month: number; amount: string } | null
  onSalvo: (plano: PlanoDoSalario) => void
  onTrocarModelo: () => void
  // Com plano salvo: volta ao plano como estava
  onCancelar?: () => void
  // Posição da parte cujo destino recebe o foco ao abrir
  focarDestino?: number | null
  // O modelo de onde as partes vieram, para explicar as partes com o sentido dele
  codigoDoModelo?: string | null
  temDivisoesAtivas?: boolean
  onContaCriada?: () => Promise<void> | void
  // No Essencial (partilha_completa = false), só os destinos do 50/30/20 são editáveis
  somenteDestinos?: boolean
}

export function EditorDoPlano({
  partesIniciais,
  contas,
  metas,
  referencias,
  salarioDoMes = null,
  onSalvo,
  onTrocarModelo,
  onCancelar,
  focarDestino = null,
  codigoDoModelo = null,
  temDivisoesAtivas = false,
  onContaCriada,
  somenteDestinos = false,
}: EditorDoPlanoProps) {
  const [partes, setPartes] = useState<Rascunho[]>(() => partesIniciais.map(rascunhoDe))
  const [assinaturaInicial] = useState(() => assinatura(partesIniciais.map(rascunhoDe)))
  const [erros, setErros] = useState<Record<string, ErrosDaParte>>({})
  const [salvando, setSalvando] = useState(false)
  const [confirmarTroca, setConfirmarTroca] = useState(false)
  const [novaContaAberta, setNovaContaAberta] = useState(false)
  const listaDePartes = useRef<HTMLOListElement>(null)
  // SALARIO-59: partes percentuais travadas, fora dos ajustes
  const [travadas, setTravadas] = useState<Set<string>>(() => new Set())
  // AD-066: os potes com a lista de contas a mais aberta; abre já nos que têm alguma
  const [extrasAbertas, setExtrasAbertas] = useState<Set<string>>(
    () => new Set(partes.filter((p) => extrasEnviadas(p).length > 0).map((p) => p.chave)),
  )
  // SALARIO-58: a edição de percentual em curso, com as partes como estavam
  // quando ela começou; recomeça ao sair do campo ou mudar outra coisa
  const edicao = useRef<EdicaoDoPercentual | null>(null)

  // Vindo de "Escolher para onde vai" no resumo: o foco vai ao destino da parte
  useEffect(() => {
    if (focarDestino === null || focarDestino === undefined) return
    const alvo = listaDePartes.current?.querySelector<HTMLElement>(`[data-destino="${focarDestino}"]`)
    alvo?.scrollIntoView?.({ block: "center" })
    alvo?.focus()
  }, [focarDestino])

  // SALARIO-05: qualquer conta ativa, cofrinhos inclusive, e as metas ativas
  const contasDeDestino = useMemo(() => contas.filter((c) => c.is_active), [contas])
  // SALARIO-76: o cofrinho de uma meta ativa aparece só como a meta, que o
  // backend usaria no lugar dele; e a meta com o cofrinho inativo não recebe
  const cofrinhosDeMetas = useMemo(
    () => new Set(metas.filter((m) => m.is_active !== false).map((m) => m.account)),
    [metas],
  )
  const gruposDeDestino = useMemo(
    () =>
      GRUPOS_DE_CONTAS.map(({ tipo, rotulo }) => ({
        rotulo,
        contas: contasDeDestino
          .filter((c) => c.type === tipo && !(tipo === AccountType.PIGGY_BANK && cofrinhosDeMetas.has(c.id)))
          .sort(porNome),
      })).filter((grupo) => grupo.contas.length > 0),
    [contasDeDestino, cofrinhosDeMetas],
  )
  const metasDeDestino = useMemo(
    () => metas.filter((m) => m.is_active !== false && contasDeDestino.some((c) => c.id === m.account)).sort(porNome),
    [metas, contasDeDestino],
  )
  // O cofrinho de cada meta, pelo nome da conta, quando a conta está na lista
  const cofrinhoDaMeta = (meta: Goal) => contas.find((c) => c.id === meta.account)?.name

  const baseDaBarra = baseDaPrevia(null, salarioDoMes?.amount, referencias?.history.salary_average)
  const base = baseDaBarra?.centavos ?? null
  const barra = montarBarra(
    partes.map((p) => ({ nome: p.name.trim(), regra: p.rule_type, valor: valorEnviado(p) })),
    base,
  )
  const acimaDe100 = barra.somaDosPercentuais > 10000
  const temFixas = partes.some((p) => p.rule_type === "FIXED")
  const alterado = assinatura(partes) !== assinaturaInicial

  const limparErros = (chave: string) =>
    setErros((atuais) => {
      if (!atuais[chave]) return atuais
      const { [chave]: _removido, ...resto } = atuais
      void _removido
      return resto
    })

  const alterar = (chave: string, mudanca: Partial<Rascunho>) => {
    edicao.current = null
    setPartes((atuais) => atuais.map((p) => (p.chave === chave ? { ...p, ...mudanca } : p)))
    limparErros(chave)
  }

  // SALARIO-58 e SALARIO-59: ao mudar o percentual de uma parte, as outras
  // partes percentuais não travadas e preenchidas são ajustadas na proporção
  // de cada uma, para a soma dos percentuais dar 100%; assim, depois de
  // remover uma parte, a próxima edição volta a somar 100%. A proporção vem
  // das partes como estavam quando a edição começou, para os ajustes de cada
  // tecla não se acumularem; o campo editado nunca é mudado. Com o campo
  // vazio, nada é ajustado; com todas as outras travadas, a soma pode passar
  // de 100%, e o aviso aparece.
  const mudarPercentual = (chave: string, texto: string) => {
    if (travadas.has(chave)) return
    let atual = edicao.current
    if (!atual || atual.chave !== chave) {
      const outras = partes.filter((p) => p.rule_type === "PERCENT" && p.chave !== chave)
      atual = {
        chave,
        travadas: outras.filter((p) => travadas.has(p.chave)).reduce((soma, p) => soma + centesimosDe(p), 0),
        livres: outras
          .filter((p) => !travadas.has(p.chave) && lerValorDigitado(p.valor) !== null)
          .map((p) => ({ chave: p.chave, centesimos: centesimosDe(p) })),
      }
      edicao.current = atual
    }
    const novos: Record<string, string> = { [chave]: texto }
    const valor = lerValorDigitado(texto)
    if (valor !== null && atual.livres.length > 0) {
      const repartidos = repartirPercentual(
        atual.livres.map((p) => p.centesimos),
        10000 - paraCentavos(valor) - atual.travadas,
      )
      atual.livres.forEach((p, i) => (novos[p.chave] = percentualParaCampo(deCentavos(repartidos[i]))))
    }
    setPartes((atuais) => atuais.map((p) => (p.chave in novos ? { ...p, valor: novos[p.chave] } : p)))
    limparErros(chave)
  }

  // SALARIO-59: a trava só existe na tela; não vai para o plano. Ela sai
  // quando a parte deixa de ser percentual ou é removida
  const soltarTrava = (chave: string) =>
    setTravadas((atuais) => {
      if (!atuais.has(chave)) return atuais
      const novas = new Set(atuais)
      novas.delete(chave)
      return novas
    })

  const alternarTrava = (chave: string) => {
    edicao.current = null
    setTravadas((atuais) => {
      const novas = new Set(atuais)
      if (novas.has(chave)) novas.delete(chave)
      else novas.add(chave)
      return novas
    })
  }

  // SALARIO-07: a ordem define quais partes são atendidas primeiro
  const mover = (indice: number, direcao: -1 | 1) => {
    edicao.current = null
    setPartes((atuais) => {
      const destino = indice + direcao
      if (destino < 0 || destino >= atuais.length) return atuais
      const novas = [...atuais]
      ;[novas[indice], novas[destino]] = [novas[destino], novas[indice]]
      return novas
    })
  }

  const remover = (chave: string) => {
    edicao.current = null
    setPartes((atuais) => atuais.filter((p) => p.chave !== chave))
    soltarTrava(chave)
    limparErros(chave)
  }

  const trocarRegra = (chave: string, regra: RegraDaParte) => {
    alterar(chave, { rule_type: regra, valor: "" })
    soltarTrava(chave)
  }

  // A parte nova é percentual, com o que falta para os percentuais darem 100%
  // (vazia quando não falta nada), e o foco vai para o nome dela
  const adicionar = () => {
    edicao.current = null
    const chave = novaChave()
    const falta = 10000 - barra.somaDosPercentuais
    const valor = falta > 0 ? percentualParaCampo(deCentavos(falta)) : ""
    flushSync(() =>
      setPartes((atuais) => [
        ...atuais,
        { chave, name: "", rule_type: "PERCENT", valor, destino: "", extras: [], reference: "", inicial: null },
      ]),
    )
    document.getElementById(`nome-da-${chave}`)?.focus()
  }

  // Trocar de modelo descarta as mudanças ou desvincula divisões ativas: pede confirmação
  const pedirTroca = () => (alterado || temDivisoesAtivas ? setConfirmarTroca(true) : onTrocarModelo())

  // As partes no formato da API; com algum campo vazio ou valor que o backend
  // recusa, marca os erros ao lado de cada campo e devolve null
  const montarPartes = (): ParteEnviada[] | null => {
    const locais: Record<string, ErrosDaParte> = {}
    const enviadas = partes.map((parte) => {
      const valor = valorEnviado(parte)
      const erroDeValor = erroDoValor(parte)
      if (!parte.name.trim()) locais[parte.chave] = { ...locais[parte.chave], name: "Dê um nome ao pote." }
      if (erroDeValor) locais[parte.chave] = { ...locais[parte.chave], value: erroDeValor }
      return {
        // AD-059: a parte do plano salvo leva o id, para o mapa de categorias
        // continuar nela; as de um modelo e as novas vão sem id
        ...(parte.inicial?.id ? { id: parte.inicial.id } : {}),
        name: parte.name.trim(),
        rule_type: parte.rule_type,
        value: valor ?? "",
        reference: parte.reference,
        ...destinoEnviado(parte.destino),
        extra_accounts: extrasEnviadas(parte),
      }
    })
    setErros(locais)
    return Object.keys(locais).length ? null : enviadas
  }

  // SALARIO-08 a SALARIO-11: os erros de cada parte vêm na posição dela,
  // `{"parts": [{}, {"value": [...]}]}`; os demais vão ao tratarErro
  const mostrarErros = (erro: unknown, chaves: string[]) => {
    const resposta = (erro as { response?: { status?: number; data?: unknown } } | null)?.response
    const dados = resposta?.data as Record<string, unknown> | undefined
    if (resposta?.status === 400 && dados && Array.isArray(dados.parts)) {
      const porParte: Record<string, ErrosDaParte> = {}
      ;(dados.parts as Record<string, unknown>[]).forEach((errosDaParte, i) => {
        if (!errosDaParte || typeof errosDaParte !== "object" || !chaves[i]) return
        const primeira = (campo: string) => {
          const valor = errosDaParte[campo]
          return Array.isArray(valor) ? String(valor[0]) : typeof valor === "string" ? valor : undefined
        }
        const marcados: ErrosDaParte = {
          name: primeira("name"),
          value: primeira("value") ?? primeira("rule_type"),
          destination: primeira("account") ?? primeira("goal") ?? primeira("destination_type"),
          extras: primeira("extra_accounts"),
        }
        if (marcados.name || marcados.value || marcados.destination || marcados.extras) porParte[chaves[i]] = marcados
      })
      setErros(porParte)
      const { parts: _partes, ...resto } = dados
      void _partes
      if (Object.keys(resto).length) {
        tratarErro({ response: { status: 400, data: resto } })
      } else if (!Object.keys(porParte).length) {
        tratarErro(erro)
      }
      return
    }
    tratarErro(erro, { mensagemPadrao: "Não foi possível salvar o plano. Tente de novo." })
  }

  const salvar = async () => {
    const enviadas = montarPartes()
    if (!enviadas) return
    const chaves = partes.map((p) => p.chave)
    setSalvando(true)
    try {
      // SALARIO-14: as categorias ficam no painel Receitas de salário; o
      // editor grava só as partes, e as categorias salvas não mudam
      const plano = await salarioService.salvarPlano({ parts: enviadas })
      toast.success("Plano salvo.")
      onSalvo(plano)
    } catch (erro) {
      mostrarErros(erro, chaves)
    } finally {
      setSalvando(false)
    }
  }

  const opcoesDeDestino = (parte: Rascunho) => {
    const conhecido =
      parte.destino === "" ||
      parte.destino === CONTA_DO_SALARIO ||
      contasDeDestino.some((c) => `ACCOUNT:${c.id}` === parte.destino) ||
      metasDeDestino.some((m) => `GOAL:${m.id}` === parte.destino)
    return { conhecido, nome: parte.inicial?.destination_name ?? "Destino indisponível" }
  }

  // O texto do destino escolhido no campo: a meta leva o "Destino:" na frente,
  // porque no campo não aparece o grupo
  const rotuloDoDestino = (parte: Rascunho, nomeDesconhecido: string): string | undefined => {
    if (parte.destino === "") return undefined
    if (parte.destino === CONTA_DO_SALARIO) return FICA_NA_CONTA_DA_ENTRADA
    const conta = contasDeDestino.find((c) => `ACCOUNT:${c.id}` === parte.destino)
    if (conta) return conta.name
    const meta = metasDeDestino.find((m) => `GOAL:${m.id}` === parte.destino)
    if (meta) return `Destino: ${meta.name}`
    return nomeDesconhecido
  }

  // "Soma: 80% · Livre: 20%"; com partes fixas, a soma em R$ entra junto
  const fixos = barra.somaDosFixos > 0 ? ` + ${formatarMoeda(deCentavos(barra.somaDosFixos))}` : ""
  const resumoDaSoma =
    acimaDe100 || (temFixas && !base)
      ? `Soma: ${textoDoPercentual(barra.somaDosPercentuais)}${fixos}`
      : `Soma: ${textoDoPercentual(barra.somaDosPercentuais)}${fixos} · Livre: ${textoDoPercentual(barra.livre)}`

  return (
    <div role="region" aria-label="Plano de divisão" className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            Os potes são atendidos na ordem da lista. O que sobrar fica livre na conta onde a entrada caiu.
          </p>
          {somenteDestinos && (
            <p role="note" className="text-xs text-warn">
              No seu plano atual você usa o modelo pronto 50/30/20 e escolhe os destinos de cada pote. Edição livre disponível em planos superiores.
            </p>
          )}
        </div>
        <Button variant="ghost" className="h-10 shrink-0 rounded-md px-3 self-start" onClick={pedirTroca}>
          <Shuffle aria-hidden /> Trocar de modelo
        </Button>
      </div>

      <div className="space-y-2">
        <BarraDaDivisao barra={barra} />
        {baseDaBarra ? (
          <p className="text-[13px] text-muted-foreground tabular-nums">
            {textoDaBase(baseDaBarra, salarioDoMes)}
            {temFixas && ". Os percentuais valem sobre o que sobra depois dos potes em R$."}
          </p>
        ) : barra.fixasForaDaBarra > 0 ? (
          <p className="text-[13px] text-muted-foreground">Potes em R$ entram na barra quando o mês tem salário.</p>
        ) : null}
      </div>

      {partes.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Nenhum pote ainda. Adicione o primeiro pote do seu plano.
        </p>
      ) : (
        <ol ref={listaDePartes} className="divide-y divide-border border-y border-border" aria-label="Potes do plano">
          {partes.map((parte, indice) => {
            const rotulo = parte.name.trim() || `pote ${indice + 1}`
            const historico = porcentagemNoHistorico(parte.reference, referencias)
            const pedido = pedidoDaMeta(parte, metas)
            const errosDaParte = erros[parte.chave] ?? {}
            const destino = opcoesDeDestino(parte)
            const fatia = barra.fatias[indice]
            const travada = parte.rule_type === "PERCENT" && travadas.has(parte.chave)
            return (
              <li key={parte.chave} aria-label={rotulo} className="flex gap-2 py-3">
                <div className="flex shrink-0 flex-col">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 rounded-md"
                    aria-label={`Subir ${rotulo}`}
                    disabled={somenteDestinos || indice === 0}
                    onClick={() => mover(indice, -1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 rounded-md"
                    aria-label={`Descer ${rotulo}`}
                    disabled={somenteDestinos || indice === partes.length - 1}
                    onClick={() => mover(indice, 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <PontoDaCor className={corDaParte(indice)} />
                    <Input
                      id={`nome-da-${parte.chave}`}
                      aria-label={`Nome do pote ${indice + 1}`}
                      value={parte.name}
                      maxLength={60}
                      placeholder="Nome do pote"
                      readOnly={somenteDestinos}
                      className={cn("h-10 rounded-md font-medium", somenteDestinos && "bg-elevated text-muted-foreground")}
                      onChange={(e) => !somenteDestinos && alterar(parte.chave, { name: e.target.value })}
                    />
                    <SobreAParte nome={parte.name} codigoDoModelo={codigoDoModelo} />
                    {!somenteDestinos && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 shrink-0 rounded-md text-muted-foreground hover:text-destructive"
                        aria-label={`Remover ${rotulo}`}
                        onClick={() => remover(parte.chave)}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 pl-[18px] sm:flex-row pr-12">
                    <div className="flex shrink-0 gap-2">
                      <div className="flex h-10 shrink-0 rounded-md border border-border p-0.5" role="group" aria-label={`Regra de ${rotulo}`}>
                        {(["PERCENT", "FIXED"] as const).map((regra) => (
                          <button
                            key={regra}
                            type="button"
                            disabled={somenteDestinos}
                            aria-pressed={parte.rule_type === regra}
                            className={cn(
                              "min-w-10 rounded-sm px-2.5 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              parte.rule_type === regra ? "border border-border/60 bg-card text-foreground shadow-xs" : "text-muted-foreground hover:bg-elevated hover:text-foreground",
                              somenteDestinos && "cursor-not-allowed opacity-70",
                            )}
                            onClick={() => !somenteDestinos && parte.rule_type !== regra && trocarRegra(parte.chave, regra)}
                          >
                            {regra === "PERCENT" ? "%" : "R$"}
                          </button>
                        ))}
                      </div>
                      {parte.rule_type === "PERCENT" ? (
                        <>
                          <div className="relative w-24 shrink-0">
                            {/* SALARIO-59: travada, a parte só muda depois de destravar */}
                            <Input
                              aria-label={`Percentual de ${rotulo}`}
                              aria-describedby={travada ? `trava-da-${parte.chave}` : undefined}
                              inputMode="decimal"
                              value={parte.valor}
                              placeholder="0"
                              readOnly={somenteDestinos || travada}
                              className={cn("h-10 w-full rounded-md pr-7 tabular-nums", (somenteDestinos || travada) && "bg-elevated text-muted-foreground")}
                              onChange={(e) => !somenteDestinos && mudarPercentual(parte.chave, e.target.value.replace(/[^\d,.]/g, ""))}
                              onBlur={() => (edicao.current = null)}
                            />
                            {travada && (
                              <span id={`trava-da-${parte.chave}`} className="sr-only">
                                Percentual travado. Destrave para mudar.
                              </span>
                            )}
                            <span
                              aria-hidden
                              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
                            >
                              %
                            </span>
                          </div>
                          {!somenteDestinos && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className={cn(
                                "h-10 w-10 shrink-0 rounded-md",
                                travada ? "bg-elevated text-gold-line hover:text-gold-line" : "text-muted-foreground",
                              )}
                              aria-pressed={travada}
                              aria-label={travada ? `Destravar ${rotulo}` : `Travar ${rotulo}`}
                              title={travada ? "Percentual travado: não muda nem entra nos ajustes" : "Travar o percentual"}
                              onClick={() => alternarTrava(parte.chave)}
                            >
                              {travada ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
                            </Button>
                          )}
                        </>
                      ) : (
                        <MoneyInput
                          variante="compacto"
                          aria-label={`Valor de ${rotulo}`}
                          value={parte.valor}
                          placeholder="R$ 0,00"
                          className="h-10 w-32 rounded-md tabular-nums"
                          onValueChange={(valor) => alterar(parte.chave, { valor: valor ?? "" })}
                        />
                      )}
                    </div>

                    <Select value={parte.destino} onValueChange={(valor) => alterar(parte.chave, { destino: valor })}>
                      <SelectTrigger data-destino={indice} aria-label={`Para onde vai ${rotulo}`} className="h-10 min-w-0 flex-1 rounded-md">
                        {/* O rótulo vai num span: texto solto no SelectValue conflita com o portal do item escolhido */}
                        <SelectValue placeholder="Escolha para onde vai">
                          <span className="truncate">{rotuloDoDestino(parte, destino.nome)}</span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="max-h-80 rounded-md">
                        <SelectItem value={CONTA_DO_SALARIO}>{FICA_NA_CONTA_DA_ENTRADA}</SelectItem>
                        {!destino.conhecido && (
                          <SelectItem value={parte.destino} disabled>
                            {destino.nome}
                          </SelectItem>
                        )}
                        {gruposDeDestino.map((grupo) => (
                          <Fragment key={grupo.rotulo}>
                            <SelectSeparator />
                            <SelectGroup>
                              <SelectLabel className="text-[13px] font-medium text-muted-foreground">{grupo.rotulo}</SelectLabel>
                              {grupo.contas.map((conta) => (
                                <SelectItem key={conta.id} value={`ACCOUNT:${conta.id}`}>
                                  {conta.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </Fragment>
                        ))}
                        {metasDeDestino.length > 0 && (
                          <>
                            <SelectSeparator />
                            <SelectGroup>
                              <SelectLabel className="text-[13px] font-medium text-muted-foreground">Destinos</SelectLabel>
                              {metasDeDestino.map((meta) => {
                                const cofrinho = cofrinhoDaMeta(meta)
                                return (
                                  <SelectItem key={meta.id} value={`GOAL:${meta.id}`}>
                                    {meta.name}
                                    {cofrinho && (
                                      <>
                                        {" "}
                                        <span className="text-[13px] text-muted-foreground">no {cofrinho}</span>
                                      </>
                                    )}
                                  </SelectItem>
                                )
                              })}
                            </SelectGroup>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  {parte.destino.startsWith("ACCOUNT:") && (
                    <ContasAMais
                      rotulo={rotulo}
                      chave={parte.chave}
                      primeira={parte.destino.slice(8)}
                      grupos={gruposDeDestino}
                      marcadas={parte.extras}
                      aberta={extrasAbertas.has(parte.chave)}
                      onAlternar={() =>
                        setExtrasAbertas((atuais) => {
                          const novas = new Set(atuais)
                          if (novas.has(parte.chave)) novas.delete(parte.chave)
                          else novas.add(parte.chave)
                          return novas
                        })
                      }
                      onMarcar={(id, marcar) =>
                        alterar(parte.chave, {
                          extras: marcar ? [...parte.extras.filter((e) => e !== id), id] : parte.extras.filter((e) => e !== id),
                        })
                      }
                    />
                  )}

                  <div className="space-y-0.5 pl-[18px] text-[13px] empty:hidden">
                    {fatia?.centavos != null &&
                      (fatia.reduzida ? (
                        <p className="font-medium text-warn tabular-nums">
                          Reduzido para {formatarMoeda(deCentavos(fatia.centavos))}
                        </p>
                      ) : parte.rule_type === "PERCENT" && valorEnviado(parte) !== null ? (
                        <p className="font-medium text-foreground tabular-nums">Recebe {formatarMoeda(deCentavos(fatia.centavos))}</p>
                      ) : null)}
                    {errosDaParte.name && <p className="font-medium text-destructive">{errosDaParte.name}</p>}
                    {errosDaParte.value && <p className="font-medium text-destructive">{errosDaParte.value}</p>}
                    {errosDaParte.destination && <p className="font-medium text-destructive">{errosDaParte.destination}</p>}
                    {errosDaParte.extras && <p className="font-medium text-destructive">{errosDaParte.extras}</p>}
                    {!parte.destino && !errosDaParte.destination && (
                      <p className="font-medium text-warn">Escolha para onde vai antes de dividir.</p>
                    )}
                    {historico && <p className="text-muted-foreground">{historico} no seu histórico</p>}
                    {pedido && (
                      <p className="text-muted-foreground tabular-nums">
                        O destino pede {formatarMoeda(pedido.mensal)} por mês até {format(lerData(pedido.data), "dd/MM/yyyy")}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!somenteDestinos && (
            <Button variant="outline" className="h-10 rounded-md px-4" onClick={adicionar}>
              <Plus aria-hidden /> Adicionar pote
            </Button>
          )}
          {onContaCriada && (
            <Button
              type="button"
              variant="ghost"
              className="h-10 rounded-md px-3 text-fg-secondary hover:text-foreground"
              onClick={() => setNovaContaAberta(true)}
            >
              <Landmark aria-hidden /> Nova conta
            </Button>
          )}
        </div>
        <div className="space-y-1 text-right">
          <p aria-live="polite" className={cn("text-sm tabular-nums", acimaDe100 ? "font-medium text-destructive" : "text-muted-foreground")}>
            {resumoDaSoma}
          </p>
          {/* SALARIO-60: com a soma acima de 100%, avisa e não deixa salvar */}
          {acimaDe100 && (
            <p role="alert" className="flex items-center justify-end gap-1.5 text-sm font-medium text-destructive">
              <AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />
              A soma dos percentuais passa de 100%.
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
        {onCancelar && (
          <Button variant="ghost" className="h-10 rounded-md px-4" onClick={onCancelar} disabled={salvando}>
            Cancelar
          </Button>
        )}
        <Button className="h-10 px-5" onClick={salvar} loading={salvando} disabled={acimaDe100}>
          {!salvando && <Save aria-hidden />}
          Salvar plano
        </Button>
      </div>

      <AlertDialog open={confirmarTroca} onOpenChange={setConfirmarTroca}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Trocar de modelo?</AlertDialogTitle>
            <AlertDialogDescription>
              {temDivisoesAtivas
                ? "Este mês já tem divisões ativas. Ao trocar de modelo, o progresso transferido do plano anterior será desvinculado e as mudanças nos potes serão descartadas."
                : "As mudanças que você fez nos potes serão descartadas."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction onClick={onTrocarModelo}>
              Trocar de modelo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {onContaCriada && (
        <AccountFormDialog
          open={novaContaAberta}
          onOpenChange={setNovaContaAberta}
          onSuccess={() => void onContaCriada()}
        />
      )}
    </div>
  )
}
