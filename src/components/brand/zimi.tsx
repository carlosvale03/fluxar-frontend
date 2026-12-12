"use client"

import { useEffect, useId, useRef, useState } from "react"
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion"
import { useZimiTamanho } from "@/hooks/use-zimi-tamanho"
import { cn } from "@/lib/utils"

export type ZimiEstado =
  | "no-rumo"
  | "destino"
  | "desvio"
  | "analisando"
  | "boas-vindas"
  | "dormindo"

type ZimiAcao = "idle" | "voo-bussola" | "voo-aceno" | "celebrar" | "alerta" | "eureka" | "susto"

export interface ZimiProps {
  estado?: ZimiEstado
  tamanho?: number
  interativo?: boolean
  /** Quando true, remove a sombra flutuante para o Zimi pousar na borda de um card */
  pousado?: boolean
  /** Quando true, ativa a animação de voo batendo asas (ex.: ao mudar de card) */
  voando?: boolean
  /** Quando true, usa exatamente o `tamanho` passado sem aplicar a escala das configurações */
  ignorarPreferencia?: boolean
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

const ACAO_POR_ESTADO: Record<ZimiEstado, Exclude<ZimiAcao, "idle">> = {
  "no-rumo": "voo-bussola",
  "boas-vindas": "voo-aceno",
  destino: "celebrar",
  desvio: "alerta",
  analisando: "eureka",
  dormindo: "susto",
}

const DURACAO_ACAO_MS: Record<Exclude<ZimiAcao, "idle">, number> = {
  "voo-bussola": 1400,
  "voo-aceno": 1400,
  celebrar: 1500,
  alerta: 1300,
  eureka: 1450,
  susto: 1500,
}

const ESTRELAS_CELEBRACAO = [
  { x: 26, y: 42, dx: -24, dy: -26, cor: "#3ED6A0", s: 1.0 },
  { x: 174, y: 44, dx: 24, dy: -26, cor: "#F5A524", s: 1.0 },
  { x: 100, y: 12, dx: 0, dy: -30, cor: "#FDE68A", s: 1.15 },
  { x: 38, y: 102, dx: -26, dy: -8, cor: "#F5A524", s: 0.8 },
  { x: 162, y: 102, dx: 26, dy: -8, cor: "#3ED6A0", s: 0.8 },
  { x: 64, y: 22, dx: -14, dy: -26, cor: "#FDE68A", s: 0.85 },
]

export function Zimi({
  estado = "no-rumo",
  tamanho = 64,
  interativo = false,
  pousado = false,
  voando = false,
  ignorarPreferencia = false,
  className,
  label,
}: ZimiProps) {
  const rawId = useId().replace(/:/g, "")
  const reduced = useReducedMotion()
  const { opcao: tamanhoConfig } = useZimiTamanho()
  const tamanhoEfetivo = ignorarPreferencia
    ? tamanho
    : Math.round(tamanho * tamanhoConfig.escala)

  const ref = useRef<HTMLDivElement>(null)
  const leftWingRef = useRef<SVGGElement>(null)
  const rightWingRef = useRef<SVGGElement>(null)
  const feetRef = useRef<SVGGElement>(null)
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

  // Hover e voo externo (quando troca de card)
  useEffect(() => {
    if (acao !== "idle") return
    if (reduced) {
      void containerControls.start({ y: 0, rotate: 0, scale: 1, transition: { duration: 0.15 } })
      return
    }
    if (voando) {
      void containerControls.start({
        y: [0, -24, -12, -22, 0],
        rotate: [0, -7, 6, -4, 0],
        scale: [1, 1.06, 0.98, 1.04, 1],
        transition: { duration: 0.65, repeat: Infinity, ease: "easeInOut" },
      })
      return
    }
    if (hovered) {
      void containerControls.start({
        y: -5,
        rotate: 0,
        scale: 1.05,
        transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
      })
    } else {
      void containerControls.start({
        y: 0,
        rotate: 0,
        scale: 1,
        transition: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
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
    const duracao = DURACAO_ACAO_MS[proxima]

    setAcao(proxima)
    setCliqueSeq((n) => n + 1)

    activeAnimsRef.current.forEach((a) => a.cancel())
    activeAnimsRef.current = []

    const el = ref.current
    if (el && typeof el.animate === "function") {
      const keyframesCorpo: Record<Exclude<ZimiAcao, "idle">, Keyframe[]> = {
        "voo-bussola": [
          { transform: "translateY(0px) rotate(0deg) scale(1, 1)" },
          { transform: "translateY(3px) rotate(0deg) scale(1.06, 0.93)", offset: 0.1 },
          { transform: "translateY(-34px) rotate(-9deg) scale(1.06, 1.06)", offset: 0.34 },
          { transform: "translateY(-26px) rotate(7deg) scale(1.04, 1.04)", offset: 0.58 },
          { transform: "translateY(-32px) rotate(-4deg) scale(1.05, 1.05)", offset: 0.78 },
          { transform: "translateY(2px) rotate(0deg) scale(1.05, 0.95)", offset: 0.92 },
          { transform: "translateY(0px) rotate(0deg) scale(1, 1)" },
        ],
        "voo-aceno": [
          { transform: "translateY(0px) rotate(0deg) scale(1, 1)" },
          { transform: "translateY(3px) rotate(-4deg) scale(1.07, 0.92)", offset: 0.1 },
          { transform: "translateY(-36px) rotate(12deg) scale(1.08, 1.08)", offset: 0.35 },
          { transform: "translateY(-24px) rotate(-10deg) scale(1.05, 1.05)", offset: 0.6 },
          { transform: "translateY(-30px) rotate(6deg) scale(1.06, 1.06)", offset: 0.8 },
          { transform: "translateY(2px) rotate(0deg) scale(1.04, 0.96)", offset: 0.93 },
          { transform: "translateY(0px) rotate(0deg) scale(1, 1)" },
        ],
        celebrar: [
          { transform: "translateY(0px) rotate(0deg) scale(1, 1)" },
          { transform: "translateY(4px) rotate(0deg) scale(1.09, 0.9)", offset: 0.1 },
          { transform: "translateY(-40px) rotate(-12deg) scale(1.12, 1.12)", offset: 0.32 },
          { transform: "translateY(-34px) rotate(12deg) scale(1.1, 1.1)", offset: 0.54 },
          { transform: "translateY(-38px) rotate(-8deg) scale(1.1, 1.1)", offset: 0.74 },
          { transform: "translateY(3px) rotate(0deg) scale(1.06, 0.94)", offset: 0.92 },
          { transform: "translateY(0px) rotate(0deg) scale(1, 1)" },
        ],
        alerta: [
          { transform: "translateY(0px) rotate(0deg) scale(1)" },
          { transform: "translateY(-20px) rotate(-11deg) scale(1.08)", offset: 0.18 },
          { transform: "translateY(-6px) rotate(11deg) scale(1.04)", offset: 0.36 },
          { transform: "translateY(-18px) rotate(-9deg) scale(1.08)", offset: 0.56 },
          { transform: "translateY(-4px) rotate(7deg) scale(1.02)", offset: 0.76 },
          { transform: "translateY(0px) rotate(0deg) scale(1)" },
        ],
        eureka: [
          { transform: "translateY(0px) rotate(0deg) scale(1)" },
          { transform: "translateY(-14px) rotate(-10deg) scale(1.05)", offset: 0.25 },
          { transform: "translateY(-16px) rotate(8deg) scale(1.06)", offset: 0.5 },
          { transform: "translateY(-28px) rotate(0deg) scale(1.12)", offset: 0.72 },
          { transform: "translateY(2px) rotate(0deg) scale(1.04, 0.95)", offset: 0.9 },
          { transform: "translateY(0px) rotate(0deg) scale(1)" },
        ],
        susto: [
          { transform: "translateY(0px) rotate(0deg) scale(1)" },
          { transform: "translateY(-28px) rotate(-8deg) scale(1.14, 1.1)", offset: 0.18 },
          { transform: "translateY(-22px) rotate(7deg) scale(1.08, 1.05)", offset: 0.38 },
          { transform: "translateY(2px) rotate(-4deg) scale(1.06, 0.94)", offset: 0.62 },
          { transform: "translateY(-4px) rotate(4deg) scale(1.02)", offset: 0.8 },
          { transform: "translateY(0px) rotate(0deg) scale(1)" },
        ],
      }

      activeAnimsRef.current.push(
        el.animate(keyframesCorpo[proxima], {
          duration: duracao,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        })
      )
    }

    // Batida das asas personalizada para cada humor
    const wingL = leftWingRef.current
    const wingR = rightWingRef.current
    const isVoo = proxima === "voo-bussola" || proxima === "voo-aceno" || proxima === "celebrar"

    if (wingL && typeof wingL.animate === "function") {
      const kfL: Keyframe[] = isVoo
        ? [
            { transform: "rotate(0deg)" },
            { transform: "rotate(68deg)" },
            { transform: "rotate(-18deg)" },
            { transform: "rotate(66deg)" },
            { transform: "rotate(-14deg)" },
            { transform: "rotate(58deg)" },
            { transform: "rotate(0deg)" },
          ]
        : proxima === "susto"
          ? [
              { transform: "rotate(0deg)" },
              { transform: "rotate(74deg)", offset: 0.2 },
              { transform: "rotate(54deg)", offset: 0.5 },
              { transform: "rotate(0deg)" },
            ]
          : [
              { transform: "rotate(0deg)" },
              { transform: "rotate(46deg)" },
              { transform: "rotate(10deg)" },
              { transform: "rotate(42deg)" },
              { transform: "rotate(0deg)" },
            ]

      activeAnimsRef.current.push(
        wingL.animate(kfL, { duration: duracao - 120, easing: "ease-in-out" })
      )
    }

    if (wingR && typeof wingR.animate === "function") {
      const kfR: Keyframe[] = isVoo
        ? [
            { transform: "rotate(0deg)" },
            { transform: "rotate(-68deg)" },
            { transform: "rotate(18deg)" },
            { transform: "rotate(-66deg)" },
            { transform: "rotate(14deg)" },
            { transform: "rotate(-58deg)" },
            { transform: "rotate(0deg)" },
          ]
        : proxima === "alerta"
          ? [
              { transform: "rotate(0deg)" },
              { transform: "rotate(-48deg) translateY(6px)", offset: 0.25 },
              { transform: "rotate(-26deg) translateY(10px)", offset: 0.55 },
              { transform: "rotate(-44deg) translateY(6px)", offset: 0.8 },
              { transform: "rotate(0deg)" },
            ]
          : proxima === "susto"
            ? [
                { transform: "rotate(0deg)" },
                { transform: "rotate(-74deg)", offset: 0.2 },
                { transform: "rotate(-54deg)", offset: 0.5 },
                { transform: "rotate(0deg)" },
              ]
            : [
                { transform: "rotate(0deg)" },
                { transform: "rotate(-40deg)" },
                { transform: "rotate(-10deg)" },
                { transform: "rotate(-36deg)" },
                { transform: "rotate(0deg)" },
              ]

      activeAnimsRef.current.push(
        wingR.animate(kfR, { duration: duracao - 120, easing: "ease-in-out" })
      )
    }

    // Recolher os pés durante o voo
    const feet = feetRef.current
    if (feet && typeof feet.animate === "function" && isVoo) {
      activeAnimsRef.current.push(
        feet.animate(
          [
            { transform: "translateY(0px)" },
            { transform: "translateY(-7px)", offset: 0.2 },
            { transform: "translateY(-7px)", offset: 0.8 },
            { transform: "translateY(0px)" },
          ],
          { duration: duracao, easing: "ease-in-out" }
        )
      )
    }

    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setAcao("idle"), duracao + 40)
  }

  const emVoo = voando || acao === "voo-bussola" || acao === "voo-aceno" || acao === "celebrar"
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

  // Respiração sutil no repouso (sem brigar com o WAAPI do clique)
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

  // Hover das asas (quando não está no clique WAAPI)
  const leftWingAnimate = reduced || emClique
    ? undefined
    : voando
      ? { rotate: [0, 56, -14, 56, -10, 0] }
      : hovered
        ? estado === "boas-vindas"
          ? { rotate: [0, 44, 14, 44, 0] }
          : estado === "destino"
            ? { rotate: [0, 40, 16, 40, 0] }
            : estado === "desvio"
              ? { rotate: [0, 22, 6, 22, 0] }
              : estado === "no-rumo"
                ? { rotate: [0, 28, 10, 28, 0] }
                : estado === "dormindo"
                  ? { rotate: 10 }
                  : { rotate: 14 }
        : estado === "destino" || estado === "boas-vindas"
          ? { rotate: [0, 24, 0] }
          : { rotate: [0, 3, 0] }

  const leftWingTransition = reduced || emClique
    ? undefined
    : voando
      ? { duration: 0.42, repeat: Infinity, ease: "easeInOut" as const }
      : hovered
        ? { duration: 0.72, repeat: Infinity, ease: "easeInOut" as const }
        : {
            duration: estado === "destino" ? 0.9 : estado === "boas-vindas" ? 1.2 : 3.4,
            repeat: Infinity,
            ease: "easeInOut" as const,
          }

  const rightWingAnimate = reduced || emClique
    ? undefined
    : voando
      ? { rotate: [0, -56, 14, -56, 10, 0] }
      : estado === "analisando"
        ? hovered
          ? { rotate: -34, x: -6, y: -11 }
          : { rotate: -26, x: -4, y: -8 }
        : hovered
          ? estado === "destino"
            ? { rotate: [0, -40, -16, -40, 0] }
            : estado === "desvio"
              ? { rotate: [0, -22, -6, -22, 0] }
              : { rotate: -12 }
          : estado === "destino"
            ? { rotate: [0, -24, 0] }
            : { rotate: [0, -3, 0] }

  const rightWingTransition = reduced || emClique
    ? undefined
    : voando
      ? { duration: 0.42, repeat: Infinity, ease: "easeInOut" as const }
      : estado === "analisando"
        ? { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const }
        : hovered
          ? { duration: 0.72, repeat: Infinity, ease: "easeInOut" as const }
          : { duration: estado === "destino" ? 0.9 : 3.4, repeat: Infinity, ease: "easeInOut" as const }

  const headAnimate = reduced
    ? { rotate: 0, y: 0 }
    : acao === "susto"
      ? { rotate: -5, y: -2 }
      : estado === "analisando"
        ? { rotate: hovered || acao === "eureka" ? -10 : -6, y: 0 }
        : estado === "boas-vindas"
          ? { rotate: hovered || acao === "voo-aceno" ? 9 : 5, y: 0 }
          : estado === "dormindo"
            ? acordadoPorInteracao
              ? { rotate: 3, y: 1 }
              : { rotate: -4, y: 3 }
            : hovered && estado === "no-rumo"
              ? { rotate: 4, y: 0 }
              : { rotate: 0, y: 0 }

  const patchRotate = estado === "destino" ? -4 : estado === "desvio" ? 7 : 0

  const cheekOpacity =
    estado === "destino" || acao === "celebrar"
      ? hovered || acao === "celebrar"
        ? 0.72
        : 0.52
      : estado === "boas-vindas" || acao === "voo-aceno"
        ? hovered || acao === "voo-aceno"
          ? 0.62
          : 0.42
        : estado === "desvio"
          ? 0
          : hovered
            ? 0.38
            : 0.25

  const olhoKey =
    acao === "susto"
      ? "surpreso"
      : estado === "destino" || acao === "celebrar" || (estado === "boas-vindas" && (hovered || acao === "voo-aceno"))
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
        ? 32
        : 22
      : estado === "dormindo"
        ? acordadoPorInteracao
          ? 8
          : -14
        : hovered || emVoo
          ? 10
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
      style={{ width: tamanhoEfetivo, height: tamanhoEfetivo }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 200 200"
        width={tamanhoEfetivo}
        height={tamanhoEfetivo}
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

        {/* ===== CENA DE FUNDO POR CLIQUE ===== */}

        {/* 1. NO-RUMO (voo-bussola): rosa-dos-ventos dourada girando + anel de radar */}
        {acao === "voo-bussola" && (
          <g key={`scene-bussola-${cliqueSeq}`}>
            <motion.circle
              cx="100"
              cy="100"
              r="58"
              stroke="#F5A524"
              strokeWidth="2"
              strokeDasharray="6 6"
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: [0.7, 1.25, 1.35], opacity: [0, 0.75, 0], rotate: [0, 120] }}
              transition={{ duration: 1.3, ease: "easeOut" }}
              style={{ transformOrigin: "100px 100px" }}
            />
            <motion.g
              initial={{ scale: 0.4, opacity: 0, rotate: -45 }}
              animate={{ scale: [0.4, 1.05, 0.9], opacity: [0, 0.95, 0], rotate: 180 }}
              transition={{ duration: 1.3, ease: "easeOut" }}
              style={{ transformOrigin: "100px 16px" }}
            >
              <polygon points="100,-12 106,10 128,16 106,22 100,44 94,22 72,16 94,10" fill="#F5A524" />
              <circle cx="100" cy="16" r="4" fill="#0B1220" />
            </motion.g>
          </g>
        )}

        {/* 2. DESTINO (celebrar): halo dourado expandindo + 6 estrelas radiais */}
        {acao === "celebrar" && (
          <g key={`scene-celebrar-${cliqueSeq}`}>
            <motion.circle
              cx="100"
              cy="96"
              r="52"
              stroke="#3ED6A0"
              strokeWidth="3"
              initial={{ scale: 0.6, opacity: 0.9 }}
              animate={{ scale: 1.55, opacity: 0 }}
              transition={{ duration: 1.1, ease: "easeOut" }}
              style={{ transformOrigin: "100px 96px" }}
            />
            {ESTRELAS_CELEBRACAO.map((e, i) => (
              <motion.path
                key={i}
                d={`M ${e.x} ${e.y - 9 * e.s} L ${e.x + 2.5 * e.s} ${e.y - 2.5 * e.s} L ${e.x + 9 * e.s} ${e.y} L ${e.x + 2.5 * e.s} ${e.y + 2.5 * e.s} L ${e.x} ${e.y + 9 * e.s} L ${e.x - 2.5 * e.s} ${e.y + 2.5 * e.s} L ${e.x - 9 * e.s} ${e.y} L ${e.x - 2.5 * e.s} ${e.y - 2.5 * e.s} Z`}
                fill={e.cor}
                initial={{ x: 0, y: 0, scale: 0.2, opacity: 0 }}
                animate={{ x: e.dx, y: e.dy, scale: [0.3, 1.25, 0.4], opacity: [0, 1, 0], rotate: 90 }}
                transition={{ duration: 1.2, delay: i * 0.05, ease: "easeOut" }}
                style={{ transformOrigin: `${e.x}px ${e.y}px` }}
              />
            ))}
          </g>
        )}

        {/* 3. BOAS-VINDAS (voo-aceno): arco de partículas esmeralda e ouro */}
        {acao === "voo-aceno" && (
          <g key={`scene-aceno-${cliqueSeq}`}>
            {[
              { cx: 30, cy: 76, dx: -18, dy: -28, r: 5, cor: "#3ED6A0" },
              { cx: 170, cy: 72, dx: 18, dy: -30, r: 5, cor: "#F5A524" },
              { cx: 100, cy: 14, dx: 0, dy: -22, r: 4.5, cor: "#FDE68A" },
            ].map((p, i) => (
              <motion.circle
                key={i}
                cx={p.cx}
                cy={p.cy}
                r={p.r}
                fill={p.cor}
                initial={{ x: 0, y: 0, scale: 0.3, opacity: 0 }}
                animate={{ x: p.dx, y: p.dy, scale: [0.4, 1.2, 0], opacity: [0, 1, 0] }}
                transition={{ duration: 1.15, delay: i * 0.08, ease: "easeOut" }}
              />
            ))}
          </g>
        )}

        {/* 4. DESVIO (alerta): ondas concêntricas de radar + símbolo ! */}
        {acao === "alerta" && (
          <g key={`scene-alerta-${cliqueSeq}`}>
            <motion.circle
              cx="144"
              cy="44"
              r="14"
              stroke="#FF6B6B"
              strokeWidth="2.8"
              initial={{ scale: 0.5, opacity: 0.95 }}
              animate={{ scale: 2.8, opacity: 0 }}
              transition={{ duration: 0.9, ease: "easeOut" }}
              style={{ transformOrigin: "144px 44px" }}
            />
            <motion.circle
              cx="144"
              cy="44"
              r="14"
              stroke="#FF8A3D"
              strokeWidth="2.2"
              initial={{ scale: 0.5, opacity: 0.9 }}
              animate={{ scale: 2.4, opacity: 0 }}
              transition={{ duration: 0.9, delay: 0.22, ease: "easeOut" }}
              style={{ transformOrigin: "144px 44px" }}
            />
            <motion.g
              initial={{ scale: 0.4, opacity: 0, y: 6 }}
              animate={{ scale: [0.5, 1.2, 1], opacity: [0, 1, 1, 0], y: [6, -6, -8] }}
              transition={{ duration: 1.2 }}
              style={{ transformOrigin: "166px 34px" }}
            >
              <rect x="162" y="16" width="7" height="22" rx="3.5" fill="#FF6B6B" />
              <circle cx="165.5" cy="45" r="4" fill="#FF6B6B" />
            </motion.g>
          </g>
        )}

        {/* 5. ANALISANDO (eureka): faísca/lâmpada dourada acima da cabeça */}
        {acao === "eureka" && (
          <motion.g
            key={`scene-eureka-${cliqueSeq}`}
            initial={{ scale: 0.2, opacity: 0, y: 14 }}
            animate={{ scale: [0.2, 1.2, 1, 0.8], opacity: [0, 1, 1, 0], y: [14, -10, -14, -18] }}
            transition={{ duration: 1.35, ease: "easeOut" }}
            style={{ transformOrigin: "100px 10px" }}
          >
            <circle cx="100" cy="4" r="13" fill="#FDE68A" stroke="#F5A524" strokeWidth="2.5" />
            <path d="M 96 15 L 104 15 L 103 21 L 97 21 Z" fill="#9A5B00" />
            <path
              d="M 100 -18 L 100 -12 M 78 -10 L 83 -5 M 122 -10 L 117 -5 M 74 6 L 81 6 M 126 6 L 119 6"
              stroke="#F5A524"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </motion.g>
        )}

        {/* 6. DORMINDO (susto): bolha de "?!" acima da cabeça */}
        {acao === "susto" && (
          <motion.g
            key={`scene-susto-${cliqueSeq}`}
            initial={{ scale: 0.3, opacity: 0, y: 12 }}
            animate={{ scale: [0.3, 1.25, 1, 0.85], opacity: [0, 1, 1, 0], y: [12, -10, -12, -16] }}
            transition={{ duration: 1.35, ease: "easeOut" }}
            style={{ transformOrigin: "148px 26px" }}
          >
            <text
              x="138"
              y="32"
              fill="#F5A524"
              fontFamily="system-ui, sans-serif"
              fontSize="26"
              fontWeight="800"
            >
              ?!
            </text>
          </motion.g>
        )}

        {/* Sombra no chão (quando não pousado) */}
        {!pousado && (
          <motion.ellipse
            cx="100"
            cy="185"
            rx="34"
            ry="5.5"
            fill="#020408"
            animate={reduced ? undefined : emVoo ? { rx: 20, opacity: 0.18 } : { rx: 34, opacity: 0.42 }}
            transition={{ duration: 0.25 }}
          />
        )}

        {/* Trilhas de vento curvas durante qualquer voo */}
        {emVoo && (
          <g opacity="0.8">
            <motion.path
              d="M 18 144 Q 32 162 52 168"
              stroke="#F5A524"
              strokeWidth="2.8"
              strokeLinecap="round"
              animate={{ opacity: [0, 0.95, 0], y: [0, 14] }}
              transition={{ duration: 0.46, repeat: Infinity }}
            />
            <motion.path
              d="M 182 144 Q 168 162 148 168"
              stroke="#3ED6A0"
              strokeWidth="2.8"
              strokeLinecap="round"
              animate={{ opacity: [0, 0.95, 0], y: [0, 14] }}
              transition={{ duration: 0.46, delay: 0.16, repeat: Infinity }}
            />
            <motion.path
              d="M 80 184 Q 100 194 120 184"
              stroke="#FDE68A"
              strokeWidth="2.2"
              strokeLinecap="round"
              animate={{ opacity: [0, 0.75, 0], y: [0, 12] }}
              transition={{ duration: 0.5, delay: 0.08, repeat: Infinity }}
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
            animate={reduced ? undefined : emVoo ? { rotate: [-8, 8, -8] } : hovered ? { rotate: [0, 4, -4, 0] } : undefined}
            transition={{ duration: emVoo ? 0.32 : 0.9, repeat: Infinity }}
          >
            <path d="M 88 164 L 80 181 L 100 175 L 120 181 L 112 164 Z" fill="#0B4F37" />
            <path d="M 85 173 L 80 181 L 91 178 Z" fill="#F5A524" opacity="0.85" />
            <path d="M 115 173 L 120 181 L 109 178 Z" fill="#0D121C" opacity="0.85" />
          </motion.g>

          {/* Pés */}
          <g ref={feetRef} fill="#F5A524">
            <ellipse cx="82" cy="171" rx="8" ry="4.5" />
            <ellipse cx="118" cy="171" rx="8" ry="4.5" />
            <circle cx="76" cy="172" r="2.6" />
            <circle cx="82" cy="173" r="2.6" />
            <circle cx="88" cy="172" r="2.6" />
            <circle cx="112" cy="172" r="2.6" />
            <circle cx="118" cy="173" r="2.6" />
            <circle cx="124" cy="172" r="2.6" />
          </g>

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

            {/* Bochechas */}
            <motion.ellipse
              cx="69"
              cy="95"
              rx="6.2"
              ry="3.4"
              fill="#FB7185"
              initial={false}
              animate={{ opacity: cheekOpacity }}
              transition={{ duration: 0.38 }}
            />
            <motion.ellipse
              cx="131"
              cy="95"
              rx="6.2"
              ry="3.4"
              fill="#FB7185"
              initial={false}
              animate={{ opacity: cheekOpacity }}
              transition={{ duration: 0.38 }}
            />

            {/* Tapa-olho */}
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

            {/* Olho direito com crossfade suave entre humores e reações */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.g
                key={olhoKey}
                initial={reduced ? false : { opacity: 0, scale: 0.86 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.86 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: "121px 81px" }}
              >
                {olhoKey === "surpreso" ? (
                  <g>
                    <circle cx="121" cy="81" r="10.5" fill="#FFFFFF" stroke="#0B1220" strokeWidth="2.5" />
                    <circle cx="121" cy="81" r="4.5" fill="#0B1220" />
                    <circle cx="119.2" cy="79" r="1.8" fill="#FFFFFF" />
                  </g>
                ) : olhoKey === "feliz-forte" ? (
                  <path d="M 111 83 Q 121 69 131 83" stroke="#0B1220" strokeWidth="4.2" strokeLinecap="round" fill="none" />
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
                  d={hovered || acao === "alerta" ? "M 135 67 L 110 76" : "M 132 70 L 112 74"}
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

            {/* Bico (abre um pouco mais em reações alegres/susto) */}
            <path
              d={
                acao === "celebrar" || acao === "voo-aceno" || acao === "susto"
                  ? "M 92 96 Q 100 112 108 96 Z"
                  : "M 93 97 Q 100 108 107 97 Z"
              }
              fill="#9A5B00"
            />
            <path
              d="M 90 88 C 90 81, 110 81, 110 88 C 110 96, 104 103, 100 103 C 96 103, 90 96, 90 88 Z"
              fill={`url(#${idBeak})`}
            />
            <path d="M 95 86 Q 100 84 104 87" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.5" />

            {/* Lupa no estado analisando com varredura no clique */}
            <AnimatePresence>
              {estado === "analisando" && (
                <motion.g
                  key="lupa-analisando"
                  style={{ transformOrigin: "122px 81px" }}
                  initial={reduced ? false : { opacity: 0, scale: 0.72 }}
                  animate={
                    acao === "eureka"
                      ? { opacity: 1, scale: 1.18, x: [-8, 10, 0] }
                      : { opacity: 1, scale: hovered ? 1.14 : 1, x: 0 }
                  }
                  exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
                  transition={{ duration: acao === "eureka" ? 0.85 : 0.32, ease: [0.22, 1, 0.36, 1] }}
                >
                  <g transform="translate(122, 81)">
                    <circle cx="0" cy="0" r="14.5" fill="rgba(56, 189, 248, 0.28)" stroke="#F5A524" strokeWidth="3.2" />
                    <path d="M -6 -6 Q -2 -9 4 -7" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
                    <line x1="10.5" y1="10.5" x2="21.5" y2="23.5" stroke="#9A5B00" strokeWidth="4.2" strokeLinecap="round" />
                  </g>
                </motion.g>
              )}
            </AnimatePresence>
          </motion.g>

          {/* Detalhes contínuos de estado (repouso/hover) */}
          {estado === "destino" && (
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
            </>
          )}

          {estado === "desvio" && (
            <motion.circle
              cx="144"
              cy="48"
              r="5.5"
              fill="#FF6B6B"
              animate={reduced ? undefined : { opacity: [0.45, 1, 0.45], scale: [0.95, 1.18, 0.95] }}
              transition={reduced ? undefined : { duration: hovered || acao === "alerta" ? 0.6 : 1.3, repeat: Infinity }}
            />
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
