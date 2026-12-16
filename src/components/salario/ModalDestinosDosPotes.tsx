"use client"

import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { Landmark, Plus, Save, Target } from "lucide-react"
import { toast } from "sonner"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { PontoDaCor, corDaParte } from "@/components/salario/BarraDaDivisao"
import { FICA_NA_CONTA_DA_ENTRADA } from "@/components/salario/ContasDoPote"
import { regraDaParte } from "@/components/salario/ResumoDoPlano"
import { Button } from "@/components/ui/button"
import { ModalDeFormulario } from "@/components/ui/modal-de-formulario"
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
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import { AccountType, type Account } from "@/types/accounts"
import type { Goal } from "@/types/goals"
import type { ParteDoPlano, ParteEnviada, PlanoDoSalario } from "@/types/salario"

const CONTA_DO_SALARIO = "SALARY_ACCOUNT"

const GRUPOS_DE_CONTAS: { tipo: AccountType; rotulo: string }[] = [
  { tipo: AccountType.CHECKING, rotulo: "Contas correntes" },
  { tipo: AccountType.SAVINGS, rotulo: "Poupanças" },
  { tipo: AccountType.WALLET, rotulo: "Carteiras" },
  { tipo: AccountType.VOUCHER, rotulo: "Vales / Benefícios" },
  { tipo: AccountType.INVESTMENT, rotulo: "Investimentos" },
  { tipo: AccountType.PIGGY_BANK, rotulo: "Cofrinhos" },
]

function porNome<T extends { name: string }>(a: T, b: T): number {
  return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" })
}

function destinoInicialDe(parte: ParteDoPlano): string {
  if (parte.destination_type === "SALARY_ACCOUNT") return CONTA_DO_SALARIO
  if (parte.destination_type === "ACCOUNT" && parte.account) return `ACCOUNT:${parte.account}`
  if (parte.destination_type === "GOAL" && parte.goal) return `GOAL:${parte.goal}`
  return ""
}

function destinoParaApi(destino: string): Pick<ParteEnviada, "destination_type" | "account" | "goal"> {
  if (destino === CONTA_DO_SALARIO) return { destination_type: "SALARY_ACCOUNT", account: null, goal: null }
  if (destino.startsWith("ACCOUNT:")) return { destination_type: "ACCOUNT", account: destino.slice(8), goal: null }
  if (destino.startsWith("GOAL:")) return { destination_type: "GOAL", account: null, goal: destino.slice(5) }
  return { destination_type: null, account: null, goal: null }
}

interface ModalDestinosDosPotesProps {
  aberto: boolean
  onFechar: () => void
  partesDoPlano: ParteDoPlano[]
  contas: Account[]
  metas: Goal[]
  focoPoteId?: string | null
  onSalvo: (planoSalvo: PlanoDoSalario) => void
  onContaCriada?: () => Promise<void> | void
}

