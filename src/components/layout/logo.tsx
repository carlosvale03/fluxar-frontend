import { cn } from "@/lib/utils"

interface LogoProps {
  className?: string
  // Tamanho do símbolo em px; o nome acompanha a altura
  tamanho?: number
  semNome?: boolean
}

// Logo oficial Proa & Esteira: proa em ouro Azimute e esteira em foreground para
// alternar automaticamente entre os temas claro e escuro.
export function SimboloAzimute({ tamanho = 28, className }: { tamanho?: number; className?: string }) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <polygon points="60,14 82,64 60,48 38,64" className="fill-gold" />
      <polygon points="33,75 60,59 87,75 100,104 82,104 60,79 38,104 20,104" className="fill-foreground" />
    </svg>
  )
}

export function Logo({ className, tamanho = 28, semNome = false }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-foreground", className)}>
      <SimboloAzimute tamanho={tamanho} />
      {semNome ? (
        <span className="sr-only">Azimute</span>
      ) : (
        <span
          className="font-display font-semibold uppercase tracking-[0.1em]"
          style={{ fontSize: Math.round(tamanho * 0.6) }}
        >
          Azimute
        </span>
      )}
    </span>
  )
}
