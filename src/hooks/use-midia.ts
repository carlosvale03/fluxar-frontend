"use client"

import { useSyncExternalStore } from "react"

// Se a consulta de mídia vale agora, acompanhando as mudanças. Sem
// matchMedia (servidor ou jsdom), é sempre falso.
export function useMidia(consulta: string): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const lista = typeof window !== "undefined" ? window.matchMedia?.(consulta) : undefined
      lista?.addEventListener?.("change", avisar)
      return () => lista?.removeEventListener?.("change", avisar)
    },
    () => (typeof window !== "undefined" && window.matchMedia?.(consulta).matches) || false,
    () => false,
  )
}

// PMES-62: o sistema pede movimento reduzido; as animações ficam desligadas
export const useMovimentoReduzido = () => useMidia("(prefers-reduced-motion: reduce)")

// PMES-58: abaixo de 768px (DESIGN.md §5, breakpoint do tablet)
export const useTelaEstreita = () => useMidia("(max-width: 767.98px)")
