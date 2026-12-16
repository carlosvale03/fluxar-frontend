"use client"

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { Check } from "lucide-react"
import { toast } from "sonner"

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { MesDoPlano, PlanoDoMes } from "@/types/salario"

export const FORA_DOS_POTES = "Fora dos potes"

interface EscolhaDoPoteProps {
  categoria: { id: string; name: string }
  // Os potes do plano, na ordem do plano
  potes: { id: string; name: string }[]
  // O pote atual: o id, null para "Fora dos potes" e undefined quando a
  // categoria ainda está "A distribuir" (nada marcado)
  atual: string | null | undefined
  // A escolha foi gravada: o plano do mês é atualizado ou relido
  onMovida: (pote: string | null) => void
  mes?: MesDoPlano
  onPlano?: (plano: PlanoDoMes) => void
  // O botão que abre a lista (o nome da categoria ou "Mudar de pote")
  children: ReactNode
}

// PMES-19, PMES-20 e PMES-24: a lista dos potes do plano, mais "Fora dos
// potes", com o atual marcado. Setas, Home e End movem o foco; Enter ou
// espaço gravam; Esc fecha. A escolha vale para todos os meses.
export function EscolhaDoPote({ categoria, potes, atual, onMovida, mes, onPlano, children }: EscolhaDoPoteProps) {
  const [aberta, setAberta] = useState(false)
  const [gravando, setGravando] = useState(false)
  const opcoes = useRef<(HTMLLIElement | null)[]>([])
  const idDoRotulo = useId()

  // null é "Fora dos potes", a última opção
  const escolhas: { id: string | null; name: string }[] = [...potes, { id: null, name: FORA_DOS_POTES }]
  const indiceAtual = atual === undefined ? -1 : escolhas.findIndex((e) => e.id === atual)

  const focar = (indice: number) => opcoes.current[(indice + escolhas.length) % escolhas.length]?.focus()

  const escolher = async (pote: string | null) => {
    if (gravando) return
    if (pote === atual) {
      setAberta(false)
      return
    }
    setGravando(true)
    try {
      const resposta = await salarioService.moverCategoria(categoria.id, pote, mes)
      toast.success("Salvo para os próximos meses.")
      setAberta(false)
      if (resposta?.month_plan && onPlano) onPlano(resposta.month_plan)
      else onMovida(pote)
    } catch (erro) {
      // O pote anterior continua marcado
      tratarErro(erro, { mensagemPadrao: "Não foi possível mudar o pote da categoria. Tente de novo." })
    } finally {
      setGravando(false)
    }
  }

  const teclas = (evento: KeyboardEvent<HTMLLIElement>, indice: number) => {
    const destino: Record<string, number> = {
      ArrowDown: indice + 1,
      ArrowUp: indice - 1,
      Home: 0,
      End: escolhas.length - 1,
    }
    if (evento.key in destino) {
      evento.preventDefault()
      focar(destino[evento.key])
    } else if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault()
      void escolher(escolhas[indice].id)
    }
  }

  return (
    <Popover open={aberta} onOpenChange={setAberta}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-64 p-1.5"
        onOpenAutoFocus={(evento) => {
          // O foco vai para o pote atual, ou para o primeiro
          evento.preventDefault()
          focar(Math.max(indiceAtual, 0))
        }}
      >
        <p id={idDoRotulo} className="px-2.5 pb-1.5 pt-1 text-[13px] font-medium text-fg-muted">
          Pote de {categoria.name}
        </p>
        <ul
          role="listbox"
          aria-labelledby={idDoRotulo}
          aria-busy={gravando || undefined}
          className="space-y-0.5"
        >
          {escolhas.map((escolha, indice) => {
            const marcada = indice === indiceAtual
            return (
              <li
                key={escolha.id ?? "fora"}
                ref={(elemento) => {
                  opcoes.current[indice] = elemento
                }}
                role="option"
                aria-selected={marcada}
                // Só a opção em foco entra no Tab; as setas levam às outras
                tabIndex={indice === Math.max(indiceAtual, 0) ? 0 : -1}
                onClick={() => void escolher(escolha.id)}
                onKeyDown={(evento) => teclas(evento, indice)}
                className={cn(
                  "flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-sm outline-none transition-colors duration-fast hover:bg-elevated focus-visible:ring-2 focus-visible:ring-ring",
                  marcada && "font-semibold",
                  escolha.id === null && "mt-1 border-t border-border-subtle pt-2 text-fg-secondary",
                )}
              >
                {escolha.name}
                {marcada && <Check aria-hidden className="h-4 w-4 shrink-0 text-gold-line" />}
              </li>
            )
          })}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