export function ModalDestinosDosPotes({
  aberto,
  onFechar,
  partesDoPlano,
  contas,
  metas,
  focoPoteId = null,
  onSalvo,
  onContaCriada,
}: ModalDestinosDosPotesProps) {
  const [destinos, setDestinos] = useState<Record<string, string>>(() =>
    Object.fromEntries(partesDoPlano.map((p) => [p.id, destinoInicialDe(p)])),
  )
  const [salvando, setSalvando] = useState(false)
  const [novaContaAberta, setNovaContaAberta] = useState(false)
  const gatilhosRef = useRef<Record<string, HTMLButtonElement | null>>({})

  useEffect(() => {
    if (!aberto) return
    setDestinos(Object.fromEntries(partesDoPlano.map((p) => [p.id, destinoInicialDe(p)])))
    if (!focoPoteId) return
    const timer = setTimeout(() => {
      gatilhosRef.current[focoPoteId]?.focus()
    }, 60)
    return () => clearTimeout(timer)
  }, [aberto, partesDoPlano, focoPoteId])

  const contasAtivas = useMemo(() => contas.filter((c) => c.is_active), [contas])
  const cofrinhosDeMetas = useMemo(
    () => new Set(metas.filter((m) => m.is_active !== false).map((m) => m.account)),
    [metas],
  )
  const gruposDeDestino = useMemo(
    () =>
      GRUPOS_DE_CONTAS.map(({ tipo, rotulo }) => ({
        rotulo,
        contas: contasAtivas
          .filter((c) => c.type === tipo && !(tipo === AccountType.PIGGY_BANK && cofrinhosDeMetas.has(c.id)))
          .sort(porNome),
      })).filter((grupo) => grupo.contas.length > 0),
    [contasAtivas, cofrinhosDeMetas],
  )
  const metasDeDestino = useMemo(
    () => metas.filter((m) => m.is_active !== false && contasAtivas.some((c) => c.id === m.account)).sort(porNome),
    [metas, contasAtivas],
  )

  const cofrinhoDaMeta = (meta: Goal) => contas.find((c) => c.id === meta.account)?.name

  const rotuloDoDestino = (parte: ParteDoPlano, valor: string): string | undefined => {
    if (!valor) return undefined
    if (valor === CONTA_DO_SALARIO) return FICA_NA_CONTA_DA_ENTRADA
    const conta = contasAtivas.find((c) => `ACCOUNT:${c.id}` === valor)
    if (conta) return conta.name
    const meta = metasDeDestino.find((m) => `GOAL:${m.id}` === valor)
    if (meta) return `Destino: ${meta.name}`
    return parte.destination_name ?? "Destino indisponível"
  }

  const destinoConhecido = (valor: string) =>
    valor === "" ||
    valor === CONTA_DO_SALARIO ||
    contasAtivas.some((c) => `ACCOUNT:${c.id}` === valor) ||
    metasDeDestino.some((m) => `GOAL:${m.id}` === valor)

  const salvar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (salvando) return

    const partesEnviadas: ParteEnviada[] = partesDoPlano.map((original) => {
      const escolhido = destinos[original.id] ?? destinoInicialDe(original)
      const destApi = destinoParaApi(escolhido)
      const extrasOriginais =
        original.extra_accounts ?? (original.accounts ?? []).filter((c) => !c.primary).map((c) => c.id)
      const extras =
        destApi.destination_type === "ACCOUNT" && destApi.account
          ? extrasOriginais.filter((id) => id !== destApi.account)
          : []
      return {
        id: original.id,
        name: original.name,
        rule_type: original.rule_type,
        value: original.value,
        ...destApi,
        extra_accounts: extras,
        reference: original.reference || "",
      }
    })

    setSalvando(true)
    try {
      const salvo = await salarioService.salvarPlano({ parts: partesEnviadas })
      toast.success("Destinos dos potes atualizados.")
      onSalvo(salvo)
      onFechar()
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível atualizar os destinos dos potes." })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <ModalDeFormulario
        aberto={aberto}
        onFechar={onFechar}
        titulo="Destinos dos potes"
        descricao="Escolha para qual conta ou destino o dinheiro de cada pote vai."
        icone={Landmark}
        tamanho="lg"
        onSubmit={salvar}
        semValidacaoNativa
        acaoNoCabecalho={
          onContaCriada ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 cursor-pointer"
              onClick={() => setNovaContaAberta(true)}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Nova conta
            </Button>
          ) : undefined
        }
        acoes={
          <>
            <Button type="button" variant="ghost" className="cursor-pointer" onClick={onFechar} disabled={salvando}>
              Cancelar
            </Button>
            <Button type="submit" className="cursor-pointer" disabled={salvando}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {salvando ? "Salvando..." : "Salvar destinos"}
            </Button>
          </>
        }
      >
        <ul aria-label="Destinos dos potes" className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-card">
          {partesDoPlano.map((parte, idx) => {
            const valor = destinos[parte.id] ?? ""
            const emFoco = focoPoteId === parte.id
            const conhecido = destinoConhecido(valor)

            return (
              <li
                key={parte.id}
                className={cn(
                  "flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
                  emFoco && "bg-gold/8",
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <PontoDaCor className={corDaParte(idx)} />
                  <span className="truncate text-[14.5px] font-semibold text-foreground">{parte.name}</span>
                  <span className="shrink-0 rounded-md border border-border-subtle bg-surface/80 px-1.5 py-0.5 font-mono text-[12px] text-fg-secondary tabular-nums">
                    {regraDaParte(parte)}
                  </span>
                </div>

                <Select
                  value={valor}
                  onValueChange={(novoValor) => setDestinos((atual) => ({ ...atual, [parte.id]: novoValor }))}
                >
                  <SelectTrigger
                    ref={(el) => {
                      gatilhosRef.current[parte.id] = el
                    }}
                    aria-label={`Destino de ${parte.name}`}
                    className="h-10 w-full cursor-pointer sm:w-72"
                  >
                    <SelectValue placeholder="Escolha para onde vai">
                      <span className="truncate">{rotuloDoDestino(parte, valor)}</span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-h-80 rounded-md">
                    <SelectItem value={CONTA_DO_SALARIO}>{FICA_NA_CONTA_DA_ENTRADA}</SelectItem>
                    {!conhecido && (
                      <SelectItem value={valor} disabled>
                        {parte.destination_name ?? "Destino indisponível"}
                      </SelectItem>
                    )}
                    {gruposDeDestino.map((grupo) => (
                      <Fragment key={grupo.rotulo}>
                        <SelectSeparator />
                        <SelectGroup>
                          <SelectLabel className="text-[12.5px] font-medium text-muted-foreground">
                            {grupo.rotulo}
                          </SelectLabel>
                          {grupo.contas.map((conta) => {
                            const inst = resolverInstituicao(conta.institution, conta.name)
                            return (
                              <SelectItem key={conta.id} value={`ACCOUNT:${conta.id}`}>
                                <span className="inline-flex items-center gap-2">
                                  <LogoInstituicao
                                    instituicao={inst}
                                    corFallback={conta.color ?? undefined}
                                    tipoConta={conta.type}
                                    tamanho="xs"
                                  />
                                  <span>{conta.name}</span>
                                </span>
                              </SelectItem>
                            )
                          })}
                        </SelectGroup>
                      </Fragment>
                    ))}
                    {metasDeDestino.length > 0 && (
                      <>
                        <SelectSeparator />
                        <SelectGroup>
                          <SelectLabel className="text-[12.5px] font-medium text-muted-foreground">
                            Destinos
                          </SelectLabel>
                          {metasDeDestino.map((meta) => {
                            const cofrinho = cofrinhoDaMeta(meta)
                            return (
                              <SelectItem key={meta.id} value={`GOAL:${meta.id}`}>
                                <span className="inline-flex items-center gap-2">
                                  <Target className="h-3.5 w-3.5 shrink-0 text-gold-line" aria-hidden="true" />
                                  <span>
                                    {meta.name}
                                    {cofrinho && (
                                      <span className="text-[12.5px] text-muted-foreground"> no {cofrinho}</span>
                                    )}
                                  </span>
                                </span>
                              </SelectItem>
                            )
                          })}
                        </SelectGroup>
                      </>
                    )}
                  </SelectContent>
                </Select>
              </li>
            )
          })}
        </ul>
      </ModalDeFormulario>

      {onContaCriada && (
        <AccountFormDialog
          open={novaContaAberta}
          onOpenChange={setNovaContaAberta}
          onSuccess={() => void onContaCriada()}
        />
      )}
    </>
  )
}
