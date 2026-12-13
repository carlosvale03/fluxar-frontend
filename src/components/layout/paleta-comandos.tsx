"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowRight,
  CheckSquare,
  CreditCard as CreditCardIcon,
  FileUp,
  ListPlus,
  Plus,
  Route,
  Scale,
  Search,
  Settings,
  Sparkles,
  UserCircle,
  Wallet,
} from "lucide-react"

import {
  NAVEGACAO_ADMIN,
  NAVEGACAO_MAIS,
  NAVEGACAO_PRINCIPAL,
} from "@/components/layout/navegacao"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type { Account } from "@/types/accounts"
import type { CreditCard } from "@/types/cards"

interface PaletaComandosProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  contas: Account[]
  cartoes: CreditCard[]
  ehAdmin?: boolean
  onAbrirRegistro: () => void
  onAbrirLote: () => void
  onAbrirConferirSaldos: () => void
  onAbrirCompraCartao: (cardId: string) => void
}

interface ComandoPaleta {
  id: string
  grupo: "Ações rápidas" | "Telas" | "Contas" | "Cartões"
  rotulo: string
  apoio?: string
  atalho?: string
  buscaExtra?: string
  icone: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  executar: () => void
}

function normalizarBusca(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

const ORDEM_GRUPOS: ComandoPaleta["grupo"][] = [
  "Ações rápidas",
  "Telas",
  "Contas",
  "Cartões",
]

export function PaletaComandos({
  open,
  onOpenChange,
  contas,
  cartoes,
  ehAdmin = false,
  onAbrirRegistro,
  onAbrirLote,
  onAbrirConferirSaldos,
  onAbrirCompraCartao,
}: PaletaComandosProps) {
  const router = useRouter()
  const [busca, setBusca] = useState("")
  const [indiceAtivo, setIndiceAtivo] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const itensRef = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    if (open) {
      setBusca("")
      setIndiceAtivo(0)
      const timer = setTimeout(() => inputRef.current?.focus(), 10)
      return () => clearTimeout(timer)
    }
    return
  }, [open])

  const comandos = useMemo<ComandoPaleta[]>(() => {
    const irPara = (href: string) => {
      onOpenChange(false)
      router.push(href)
    }

    const rodar = (fn: () => void) => {
      onOpenChange(false)
      fn()
    }

    const acoes: ComandoPaleta[] = [
      {
        id: "acao-novo-lancamento",
        grupo: "Ações rápidas",
        rotulo: "Novo lançamento",
        apoio: "Registrar entrada, saída, compra no cartão ou transferência",
        atalho: "N",
        buscaExtra: "adicionar despesa receita registrar",
        icone: Plus,
        executar: () => rodar(onAbrirRegistro),
      },
      {
        id: "acao-lote",
        grupo: "Ações rápidas",
        rotulo: "Lançar em lote · Fechar o dia",
        apoio: "Várias movimentações de uma vez",
        atalho: "L",
        buscaExtra: "fechar dia varios lancamentos massa",
        icone: ListPlus,
        executar: () => rodar(onAbrirLote),
      },
      {
        id: "acao-conferir-saldos",
        grupo: "Ações rápidas",
        rotulo: "Conferir saldos",
        apoio: "Ajustar o saldo real das suas contas em lote",
        buscaExtra: "reconciliar banco saldo conta",
        icone: CheckSquare,
        executar: () => rodar(onAbrirConferirSaldos),
      },
      {
        id: "acao-partilha",
        grupo: "Ações rápidas",
        rotulo: "Fazer Partilha",
        apoio: "Distribuir o salário nos potes planejados",
        buscaExtra: "salario divisao potes",
        icone: Scale,
        executar: () => irPara("/salario"),
      },
      {
        id: "acao-planejar-rotas",
        grupo: "Ações rápidas",
        rotulo: "Planejar Rotas",
        apoio: "Definir limites e remanejar orçamentos por categoria",
        buscaExtra: "orcamentos limites categorias",
        icone: Route,
        executar: () => irPara("/orcamentos"),
      },
      {
        id: "acao-importar",
        grupo: "Ações rápidas",
        rotulo: "Importar ou colar extrato",
        apoio: "Subir OFX, planilha ou colar linhas do banco",
        buscaExtra: "ofx csv xlsx colar fatura",
        icone: FileUp,
        executar: () => irPara("/importar"),
      },
    ]

    const telasBase = [
      ...NAVEGACAO_PRINCIPAL,
      ...NAVEGACAO_MAIS,
      ...(ehAdmin ? NAVEGACAO_ADMIN : []),
    ]

    const telas: ComandoPaleta[] = [
      ...telasBase.map((item) => ({
        id: `tela-${item.href}`,
        grupo: "Telas" as const,
        rotulo: item.nome,
        apoio: item.apoio,
        buscaExtra: item.href,
        icone: item.icone,
        executar: () => irPara(item.href),
      })),
      {
        id: "tela-perfil",
        grupo: "Telas",
        rotulo: "Meu Perfil",
        apoio: "Dados da conta e plano atual",
        buscaExtra: "perfil conta assinatura",
        icone: UserCircle,
        executar: () => irPara("/perfil"),
      },
      {
        id: "tela-planos",
        grupo: "Telas",
        rotulo: "Planos",
        apoio: "Comparar recursos e limites",
        buscaExtra: "assinatura upgrade plano",
        icone: Sparkles,
        executar: () => irPara("/planos"),
      },
      {
        id: "tela-configuracoes",
        grupo: "Telas",
        rotulo: "Configurações",
        apoio: "Tema, aparência e tamanho do Zimi",
        buscaExtra: "preferencias tema zimi",
        icone: Settings,
        executar: () => irPara("/configuracoes"),
      },
    ]

    const listaContas: ComandoPaleta[] = contas
      .filter((c) => c.is_active !== false)
      .map((conta) => ({
        id: `conta-${conta.id}`,
        grupo: "Contas",
        rotulo: conta.name,
        apoio: conta.institution ? `Conta · ${conta.institution}` : "Conta bancária",
        buscaExtra: `${conta.name} ${conta.institution ?? ""}`,
        icone: Wallet,
        executar: () => irPara("/contas"),
      }))

    const listaCartoes: ComandoPaleta[] = cartoes.flatMap((cartao) => [
      {
        id: `cartao-detalhe-${cartao.id}`,
        grupo: "Cartões" as const,
        rotulo: cartao.name,
        apoio: cartao.institution
          ? `Faturas e limite · ${cartao.institution}`
          : "Abrir faturas e limite do cartão",
        buscaExtra: `${cartao.name} ${cartao.institution ?? ""} fatura`,
        icone: CreditCardIcon,
        executar: () => irPara(`/cartoes/${cartao.id}`),
      },
      {
        id: `cartao-compra-${cartao.id}`,
        grupo: "Cartões" as const,
        rotulo: `Nova compra em ${cartao.name}`,
        apoio: "Abrir lançamento direto neste cartão",
        buscaExtra: `${cartao.name} ${cartao.institution ?? ""} comprar parcelar`,
        icone: Plus,
        executar: () => rodar(() => onAbrirCompraCartao(cartao.id)),
      },
    ])

    return [...acoes, ...telas, ...listaContas, ...listaCartoes]
  }, [
    contas,
    cartoes,
    ehAdmin,
    onOpenChange,
    onAbrirRegistro,
    onAbrirLote,
    onAbrirConferirSaldos,
    onAbrirCompraCartao,
    router,
  ])

  const filtrados = useMemo(() => {
    const termo = normalizarBusca(busca)
    if (!termo) return comandos
    const partes = termo.split(/\s+/).filter(Boolean)
    return comandos.filter((cmd) => {
      const texto = normalizarBusca(
        `${cmd.rotulo} ${cmd.apoio ?? ""} ${cmd.grupo} ${cmd.buscaExtra ?? ""}`
      )
      return partes.every((parte) => texto.includes(parte))
    })
  }, [comandos, busca])

  useEffect(() => {
    setIndiceAtivo(0)
  }, [busca])

  useEffect(() => {
    const el = itensRef.current[indiceAtivo]
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" })
    }
  }, [indiceAtivo])

  const aoTeclar = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtrados.length === 0) return

    if (event.key === "ArrowDown") {
      event.preventDefault()
      setIndiceAtivo((atual) => (atual + 1) % filtrados.length)
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setIndiceAtivo((atual) => (atual - 1 + filtrados.length) % filtrados.length)
    } else if (event.key === "Enter") {
      event.preventDefault()
      filtrados[indiceAtivo]?.executar()
    }
  }

  let cursorGlobal = -1

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[560px]">
        <DialogTitle className="sr-only">Paleta de comandos</DialogTitle>
        <DialogDescription className="sr-only">
          Busque telas, contas, cartões ou ações rápidas do sistema.
        </DialogDescription>

        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3 pr-11">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Input
            ref={inputRef}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={aoTeclar}
            placeholder="Ir para uma tela, cartão, conta ou ação..."
            aria-label="Buscar comandos"
            className="h-8 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {filtrados.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              Nenhum comando encontrado para &ldquo;{busca}&rdquo;.
            </div>
          ) : (
            ORDEM_GRUPOS.map((grupo) => {
              const itensGrupo = filtrados.filter((c) => c.grupo === grupo)
              if (itensGrupo.length === 0) return null

              return (
                <div key={grupo} className="mb-2 last:mb-0">
                  <p className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {grupo}
                  </p>
                  <div className="space-y-0.5">
                    {itensGrupo.map((item) => {
                      cursorGlobal += 1
                      const indiceItem = cursorGlobal
                      const ativo = indiceItem === indiceAtivo
                      const Icone = item.icone

                      return (
                        <button
                          key={item.id}
                          ref={(el) => {
                            itensRef.current[indiceItem] = el
                          }}
                          type="button"
                          onMouseEnter={() => setIndiceAtivo(indiceItem)}
                          onClick={item.executar}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
                            ativo
                              ? "bg-elevated text-foreground"
                              : "text-fg-secondary hover:bg-elevated/60 hover:text-foreground"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={cn(
                                "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
                                ativo
                                  ? "border-gold/40 bg-gold/10 text-gold-line"
                                  : "border-border-subtle bg-surface text-fg-muted"
                              )}
                            >
                              <Icone className="h-3.5 w-3.5" aria-hidden />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {item.rotulo}
                              </p>
                              {item.apoio && (
                                <p className="truncate text-xs text-muted-foreground">
                                  {item.apoio}
                                </p>
                              )}
                            </div>
                          </div>

                          {item.atalho ? (
                            <kbd className="shrink-0 rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {item.atalho}
                            </kbd>
                          ) : (
                            <ArrowRight
                              className={cn(
                                "h-3.5 w-3.5 shrink-0 transition-opacity",
                                ativo ? "opacity-100 text-gold-line" : "opacity-0"
                              )}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })
          )}
        </div>
        <div className="hidden items-center justify-between border-t border-border px-4 py-2 text-[11px] text-muted-foreground sm:flex">
          <span>Use as setas para navegar</span>
          <span>Enter para abrir · Esc para fechar</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
