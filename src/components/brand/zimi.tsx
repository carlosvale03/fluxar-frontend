"use client"

import { useEffect, useId, useRef, useState } from "react"
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

export type ZimiEstado =
  | "no-rumo"
  | "destino"
  | "desvio"
  | "analisando"
  | "boas-vindas"
  | "dormindo"

type ZimiAcao = "idle" | "voo-curto" | "celebrar" | "alerta" | "eureka" | "susto"

export interface ZimiProps {
  estado?: ZimiEstado
  tamanho?: number
  interativo?: boolean
  /** Quando true, remove a sombra flutuante para o Zimi pousar na borda de um card */
  pousado?: boolean
  /** Quando true, ativa a animação de voo batendo asas (ex.: ao mudar de card) */
  voando?: boolean
  className?: string
  label?: string
}

const TITULOS: Record<ZimiEstado, string> = {
  "no-rumo": "Zimi no rumo",
  destino: "Zimi comemorando destino alcançado",
  desvio: "Zimi alertando desvio na rota",
  analisando: "Zimi analisando extrato",
  "boas-vindas": "Zimi dando boas-vindas",
  dormindo: "Zimi em repouso",
}

const ACAO_POR_ESTADO: Record<ZimiEstado, ZimiAcao> = {
  "no-rumo": "voo-curto",
  "boas-vindas": "voo-curto",
  destino: "celebrar",
  desvio: "alerta",
  analisando: "eureka",
  dormindo: "susto",
}

