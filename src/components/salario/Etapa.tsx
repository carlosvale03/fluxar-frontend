import type { ReactNode } from "react"
import { Check, CheckCircle2, Circle, CircleDot } from "lucide-react"

import { cn } from "@/lib/utils"

export type EstadoDaEtapa = "concluida" | "da-vez" | "pendente"

export const NOMES_DOS_ESTADOS: Record<EstadoDaEtapa, string> = {
  concluida: "Concluída",
  "da-vez": "Etapa atual",
  pendente: "Pendente",
}

// O número da etapa num círculo: check quando concluída, destaque na da vez
export function NumeroDaEtapa({ numero, estado, className }: { numero: number; estado: EstadoDaEtapa; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-full border font-mono text-[15px] font-medium",
        estado === "concluida" && "border-inflow/40 bg-inflow/12 text-inflow",
        estado === "da-vez" && "border-info/60 bg-info/12 text-info",
        estado === "pendente" && "border-border-subtle bg-elevated text-fg-muted",
        className,
      )}
    >
      {estado === "concluida" ? <Check className="h-4 w-4" strokeWidth={2.6} /> : numero}
    </span>
  )
}

// O estado com ícone e texto, além da cor (DESIGN.md §2, princípio 3)
export function SeloDoEstado({ estado, texto }: { estado: EstadoDaEtapa; texto?: string }) {
  const Icone = estado === "concluida" ? CheckCircle2 : estado === "da-vez" ? CircleDot : Circle
  return (
    <span
      data-selo-do-estado={estado}
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium",
        estado === "concluida" && "bg-inflow/10 text-inflow",
        estado === "da-vez" && "bg-info/10 text-fg",
        estado === "pendente" && "bg-elevated text-fg-secondary",
      )}
    >
      <Icone aria-hidden className={cn("h-3.5 w-3.5 shrink-0", estado === "da-vez" && "text-info")} />
      {texto ?? NOMES_DOS_ESTADOS[estado]}
    </span>
  )
}

interface EtapaProps {
  // A âncora da seção ("etapa-plano"), alvo do indicador de etapas
  id: string
  numero: number
  titulo: string
  // Uma linha do que se faz na etapa
  explicacao: string
  estado: EstadoDaEtapa
  // O que falta na etapa ("Confirme as entradas"); sem ele, o nome do estado
  situacao?: string
  // Ações secundárias da etapa, no cabeçalho
  acoes?: ReactNode
  // A posição na entrada em sequência (motion-enter); null sem animação
  ordem: number | null
  // Modo focado: quando false, mostra apenas a linha de resumo clicável
  aberta?: boolean
  onAbrir?: () => void
  children: ReactNode
}

// Fluxo da Partilha: cada etapa é uma seção com o mesmo cabeçalho (número,
// título, explicação, estado e ações) e o conteúdo numa superfície só, sem
// cartão dentro de cartão (DESIGN.md §7.1)
export function Etapa({
  id,
  numero,
  titulo,
  explicacao,
  estado,
  situacao,
  acoes,
  ordem,
  aberta = true,
  onAbrir,
  children,
}: EtapaProps) {
  const idDoTitulo = `${id}-titulo`
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={idDoTitulo}
      data-etapa={numero}
      data-estado={estado}
      className={cn("scroll-mt-24 space-y-4 outline-none", ordem !== null && "animate-az-enter")}
      style={ordem !== null ? { animationDelay: `${ordem * 50}ms` } : undefined}
    >
      <header className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <NumeroDaEtapa numero={numero} estado={estado} />
        <div className="min-w-[12rem] flex-1 space-y-1">
          <h2
            id={idDoTitulo}
            className="font-display text-[20px] font-semibold leading-[26px] tracking-[-0.01em] [font-stretch:125%]"
          >
            {titulo}
          </h2>
          {aberta && <p className="max-w-[65ch] text-[15px] leading-[22px] text-fg-secondary">{explicacao}</p>}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 pl-[52px] sm:w-auto sm:flex-col sm:items-end sm:pl-0">
          <div className="flex items-center gap-2">
            <SeloDoEstado estado={estado} texto={situacao} />
            {!aberta && onAbrir && (
              <button
                type="button"
                onClick={onAbrir}
                className="inline-flex h-8 items-center rounded-md px-2.5 text-[13px] font-medium text-fg-secondary transition-colors hover:bg-elevated hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Abrir
              </button>
            )}
          </div>
          {aberta && acoes && <div className="flex flex-wrap items-center gap-2 sm:justify-end">{acoes}</div>}
        </div>
      </header>
      {aberta && <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-6">{children}</div>}
    </section>
  )
}

// O aviso de uma etapa que espera outra, no lugar do conteúdo
export function EtapaEsperando({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-[15px] text-fg-secondary">
      <Circle aria-hidden className="h-4 w-4 shrink-0 text-fg-muted" />
      {children}
    </p>
  )
}
