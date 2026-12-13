"use client"

import { useCallback, useEffect, useState } from "react"

export type ZimiTamanhoPreset = "pequeno" | "medio" | "grande" | "destaque"

export interface OpcaoTamanhoZimi {
  id: ZimiTamanhoPreset
  rotulo: string
  descricao: string
  /** Tamanho principal na Ponte de Comando (desktop) */
  desktop: number
  /** Tamanho quando pousa em um card menor (desktop) */
  compacto: number
  /** Tamanho no celular */
  mobile: number
  /** Fator de escala aplicado aos usos secundários de <Zimi /> em outras telas */
  escala: number
}

export const OPCOES_TAMANHO_ZIMI: readonly OpcaoTamanhoZimi[] = [
  {
    id: "pequeno",
    rotulo: "Pequeno",
    descricao: "Discreto nos cantos dos cards",
    desktop: 88,
    compacto: 74,
    mobile: 68,
    escala: 0.85,
  },
  {
    id: "medio",
    rotulo: "Médio",
    descricao: "Equilibrado para o dia a dia",
    desktop: 116,
    compacto: 96,
    mobile: 82,
    escala: 1,
  },
  {
    id: "grande",
    rotulo: "Grande",
    descricao: "Presença marcante na tela",
    desktop: 144,
    compacto: 118,
    mobile: 96,
    escala: 1.25,
  },
  {
    id: "destaque",
    rotulo: "Destaque",
    descricao: "Protagonista em tamanho máximo",
    desktop: 176,
    compacto: 140,
    mobile: 112,
    escala: 1.45,
  },
] as const

export const TAMANHO_ZIMI_PADRAO: ZimiTamanhoPreset = "medio"
const STORAGE_KEY = "azimute.zimi_tamanho"
const EVENTO_MUDANCA = "azimute:zimi-tamanho"

const PRESETS_VALIDOS = new Set<string>(OPCOES_TAMANHO_ZIMI.map((o) => o.id))

export function obterOpcaoTamanhoZimi(preset: ZimiTamanhoPreset): OpcaoTamanhoZimi {
  return OPCOES_TAMANHO_ZIMI.find((o) => o.id === preset) ?? OPCOES_TAMANHO_ZIMI[1]
}

function lerDoStorage(): ZimiTamanhoPreset {
  if (typeof window === "undefined") return TAMANHO_ZIMI_PADRAO
  try {
    const salvo = window.localStorage.getItem(STORAGE_KEY)
    if (salvo && PRESETS_VALIDOS.has(salvo)) {
      return salvo as ZimiTamanhoPreset
    }
  } catch {
    // Modo privado ou storage indisponível
  }
  return TAMANHO_ZIMI_PADRAO
}

/**
 * Preferência global do tamanho do mascote Zimi.
 * Persiste no navegador e sincroniza imediatamente todas as telas abertas.
 */
export function useZimiTamanho() {
  const [preset, setPresetState] = useState<ZimiTamanhoPreset>(TAMANHO_ZIMI_PADRAO)

  useEffect(() => {
    setPresetState(lerDoStorage())

    const sincronizar = () => setPresetState(lerDoStorage())
    window.addEventListener(EVENTO_MUDANCA, sincronizar)
    window.addEventListener("storage", sincronizar)
    return () => {
      window.removeEventListener(EVENTO_MUDANCA, sincronizar)
      window.removeEventListener("storage", sincronizar)
    }
  }, [])

  const definirPreset = useCallback((novo: ZimiTamanhoPreset) => {
    setPresetState(novo)
    try {
      window.localStorage.setItem(STORAGE_KEY, novo)
      window.dispatchEvent(new CustomEvent(EVENTO_MUDANCA, { detail: novo }))
    } catch {
      // Ignora falha de storage
    }
  }, [])

  const opcao = obterOpcaoTamanhoZimi(preset)

  return {
    preset,
    opcao,
    definirPreset,
  }
}
