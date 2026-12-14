import React, { useMemo } from "react"

const PROPS_DA_ANIMACAO = new Set([
  "initial",
  "animate",
  "exit",
  "transition",
  "variants",
  "whileHover",
  "whileTap",
  "whileFocus",
  "whileDrag",
  "whileInView",
  "viewport",
  "layout",
  "layoutId",
  "layoutDependency",
  "custom",
  "drag",
  "dragConstraints",
  "dragElastic",
  "dragMomentum",
  "onAnimationComplete",
  "onAnimationStart",
  "onUpdate",
  "transformTemplate",
])

const cacheDeComponentes = new Map<string, React.ComponentType<Record<string, unknown>>>()

function criarComponenteMotion(tag: string) {
  const existente = cacheDeComponentes.get(tag)
  if (existente) return existente

  const MotionTag = React.forwardRef<HTMLElement, Record<string, unknown>>((props, ref) => {
    const propsDom: Record<string, unknown> = { ref }
    for (const [chave, valor] of Object.entries(props)) {
      if (!PROPS_DA_ANIMACAO.has(chave)) {
        propsDom[chave] = valor
      }
    }
    return React.createElement(tag, propsDom)
  })
  MotionTag.displayName = `motion.${tag}`
  cacheDeComponentes.set(tag, MotionTag)
  return MotionTag
}

export const motion = new Proxy(
  {},
  {
    get(_alvo, propriedade) {
      return criarComponenteMotion(String(propriedade))
    },
  },
)

export function AnimatePresence({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

export function LayoutGroup({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

export function MotionConfig({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

export function useReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false
  }
  return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)").matches)
}

export function useAnimationControls() {
  return useMemo(
    () => ({
      start: () => Promise.resolve(),
      stop: () => {},
      set: () => {},
    }),
    [],
  )
}
