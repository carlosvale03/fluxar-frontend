"use client"

import * as React from "react"
import { Input } from "@/components/ui/input"
import { deCentavos, formatarMoeda, lerValorDigitado } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"

export type MoneyInputVariante = "destaque" | "padrao" | "compacto"

const CLASSES_VARIANTE: Record<MoneyInputVariante, string> = {
  padrao:
    "h-11 text-base md:text-base font-semibold tracking-tight tabular-nums bg-surface/60 focus-visible:border-gold focus-visible:ring-gold/25",
  destaque:
    "h-14 text-2xl md:text-2xl font-bold tracking-tight tabular-nums border-border-strong/80 bg-elevated/40 px-4 focus-visible:border-gold focus-visible:ring-gold/30",
  compacto:
    "h-9 text-sm md:text-sm font-semibold tabular-nums",
}

interface MoneyInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  // Texto decimal da API ("1234.56"); vazio mostra o campo em branco
  value: string
  // Texto decimal ("1234.56"), ou null quando o campo é zerado/limpo
  onValueChange: (value: string | null) => void
  // CONTRATO-20: só campos como o novo saldo aceitam o sinal de menos
  permitirNegativo?: boolean
  variante?: MoneyInputVariante
  className?: string
}

const MAX_DIGITOS_CENTAVOS = 13

const exibir = (valor: string) => (valor ? formatarMoeda(valor) : "")

// Máscara monetária reversa por centavos em tempo real:
// 1 -> R$ 0,01 ("0.01"), 12500 -> R$ 125,00 ("125.00"); colar usa lerValorDigitado.
export const MoneyInput = React.forwardRef<HTMLInputElement, MoneyInputProps>(
  ({ value, onValueChange, permitirNegativo = false, variante = "padrao", className, onBlur, onKeyDown, ...props }, ref) => {
    const [texto, setTexto] = React.useState(exibir(value))
    // Último valor que o próprio campo entregou: só um valor diferente, vindo
    // de fora (edição, reset do formulário), troca o texto em edição
    const entregue = React.useRef<string | null>(value)

    React.useEffect(() => {
      if (value !== (entregue.current ?? "")) {
        entregue.current = value
        setTexto(exibir(value))
      }
    }, [value])

    const entregar = (valor: string | null) => {
      entregue.current = valor
      onValueChange(valor)
    }

    const aplicarEstado = (centavos: number, ehNegativo: boolean) => {
      if (centavos === 0) {
        setTexto(ehNegativo && permitirNegativo ? "-" : "")
        entregar(null)
        return
      }
      const decimal = deCentavos(ehNegativo && permitirNegativo ? -centavos : centavos)
      setTexto(formatarMoeda(decimal))
      entregar(decimal)
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "-") {
        e.preventDefault()
        if (permitirNegativo) {
          const digitos = texto.replace(/\D/g, "").slice(0, MAX_DIGITOS_CENTAVOS)
          const centavos = digitos ? Number(digitos) : 0
          aplicarEstado(centavos, !texto.startsWith("-"))
        }
        onKeyDown?.(e)
        return
      }
      onKeyDown?.(e)
    }

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value
      const tinhaMenos = texto.startsWith("-")

      // Teclado virtual ou evento direto com sinal no fim alterna o sinal
      if (raw.length > 1 && raw.endsWith("-") && permitirNegativo) {
        const digitos = raw.replace(/\D/g, "").slice(0, MAX_DIGITOS_CENTAVOS)
        const centavos = digitos ? Number(digitos) : 0
        aplicarEstado(centavos, !tinhaMenos)
        return
      }

      if (raw === "-") {
        aplicarEstado(0, permitirNegativo)
        return
      }

      const digitos = raw.replace(/\D/g, "").slice(0, MAX_DIGITOS_CENTAVOS)
      const centavos = digitos ? Number(digitos) : 0

      if (centavos === 0) {
        setTexto("")
        entregar(null)
        return
      }

      const ehNegativo = permitirNegativo && raw.trim().startsWith("-")
      aplicarEstado(centavos, ehNegativo)
    }

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      if (texto === "-") {
        setTexto("")
        entregar(null)
      }
      onBlur?.(e)
    }

    // CONTRATO-21: o valor colado segue lerValorDigitado ("100" vira R$ 100,00)
    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
      const colado = e.clipboardData.getData("text")
      const lido = lerValorDigitado(colado, { negativo: permitirNegativo })
      e.preventDefault()
      if (lido === null) return
      setTexto(formatarMoeda(lido))
      entregar(lido)
    }

    return (
      <Input
        {...props}
        ref={ref}
        inputMode="decimal"
        value={texto}
        onKeyDown={handleKeyDown}
        onChange={handleChange}
        onBlur={handleBlur}
        onPaste={handlePaste}
        placeholder={props.placeholder ?? "0,00"}
        className={cn("text-right font-mono", CLASSES_VARIANTE[variante], className)}
      />
    )
  }
)

MoneyInput.displayName = "MoneyInput"
