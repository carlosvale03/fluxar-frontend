import { ArrowRight, Goal, Landmark } from "lucide-react"

import { cn } from "@/lib/utils"
import type { ContaDoPote, TipoDeDestino } from "@/types/salario"

// AD-066: o pote sem conta deixa o dinheiro onde a entrada caiu
export const FICA_NA_CONTA_DA_ENTRADA = "Fica na conta onde a entrada caiu"

export interface DestinoDoPote {
  destination_type: TipoDeDestino | null
  destination_name: string | null
  account?: string | null
  accounts?: ContaDoPote[]
}

// As contas do pote, a que recebe as transferências primeiro. Sem a lista
// na resposta (API antiga), a conta do destino é a única
export function contasDoPote(destino: DestinoDoPote | null | undefined, doMes?: ContaDoPote[]): ContaDoPote[] {
  if (doMes?.length) return doMes
  if (!destino || destino.destination_type !== "ACCOUNT") return []
  if (destino.accounts?.length) return destino.accounts
  return destino.destination_name ? [{ id: destino.account ?? destino.destination_name, name: destino.destination_name, primary: true }] : []
}

// "Guardado em Mercado Pago", "Guardado em Banco Inter e Vale alimentação",
// "Guardado na meta Viagem" ou null quando o pote não tem conta nem meta
export function ondeOPoteGuarda(destino: DestinoDoPote | null | undefined, doMes?: ContaDoPote[]): string | null {
  const contas = contasDoPote(destino, doMes)
  if (contas.length) {
    const nomes = contas.map((c) => c.name)
    return `Guardado em ${nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`}`
  }
  if (destino?.destination_type === "GOAL" && destino.destination_name) return `Guardado na meta ${destino.destination_name}`
  return null
}

interface ContasDoPoteProps {
  nome: string
  destino: DestinoDoPote | null | undefined
  // As contas do plano do mês, quando vêm nele
  contas?: ContaDoPote[]
  className?: string
}

// AD-066: onde o dinheiro do pote fica. Cada conta numa linha, a primeira
// marcada como "recebe as transferências" e as outras como "também guarda";
// a meta; ou a conta onde a entrada caiu. Sem destino, nada
export function ContasDoPote({ nome, destino, contas: doMes, className }: ContasDoPoteProps) {
  const contas = contasDoPote(destino, doMes)
  if (contas.length) {
    return (
      <ul aria-label={`Contas de ${nome}`} className={cn("space-y-0.5 text-[14px]", className)}>
        {contas.map((conta) => (
          <li key={conta.id} className="flex flex-wrap items-center gap-x-1.5">
            <Landmark aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
            <span className="font-medium">{conta.name}</span>
            <span className="text-[13px] text-fg-secondary">
              {conta.primary ? "recebe as transferências" : "também guarda"}
            </span>
          </li>
        ))}
      </ul>
    )
  }
  if (destino?.destination_type === "GOAL" && destino.destination_name) {
    return (
      <p className={cn("flex items-center gap-1.5 text-[14px]", className)}>
        <Goal aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
        <span className="sr-only">Destino: </span>
        Meta {destino.destination_name}
      </p>
    )
  }
  if (destino?.destination_type === "SALARY_ACCOUNT") {
    return (
      <p className={cn("flex items-center gap-1.5 text-[14px]", className)}>
        <ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
        <span className="sr-only">Destino: </span>
        {FICA_NA_CONTA_DA_ENTRADA}
      </p>
    )
  }
  return null
}