export function Zimi({
  estado = "no-rumo",
  tamanho = 64,
  interativo = false,
  pousado = false,
  voando = false,
  className,
  label,
}: ZimiProps) {
  const rawId = useId().replace(/:/g, "")
  const reduced = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const leftWingRef = useRef<SVGGElement>(null)
  const rightWingRef = useRef<SVGGElement>(null)
  const activeAnimsRef = useRef<Animation[]>([])
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [olhar, setOlhar] = useState({ x: 0, y: 0 })
  const [hovered, setHovered] = useState(false)
  const [acao, setAcao] = useState<ZimiAcao>("idle")
  const [cliqueSeq, setCliqueSeq] = useState(0)

  const containerControls = useAnimationControls()

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      activeAnimsRef.current.forEach((a) => a.cancel())
    }
  }, [])

  // Sincroniza hover e voo externo sem travar o clique imperativo
  useEffect(() => {
    if (acao !== "idle") return
    if (reduced) {
      void containerControls.start({ y: 0, rotate: 0, scale: 1, transition: { duration: 0.15 } })
      return
    }
    if (voando) {
      void containerControls.start({
        y: [0, -22, -10, -20, 0],
        rotate: [0, -7, 6, -4, 0],
        scale: [1, 1.05, 0.98, 1.04, 1],
        transition: { duration: 0.65, repeat: Infinity, ease: "easeInOut" },
      })
      return
    }
    if (hovered) {
      void containerControls.start({
        y: -5,
        rotate: 0,
        scale: 1.05,
        transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
      })
    } else {
      void containerControls.start({
        y: 0,
        rotate: 0,
        scale: 1,
        transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] },
      })
    }
  }, [hovered, voando, acao, reduced, containerControls])

  const idBody = `pbody-${rawId}`
  const idWing = `pwing-${rawId}`
  const idBeak = `pbeak-${rawId}`
  const idCrest = `pcrest-${rawId}`
  const idBelly = `pbelly-${rawId}`
  const idPatch = `ppatch-${rawId}`

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interativo || reduced || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2
    setOlhar({
      x: Math.max(-2.6, Math.min(2.6, nx * 2.6)),
      y: Math.max(-2.0, Math.min(2.0, ny * 2.0)),
    })
  }

  const handleMouseEnter = () => {
    if (!interativo) return
    setHovered(true)
  }

  const handleMouseLeave = () => {
    setHovered(false)
    if (olhar.x !== 0 || olhar.y !== 0) setOlhar({ x: 0, y: 0 })
  }

  const handleClick = () => {
    if (!interativo) return
    const proxima = ACAO_POR_ESTADO[estado]
    setAcao(proxima)
    setCliqueSeq((n) => n + 1)

    // Cancela animações WAAPI anteriores para cliques consecutivos responderem na hora
    activeAnimsRef.current.forEach((a) => a.cancel())
    activeAnimsRef.current = []

    const el = ref.current
    if (el && typeof el.animate === "function") {
      const keyframesCorpo: Keyframe[] =
        proxima === "celebrar"
          ? [
              { transform: "translateY(0px) rotate(0deg) scale(1)" },
              { transform: "translateY(-30px) rotate(-10deg) scale(1.12)", offset: 0.3 },
              { transform: "translateY(-14px) rotate(9deg) scale(0.95)", offset: 0.55 },
              { transform: "translateY(-24px) rotate(-5deg) scale(1.07)", offset: 0.78 },
              { transform: "translateY(0px) rotate(0deg) scale(1)" },
            ]
          : proxima === "alerta"
            ? [
                { transform: "translateY(0px) rotate(0deg) scale(1)" },
                { transform: "translateY(-16px) rotate(-10deg) scale(1.08)", offset: 0.25 },
                { transform: "translateY(-4px) rotate(10deg) scale(0.97)", offset: 0.5 },
                { transform: "translateY(-12px) rotate(-6deg) scale(1.05)", offset: 0.75 },
                { transform: "translateY(0px) rotate(0deg) scale(1)" },
              ]
            : proxima === "eureka"
              ? [
                  { transform: "translateY(0px) rotate(0deg) scale(1)" },
                  { transform: "translateY(-22px) rotate(-8deg) scale(1.12)", offset: 0.4 },
                  { transform: "translateY(-4px) rotate(4deg) scale(0.97)", offset: 0.75 },
                  { transform: "translateY(0px) rotate(0deg) scale(1)" },
                ]
              : proxima === "susto"
                ? [
                    { transform: "translateY(0px) rotate(0deg) scale(1)" },
                    { transform: "translateY(-24px) rotate(-6deg) scale(1.14)", offset: 0.35 },
                    { transform: "translateY(3px) rotate(5deg) scale(0.92)", offset: 0.72 },
                    { transform: "translateY(0px) rotate(0deg) scale(1)" },
                  ]
                : [
                    // voo-curto (no-rumo e boas-vindas)
                    { transform: "translateY(0px) rotate(0deg) scale(1)" },
                    { transform: "translateY(-26px) rotate(-8deg) scale(1.1)", offset: 0.3 },
                    { transform: "translateY(-12px) rotate(7deg) scale(0.96)", offset: 0.55 },
                    { transform: "translateY(-22px) rotate(-4deg) scale(1.06)", offset: 0.78 },
                    { transform: "translateY(0px) rotate(0deg) scale(1)" },
                  ]

      const animCorpo = el.animate(keyframesCorpo, {
        duration: proxima === "voo-curto" || proxima === "celebrar" ? 720 : 580,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      })
      activeAnimsRef.current.push(animCorpo)
    }

    // Batida das duas asas sincronizada via Web Animations API
    const wingL = leftWingRef.current
    const wingR = rightWingRef.current
    if (wingL && typeof wingL.animate === "function") {
      const animL = wingL.animate(
        [
          { transform: "rotate(0deg)" },
          { transform: "rotate(56deg)" },
          { transform: "rotate(-14deg)" },
          { transform: "rotate(52deg)" },
          { transform: "rotate(0deg)" },
        ],
        { duration: 640, easing: "ease-in-out" }
      )
      activeAnimsRef.current.push(animL)
    }
    if (wingR && typeof wingR.animate === "function") {
      const animR = wingR.animate(
        [
          { transform: "rotate(0deg)" },
          { transform: "rotate(-56deg)" },
          { transform: "rotate(14deg)" },
          { transform: "rotate(-52deg)" },
          { transform: "rotate(0deg)" },
        ],
        { duration: 640, easing: "ease-in-out" }
      )
      activeAnimsRef.current.push(animR)
    }

    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setAcao("idle"), 780)
  }

  const emVoo = voando || acao === "voo-curto" || acao === "celebrar"
  const emClique = acao !== "idle"
  const acordadoPorInteracao = estado === "dormindo" && (hovered || acao === "susto")

  const crestMidColor =
    estado === "destino"
      ? "#3ED6A0"
      : estado === "desvio"
        ? "#FF6B6B"
        : estado === "analisando"
          ? "#38BDF8"
          : estado === "dormindo" && !acordadoPorInteracao
            ? "#7A8599"
            : "#F5A524"

  // Respiração sutil do corpo no repouso (sem conflitar com o impulso imperativo do clique)
  const bodyAnimate = reduced
    ? undefined
    : emVoo || emClique
      ? { y: 0, rotate: 0, scaleY: 1 }
      : hovered
        ? estado === "desvio"
          ? { y: [0, -2, 0], rotate: [-2, 2, -2] }
          : { y: 0, rotate: 0 }
        : estado === "destino"
          ? { y: [0, -5, 0], scaleY: [1, 0.99, 1] }
          : estado === "desvio"
            ? { rotate: [0, -2, 2, -1, 0], y: [0, -1.5, 0] }
            : estado === "dormindo"
              ? { y: [0, 1.2, 0], scaleY: [1, 0.988, 1] }
              : { y: [0, -1.8, 0] }

  const bodyTransition = reduced
    ? undefined
    : emVoo || emClique
      ? { duration: 0.15 }
      : hovered
        ? estado === "desvio"
          ? { duration: 0.5, repeat: Infinity, ease: "easeInOut" as const }
          : { duration: 0.2 }
        : {
            duration:
              estado === "destino" ? 1.8 : estado === "desvio" ? 2.4 : estado === "dormindo" ? 5.0 : 4.2,
            repeat: Infinity,
            ease: "easeInOut" as const,
          }

  // Asa esquerda por estado + interação
  const leftWingAnimate = reduced
    ? undefined
    : emVoo
      ? { rotate: [0, 54, -14, 54, -10, 0] }
      : acao === "susto"
        ? { rotate: [0, 44, 12, 0] }
        : acao === "alerta"
          ? { rotate: [0, 26, 6, 26, 0] }
          : hovered
            ? estado === "boas-vindas"
              ? { rotate: [0, 44, 14, 44, 0] }
              : estado === "destino"
                ? { rotate: [0, 40, 16, 40, 0] }
                : estado === "desvio"
                  ? { rotate: [0, 20, 6, 20, 0] }
                  : estado === "no-rumo"
                    ? { rotate: [0, 28, 10, 28, 0] }
                    : estado === "dormindo"
                      ? { rotate: 10 }
                      : { rotate: 14 }
            : estado === "destino" || estado === "boas-vindas"
              ? { rotate: [0, 26, 0] }
              : { rotate: [0, 3, 0] }

  const leftWingTransition = reduced
    ? undefined
    : emVoo
      ? { duration: 0.42, repeat: Infinity, ease: "easeInOut" as const }
      : acao !== "idle"
        ? { duration: 0.52, ease: "easeOut" as const }
        : hovered
          ? { duration: 0.72, repeat: Infinity, ease: "easeInOut" as const }
          : {
              duration: estado === "destino" ? 0.9 : estado === "boas-vindas" ? 1.2 : 3.4,
              repeat: Infinity,
              ease: "easeInOut" as const,
            }

  // Asa direita por estado + interação
  const rightWingAnimate = reduced
    ? undefined
    : emVoo
      ? { rotate: [0, -54, 14, -54, 10, 0] }
      : acao === "susto"
        ? { rotate: [0, -44, -12, 0] }
        : acao === "alerta"
          ? { rotate: [0, -34, -18, -34, 0], y: [0, 4, 0] }
          : estado === "analisando"
            ? hovered || acao === "eureka"
              ? { rotate: -34, x: -6, y: -11 }
              : { rotate: -26, x: -4, y: -8 }
            : hovered
              ? estado === "destino"
                ? { rotate: [0, -40, -16, -40, 0] }
                : estado === "desvio"
                  ? { rotate: [0, -20, -6, -20, 0] }
                  : { rotate: -12 }
              : estado === "destino"
                ? { rotate: [0, -26, 0] }
                : { rotate: [0, -3, 0] }

  const rightWingTransition = reduced
    ? undefined
    : emVoo
      ? { duration: 0.42, repeat: Infinity, ease: "easeInOut" as const }
      : acao !== "idle"
        ? { duration: 0.52, ease: "easeOut" as const }
        : estado === "analisando"
          ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const }
          : hovered
            ? { duration: 0.72, repeat: Infinity, ease: "easeInOut" as const }
            : { duration: estado === "destino" ? 0.9 : 3.4, repeat: Infinity, ease: "easeInOut" as const }

  const headAnimate = reduced
    ? { rotate: 0, y: 0 }
    : estado === "analisando"
      ? { rotate: hovered || acao === "eureka" ? -9 : -6, y: 0 }
      : estado === "boas-vindas"
        ? { rotate: hovered ? 8 : 5, y: 0 }
        : estado === "dormindo"
          ? acordadoPorInteracao
            ? { rotate: 3, y: 1 }
            : { rotate: -4, y: 3 }
          : hovered && estado === "no-rumo"
            ? { rotate: 4, y: 0 }
            : { rotate: 0, y: 0 }

  const patchRotate = estado === "destino" ? -4 : estado === "desvio" ? 6 : 0

  const cheekOpacity =
    estado === "destino" || acao === "celebrar"
      ? hovered
        ? 0.68
        : 0.52
      : estado === "boas-vindas"
        ? hovered
          ? 0.55
          : 0.42
        : estado === "desvio"
          ? 0
          : hovered
            ? 0.36
            : 0.25

  const olhoKey =
    estado === "destino" || (estado === "boas-vindas" && (hovered || emVoo))
      ? "feliz-forte"
      : estado === "boas-vindas"
        ? "feliz"
        : estado === "dormindo"
          ? acordadoPorInteracao
            ? "sonolento"
            : "fechado"
          : "aberto"

  const crestRotation =
    estado === "desvio"
      ? hovered || acao === "alerta"
        ? 30
        : 22
      : estado === "dormindo"
        ? acordadoPorInteracao
          ? 2
          : -14
        : hovered || emVoo
          ? 8
          : 0

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      animate={containerControls}
      aria-hidden={label ? undefined : "true"}
      aria-label={label}
      role={label ? "img" : undefined}
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center",
        interativo && "cursor-pointer",
        className
      )}
      style={{ width: tamanho, height: tamanho }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 200 200"
        width={tamanho}
        height={tamanho}
        fill="none"
        className="overflow-visible"
      >
        <title>{label ?? TITULOS[estado]}</title>
        <defs>
          <linearGradient id={idBody} x1="100" y1="36" x2="100" y2="174" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="46%" stopColor="#16A34A" />
            <stop offset="100%" stopColor="#0B7A55" />
          </linearGradient>
          <linearGradient id={idWing} x1="50" y1="105" x2="50" y2="160" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#15803D" />
            <stop offset="100%" stopColor="#0D4A2E" />
          </linearGradient>
          <linearGradient id={idBeak} x1="100" y1="84" x2="100" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFB84D" />
            <stop offset="55%" stopColor="#F5A524" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={idCrest} x1="100" y1="12" x2="100" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="55%" stopColor={crestMidColor} />
            <stop offset="100%" stopColor="#9A5B00" />
          </linearGradient>
          <linearGradient id={idBelly} x1="100" y1="108" x2="100" y2="169" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#DCE2EC" />
          </linearGradient>
          <linearGradient id={idPatch} x1="79" y1="70" x2="79" y2="93" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2E3A52" />
            <stop offset="45%" stopColor="#151C2B" />
            <stop offset="100%" stopColor="#07090F" />
          </linearGradient>
        </defs>

        {!pousado && (
          <motion.ellipse
            cx="100"
            cy="185"
            rx="34"
            ry="5.5"
            fill="#020408"
            animate={reduced ? undefined : emVoo ? { rx: 22, opacity: 0.2 } : { rx: 34, opacity: 0.42 }}
            transition={{ duration: 0.25 }}
          />
        )}

        {/* Trilhas sutis de vento durante o voo */}
        {emVoo && (
          <g opacity="0.65">
            <motion.path
              d="M 24 148 Q 34 162 50 166"
              stroke="#F5A524"
              strokeWidth="2.4"
              strokeLinecap="round"
              animate={{ opacity: [0, 0.85, 0], y: [0, 10] }}
              transition={{ duration: 0.45, repeat: Infinity }}
            />
            <motion.path
              d="M 176 148 Q 166 162 150 166"
              stroke="#3ED6A0"
              strokeWidth="2.4"
              strokeLinecap="round"
              animate={{ opacity: [0, 0.85, 0], y: [0, 10] }}
              transition={{ duration: 0.45, delay: 0.14, repeat: Infinity }}
            />
          </g>
        )}

        <motion.g
          style={{ transformOrigin: "100px 170px" }}
          animate={bodyAnimate}
          transition={bodyTransition}
        >
          {/* Cauda articulada */}
          <motion.g
            style={{ transformOrigin: "100px 164px" }}
            animate={reduced ? undefined : emVoo ? { rotate: [-6, 6, -6] } : hovered ? { rotate: [0, 4, -4, 0] } : undefined}
            transition={{ duration: emVoo ? 0.35 : 0.9, repeat: Infinity }}
          >
            <path d="M 88 164 L 80 181 L 100 175 L 120 181 L 112 164 Z" fill="#0B4F37" />
            <path d="M 85 173 L 80 181 L 91 178 Z" fill="#F5A524" opacity="0.85" />
            <path d="M 115 173 L 120 181 L 109 178 Z" fill="#0D121C" opacity="0.85" />
          </motion.g>

          {/* Pés (recolhem levemente ao voar) */}
          <motion.g
            fill="#F5A524"
            animate={reduced ? undefined : emVoo ? { y: -5, scaleY: 0.86 } : { y: 0, scaleY: 1 }}
            transition={{ duration: 0.2 }}
          >
            <ellipse cx="82" cy="171" rx="8" ry="4.5" />
            <ellipse cx="118" cy="171" rx="8" ry="4.5" />
            <circle cx="76" cy="172" r="2.6" />
            <circle cx="82" cy="173" r="2.6" />
            <circle cx="88" cy="172" r="2.6" />
            <circle cx="112" cy="172" r="2.6" />
            <circle cx="118" cy="173" r="2.6" />
            <circle cx="124" cy="172" r="2.6" />
          </motion.g>

          {/* Crista articulada com transição suave entre humores */}
          <motion.g
            style={{ transformOrigin: "100px 44px" }}
            animate={reduced ? undefined : { rotate: crestRotation }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <path d="M 94 44 C 82 32, 79 22, 84 19 C 89 17, 95 27, 98 41 Z" fill="#22C55E" />
            <path d="M 104 44 C 113 33, 117 24, 112 21 C 108 19, 102 28, 100 41 Z" fill="#151C2B" />
            <path d="M 94 43 C 96 22, 102 10, 107 12 C 111 14, 111 30, 106 43 Z" fill={`url(#${idCrest})`} />
            <path d="M 103 16 L 100 32" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" opacity="0.5" />
          </motion.g>

          {/* Corpo e barriga com símbolo Proa & Esteira */}
          <path
            d="M 100 40 C 132 40, 147 62, 146 92 C 146 112, 149 132, 144 150 C 139 164, 122 170, 100 170 C 78 170, 61 164, 56 150 C 51 132, 54 112, 54 92 C 53 62, 68 40, 100 40 Z"
            fill={`url(#${idBody})`}
          />
          <path d="M 74 47 Q 100 42 126 47" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.22" />
          <path
            d="M 65 112 C 68 103, 132 103, 135 112 C 136 147, 124 168, 100 168 C 76 168, 64 147, 65 112 Z"
            fill={`url(#${idBelly})`}
          />
          <g transform="translate(100, 138) scale(0.32) translate(-60, -59)">
            <polygon points="60,14 82,64 60,48 38,64" fill="#F5A524" />
            <polygon points="33,75 60,59 87,75 100,104 82,104 60,79 38,104 20,104" fill="#0B1220" />
          </g>

          {/* Asa esquerda */}
          <motion.g
            ref={leftWingRef}
            key={`wing-l-${cliqueSeq}-${emVoo ? "voo" : "base"}`}
            style={{ transformOrigin: "55px 115px" }}
            animate={leftWingAnimate}
            transition={leftWingTransition}
          >
            <path
              d="M 55 110 C 40 116, 36 142, 47 154 C 54 161, 63 151, 61 134 Z"
              fill={`url(#${idWing})`}
              stroke="#3ED6A0"
              strokeWidth="0.9"
              strokeOpacity="0.35"
            />
            <path d="M 44 139 C 43 147, 46 153, 50 154 C 54 155, 57 150, 58 144 Z" fill="#0D121C" />
            <path d="M 45 141 Q 50 145 57 142" stroke="#F5A524" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <path d="M 52 121 C 48 128, 47 135, 49 139" stroke="#3ED6A0" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
          </motion.g>

          {/* Asa direita */}
          <motion.g
            ref={rightWingRef}
            key={`wing-r-${cliqueSeq}-${emVoo ? "voo" : "base"}`}
            style={{ transformOrigin: "145px 115px" }}
            animate={rightWingAnimate}
            transition={rightWingTransition}
          >
            <path
              d="M 145 110 C 160 116, 164 142, 153 154 C 146 161, 137 151, 139 134 Z"
              fill={`url(#${idWing})`}
              stroke="#3ED6A0"
              strokeWidth="0.9"
              strokeOpacity="0.35"
            />
            <path d="M 156 139 C 157 147, 154 153, 150 154 C 146 155, 143 150, 142 144 Z" fill="#0D121C" />
            <path d="M 155 141 Q 150 145 143 142" stroke="#F5A524" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <path d="M 148 121 C 152 128, 153 135, 151 139" stroke="#3ED6A0" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
          </motion.g>

          {/* Rosto / Cabeça com transição suave entre estados */}
          <motion.g
            style={{ transformOrigin: "100px 95px" }}
            animate={headAnimate}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <path d="M 54 75 Q 72 78 88 71 Q 112 61 130 50" stroke="#0B1220" strokeWidth="3.4" strokeLinecap="round" fill="none" />
            <path d="M 55 74 Q 72 77 88 70 Q 112 60 129 49.5" stroke="#F5A524" strokeWidth="0.95" strokeLinecap="round" opacity="0.55" fill="none" />
            <path
              d="M 100 69 C 109 56, 139 59, 139 83 C 140 103, 121 108, 100 102 C 79 108, 60 103, 61 83 C 61 59, 91 56, 100 69 Z"
              fill="#F8FAFC"
            />
            <path d="M 61 76 Q 74 78 88 71 Q 100 66 112 60" stroke="#0B1220" strokeWidth="3.2" strokeLinecap="round" fill="none" />

            {/* Bochechas com opacidade interpolada */}
            <motion.ellipse
              cx="69"
              cy="95"
              rx="6.2"
              ry="3.4"
              fill="#FB7185"
              animate={{ opacity: cheekOpacity }}
              transition={{ duration: 0.38 }}
            />
            <motion.ellipse
              cx="131"
              cy="95"
              rx="6.2"
              ry="3.4"
              fill="#FB7185"
              animate={{ opacity: cheekOpacity }}
              transition={{ duration: 0.38 }}
            />

            {/* Tapa-olho com rotação suave */}
            <motion.g
              style={{ transformOrigin: "79px 81px" }}
              animate={reduced ? undefined : { rotate: patchRotate }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            >
              <path
                d="M 67 74 C 67 69, 91 69, 91 74 C 92 87, 86 93, 79 93 C 72 93, 66 87, 67 74 Z"
                fill={`url(#${idPatch})`}
                stroke="#2E3A52"
                strokeWidth="1.4"
              />
              <path d="M 71 74 Q 79 72 86 74" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.22" />
              <circle cx="70" cy="75" r="1.6" fill="#F5A524" />
            </motion.g>

            {/* Olho direito com crossfade suave entre humores */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.g
                key={olhoKey}
                initial={reduced ? false : { opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.88 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: "121px 81px" }}
              >
                {olhoKey === "feliz-forte" ? (
                  <path d="M 111 83 Q 121 70 131 83" stroke="#0B1220" strokeWidth="4.2" strokeLinecap="round" fill="none" />
                ) : olhoKey === "feliz" ? (
                  <path d="M 111 82 Q 121 71 131 82" stroke="#0B1220" strokeWidth="4" strokeLinecap="round" fill="none" />
                ) : olhoKey === "sonolento" ? (
                  <g>
                    <circle cx="121" cy="83" r="6.5" fill="#0B1220" />
                    <circle cx="119" cy="81" r="2.2" fill="#FFFFFF" />
                    <path d="M 112 78 Q 121 81 130 78" stroke="#F8FAFC" strokeWidth="4.5" strokeLinecap="round" />
                    <path d="M 113 79 Q 121 82 129 79" stroke="#0B1220" strokeWidth="2.4" strokeLinecap="round" />
                  </g>
                ) : olhoKey === "fechado" ? (
                  <path d="M 112 82 Q 121 89 130 82" stroke="#0B1220" strokeWidth="3.4" strokeLinecap="round" fill="none" />
                ) : (
                  <g transform={`translate(${olhar.x}, ${olhar.y})`}>
                    <circle cx="121" cy="81" r={estado === "analisando" ? 8.8 : 8.5} fill="#0B1220" />
                    <circle cx="118.2" cy="77.8" r="2.9" fill="#FFFFFF" />
                    {(estado === "no-rumo" || hovered) && (
                      <circle cx="123.8" cy="84" r="1.4" fill="#FFFFFF" opacity="0.7" />
                    )}
                  </g>
                )}
              </motion.g>
            </AnimatePresence>

            <AnimatePresence>
              {estado === "desvio" && (
                <motion.path
                  key="sobrancelha-desvio"
                  d={hovered || acao === "alerta" ? "M 134 68 L 111 75" : "M 132 70 L 112 74"}
                  stroke="#0B1220"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  initial={reduced ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.28 }}
                />
              )}
            </AnimatePresence>

            {/* Bico */}
            <path d="M 93 97 Q 100 108 107 97 Z" fill="#9A5B00" />
            <path
              d="M 90 88 C 90 81, 110 81, 110 88 C 110 96, 104 103, 100 103 C 96 103, 90 96, 90 88 Z"
              fill={`url(#${idBeak})`}
            />
            <path d="M 95 86 Q 100 84 104 87" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.5" />

            {/* Lupa no estado analisando com entrada/saída suave */}
            <AnimatePresence>
              {estado === "analisando" && (
                <motion.g
                  key="lupa-analisando"
                  style={{ transformOrigin: "122px 81px" }}
                  initial={reduced ? false : { opacity: 0, scale: 0.72 }}
                  animate={reduced ? { opacity: 1 } : { opacity: 1, scale: hovered || acao === "eureka" ? 1.12 : 1 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                >
                  <g transform="translate(122, 81)">
                    <circle cx="0" cy="0" r="14.5" fill="rgba(56, 189, 248, 0.22)" stroke="#F5A524" strokeWidth="3.2" />
                    <path d="M -6 -6 Q -2 -9 4 -7" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />
                    <line x1="10.5" y1="10.5" x2="21.5" y2="23.5" stroke="#9A5B00" strokeWidth="4.2" strokeLinecap="round" />
                  </g>
                  {acao === "eureka" && (
                    <motion.path
                      d="M 148 56 L 151 48 L 154 56 L 162 59 L 154 62 L 151 70 L 148 62 L 140 59 Z"
                      fill="#F5A524"
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: [0, 1.2, 0.9], opacity: [0, 1, 0] }}
                      transition={{ duration: 0.6 }}
                    />
                  )}
                </motion.g>
              )}
            </AnimatePresence>
          </motion.g>

          {/* Detalhes externos por estado + interações */}
          {(estado === "destino" || acao === "celebrar") && (
            <>
              <motion.path
                d="M 38 50 L 41 42 L 44 50 L 52 53 L 44 56 L 41 64 L 38 56 L 30 53 Z"
                fill="#3ED6A0"
                animate={reduced ? undefined : { y: [4, -12], opacity: [0, 1, 0] }}
                transition={reduced ? undefined : { duration: hovered ? 1.1 : 1.7, repeat: Infinity }}
              />
              <motion.path
                d="M 160 44 L 162 38 L 164 44 L 170 46 L 164 48 L 162 54 L 160 48 L 154 46 Z"
                fill="#F5A524"
                animate={reduced ? undefined : { y: [4, -12], opacity: [0, 1, 0] }}
                transition={reduced ? undefined : { duration: hovered ? 1.1 : 1.7, delay: 0.45, repeat: Infinity }}
              />
              {(hovered || acao === "celebrar") && (
                <motion.path
                  d="M 100 8 L 102 2 L 104 8 L 110 10 L 104 12 L 102 18 L 100 12 L 94 10 Z"
                  fill="#FDE68A"
                  animate={reduced ? undefined : { y: [4, -10], opacity: [0, 1, 0] }}
                  transition={reduced ? undefined : { duration: 0.9, repeat: Infinity }}
                />
              )}
            </>
          )}

          {estado === "desvio" && (
            <>
              <motion.circle
                cx="144"
                cy="48"
                r="5.5"
                fill="#FF6B6B"
                animate={reduced ? undefined : { opacity: [0.45, 1, 0.45], scale: [0.95, 1.18, 0.95] }}
                transition={reduced ? undefined : { duration: hovered || acao === "alerta" ? 0.65 : 1.3, repeat: Infinity }}
              />
              {(hovered || acao === "alerta") && (
                <motion.path
                  d="M 154 38 L 162 30 M 156 50 L 166 50"
                  stroke="#FF8A3D"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  animate={reduced ? undefined : { opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 0.55, repeat: Infinity }}
                />
              )}
            </>
          )}

          {estado === "dormindo" && !acordadoPorInteracao && (
            <>
              <motion.text
                x="142"
                y="56"
                fill="#7A8599"
                fontFamily="system-ui, sans-serif"
                fontSize="14"
                fontWeight="700"
                animate={reduced ? undefined : { x: [0, 8], y: [4, -14], opacity: [0, 0.9, 0] }}
                transition={reduced ? undefined : { duration: 2.6, repeat: Infinity }}
              >
                z
              </motion.text>
              <motion.text
                x="155"
                y="42"
                fill="#7A8599"
                fontFamily="system-ui, sans-serif"
                fontSize="10"
                fontWeight="700"
                animate={reduced ? undefined : { x: [0, 8], y: [4, -14], opacity: [0, 0.9, 0] }}
                transition={reduced ? undefined : { duration: 2.6, delay: 1.1, repeat: Infinity }}
              >
                z
              </motion.text>
            </>
          )}
        </motion.g>
      </svg>
    </motion.div>
  )
}
