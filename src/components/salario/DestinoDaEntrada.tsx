"use client"

import { Sparkles } from "lucide-react"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { EntradaDoMes, PoteDaEntrada } from "@/types/salario"

// O valor do campo para "Dividir entre os potes"; os potes vão pelo id
const DIVIDIR = "dividir"

export const TEXTO_DIVIDIR = "Dividir entre os potes"

// AD-066: o destino da entrada, o gravado ou, na entrada ainda não
// confirmada, o sugerido; null é "Dividir entre os potes"
export const destinoDe = (entrada: EntradaDoMes): PoteDaEntrada | null =>
  entrada.destination ?? entrada.suggested_destination ?? null

export const textoDoDestino = (pote: PoteDaEntrada | null) => (pote ? `Tudo para ${pote.name}` : TEXTO_DIVIDIR)

// O destino ainda não confirmado: fundo tingido e ícone, sem listra lateral
export function SeloSugerido() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-info/10 px-2 py-0.5 text-[13px] font-medium text-fg">
      <Sparkles aria-hidden className="h-3.5 w-3.5 text-info" />
      Sugerido
    </span>
  )
}

interface DestinoDaEntradaProps {
  descricao: string
  // Os potes do plano, na ordem
  potes: { id: string; name: string }[]
  // O id do pote escolhido; null é "Dividir entre os potes"
  valor: string | null
  // O destino na tela é a sugestão, ainda não confirmada
  sugerido?: boolean
  disabled?: boolean
  onTrocar: (pote: string | null) => void
  className?: string
}

// AD-066: o destino de uma entrada: "Dividir entre os potes" ou "Tudo para
// {pote}". A sugestão ainda não confirmada leva o selo "Sugerido", com ícone
export function DestinoDaEntrada({ descricao, potes, valor, sugerido = false, disabled, onTrocar, className }: DestinoDaEntradaProps) {
  const pote = valor ? potes.find((p) => p.id === valor) : null
  const texto = textoDoDestino(pote ?? null)
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-2", className)}>
      <Select value={valor ?? DIVIDIR} disabled={disabled} onValueChange={(v) => onTrocar(v === DIVIDIR ? null : v)}>
        <SelectTrigger aria-label={`Destino de ${descricao}`} className="h-10 w-full min-w-0 rounded-md text-[14px] sm:w-64">
          <SelectValue>
            <span className="truncate">{texto}</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="max-h-80 rounded-md">
          <SelectItem value={DIVIDIR}>{TEXTO_DIVIDIR}</SelectItem>
          {potes.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              Tudo para {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {sugerido && <SeloSugerido />}
    </span>
  )
}
