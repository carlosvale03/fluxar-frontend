"use client"

import Link from "next/link"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import { ArrowRight, Compass, MessageCircle, RotateCcw, X } from "lucide-react"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { useZimiTamanho } from "@/hooks/use-zimi-tamanho"
import { formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { ActionCenterReport, DashboardReport } from "@/types/reports"

export type ZimiPonto = "indicadores" | "saude" | "rotas" | "destinos" | "credito"

export interface ZimiLeitura {
  ponto: ZimiPonto
  estado: ZimiEstado
  titulo: string
  mensagem: string
  acao?: {
    rotulo: string
    href: string
  }
}

/**
 * Gera leituras contextuais reais a partir do DashboardReport para cada
 * ponto onde o Zimi pode pousar na Ponte de Comando.
 * Tom de voz segue PRODUCT.md §2: direto, sóbrio, sem emoji e sem exclamação.
 */
export function construirLeiturasDoZimi(
  report: DashboardReport,
  temDadosNoMes: boolean,
  actionCenter?: ActionCenterReport | null
): Record<ZimiPonto, ZimiLeitura> {
  const resumo = report.summary
  const acima = report.budgets?.over_limit_count ?? 0
  const perto = report.budgets?.near_limit_count ?? 0
  const ok = report.budgets?.ok_count ?? 0
  const totalRotas = acima + perto + ok

  const taxaEconomia = resumo.savings_rate
  const score = resumo.financial_score ?? 0
  const faturasCentavos = paraCentavos(resumo.total_current_invoices ?? "0.00")
  const limiteCentavos = paraCentavos(resumo.total_credit_limit ?? "0.00")
  const usoLimite = limiteCentavos > 0 ? Math.round((faturasCentavos / limiteCentavos) * 100) : 0

  const rotaEstourada = actionCenter?.over_limit_budgets?.[0]
  const rotaFolga = actionCenter?.best_slack_budget
  const pendentes = actionCenter?.pending_transactions
  const salarioPendente = actionCenter?.salary_pending
  const faturaProxima = actionCenter?.upcoming_invoices?.[0]
  const diasSemLancar = actionCenter?.days_without_entry

  // 1. Poleiro principal (Indicadores / Posição)
  let indicadores: ZimiLeitura
  if (!temDadosNoMes) {
    indicadores = {
      ponto: "indicadores",
      estado: "boas-vindas",
      titulo: "Comece pelo essencial",
      mensagem: "Importe um extrato ou divida seu salário na Partilha para acender o mês.",
      acao: { rotulo: "Importar extrato", href: "/importar" },
    }
  } else if (salarioPendente && salarioPendente.count > 0) {
    indicadores = {
      ponto: "indicadores",
      estado: "analisando",
      titulo: "Salário aguardando Partilha",
      mensagem: `Você recebeu ${formatarMoeda(salarioPendente.total_amount)} sem divisão ainda. Separe os potes antes de gastar.`,
      acao: {
        rotulo: "Fazer Partilha",
        href: salarioPendente.first_id ? `/salario?dividir=${salarioPendente.first_id}` : "/salario",
      },
    }
  } else if (pendentes && pendentes.count > 0) {
    indicadores = {
      ponto: "indicadores",
      estado: "desvio",
      titulo: `${pendentes.count} ${pendentes.count === 1 ? "conta pendente" : "contas pendentes"}`,
      mensagem: `Somam ${formatarMoeda(pendentes.total_amount)} vencendo hoje ou em atraso. Confirme no sino acima.`,
      acao: { rotulo: "Abrir Diário", href: "/transacoes" },
    }
  } else if (acima > 0) {
    indicadores = {
      ponto: "indicadores",
      estado: "desvio",
      titulo: rotaEstourada ? `Desvio em ${rotaEstourada.category_name}` : "Atenção ao desvio",
      mensagem: rotaEstourada
        ? rotaFolga
          ? `${rotaEstourada.category_name} passou ${formatarMoeda(rotaEstourada.over_amount)}. Você tem ${formatarMoeda(rotaFolga.remaining_amount)} livres em ${rotaFolga.category_name}.`
          : `${rotaEstourada.category_name} passou ${formatarMoeda(rotaEstourada.over_amount)} (${Math.round(rotaEstourada.usage_pct)}% da rota).`
        : `${acima} ${acima === 1 ? "rota passou" : "rotas passaram"} do limite neste mês. Veja onde corrigir.`,
      acao: { rotulo: "Ver rotas", href: "/orcamentos" },
    }
  } else if (typeof diasSemLancar === "number" && diasSemLancar >= 3) {
    indicadores = {
      ponto: "indicadores",
      estado: "analisando",
      titulo: `${diasSemLancar} dias sem lançamentos`,
      mensagem: "Use o atalho L para fechar o dia em lote ou confira seus saldos em Contas.",
      acao: { rotulo: "Conferir saldos", href: "/contas" },
    }
  } else if (typeof taxaEconomia === "number" && taxaEconomia >= 20) {
    indicadores = {
      ponto: "indicadores",
      estado: "destino",
      titulo: "Mês no rumo",
      mensagem: `Você economizou ${formatarPercentual(taxaEconomia)} das entradas até aqui.`,
      acao: { rotulo: "Ver destinos", href: "/metas" },
    }
  } else if (faturasCentavos > 0 && usoLimite >= 70) {
    indicadores = {
      ponto: "indicadores",
      estado: "analisando",
      titulo: "Faturas em foco",
      mensagem: `As faturas do mês somam ${formatarMoeda(resumo.total_current_invoices)} (${usoLimite}% do limite).`,
      acao: { rotulo: "Ver cartões", href: "/cartoes" },
    }
  } else {
    indicadores = {
      ponto: "indicadores",
      estado: "no-rumo",
      titulo: "Leitura do mês",
      mensagem: `Resultado do mês em ${formatarMoeda(resumo.net_result ?? "0.00")} com saldo líquido de ${formatarMoeda(resumo.total_liquid_balance ?? resumo.total_balance ?? "0.00")}.`,
      acao: { rotulo: "Abrir Diário", href: "/transacoes" },
    }
  }

  // 2. Saúde do Rumo (Bússola)
  const saude: ZimiLeitura = !temDadosNoMes
    ? {
        ponto: "saude",
        estado: "dormindo",
        titulo: "Bússola aguardando dados",
        mensagem: "Assim que registrar entradas ou rotas, calculo seu índice de rumo aqui.",
        acao: { rotulo: "Abrir Partilha", href: "/salario" },
      }
    : score >= 75
      ? {
          ponto: "saude",
          estado: "destino",
          titulo: `Rumo sólido (${Math.round(score)}/100)`,
          mensagem: "Economia, liquidez e rotas estão equilibradas neste período.",
          acao: { rotulo: "Ver Cartas", href: "/relatorios" },
        }
      : score >= 45
        ? {
            ponto: "saude",
            estado: "analisando",
            titulo: `Rumo em atenção (${Math.round(score)}/100)`,
            mensagem: "Ajustar as rotas mais apertadas ajuda a elevar sua folga mensal.",
            acao: { rotulo: "Revisar rotas", href: "/orcamentos" },
          }
        : {
            ponto: "saude",
            estado: "desvio",
            titulo: `Desvio elevado (${Math.round(score)}/100)`,
            mensagem: "Saídas e compromissos estão pressionando o saldo deste mês.",
            acao: { rotulo: "Ver rotas", href: "/orcamentos" },
          }

  // 3. Rotas (Orçamentos)
  const rotas: ZimiLeitura =
    totalRotas === 0
      ? {
          ponto: "rotas",
          estado: "boas-vindas",
          titulo: "Sem rotas traçadas",
          mensagem: "Defina limites por categoria para acompanhar o desvio antes do fim do mês.",
          acao: { rotulo: "Configurar Rotas", href: "/orcamentos" },
        }
      : acima > 0
        ? {
            ponto: "rotas",
            estado: "desvio",
            titulo: rotaEstourada
              ? `${rotaEstourada.category_name} (+${formatarMoeda(rotaEstourada.over_amount)})`
              : `${acima} ${acima === 1 ? "rota" : "rotas"} acima do limite`,
            mensagem: rotaEstourada && rotaFolga
              ? `Você tem ${formatarMoeda(rotaFolga.remaining_amount)} livres em ${rotaFolga.category_name} para compensar.`
              : perto > 0
                ? `Além disso, ${perto} ${perto === 1 ? "está" : "estão"} perto do limite.`
                : "Redirecione o que sobra em outras rotas para fechar no azul.",
            acao: { rotulo: "Corrigir rotas", href: "/orcamentos" },
          }
        : perto > 0
          ? {
              ponto: "rotas",
              estado: "analisando",
              titulo: `${perto} ${perto === 1 ? "rota" : "rotas"} perto do limite`,
              mensagem: "Ainda dentro do plano, mas vale segurar os próximos lançamentos.",
              acao: { rotulo: "Ver rotas", href: "/orcamentos" },
            }
          : {
              ponto: "rotas",
              estado: "no-rumo",
              titulo: "Todas as rotas no limite",
              mensagem: `${ok} ${ok === 1 ? "rota acompanhada" : "rotas acompanhadas"} sem estouro até o momento.`,
              acao: { rotulo: "Ver rotas", href: "/orcamentos" },
            }

  // 4. Destinos (Metas)
  const ativos = report.goals?.active_count ?? 0
  const progresso = report.goals?.average_progress ?? 0
  const destinos: ZimiLeitura =
    ativos === 0
      ? {
          ponto: "destinos",
          estado: "boas-vindas",
          titulo: "Nenhum destino ativo",
          mensagem: "Criar um destino ajuda a dar propósito para o que sobra na Partilha.",
          acao: { rotulo: "Definir destino", href: "/metas" },
        }
      : progresso >= 80
        ? {
            ponto: "destinos",
            estado: "destino",
            titulo: "Chegando lá",
            mensagem: `Seus ${ativos} destinos estão com ${progresso.toFixed(0)}% de progresso médio.`,
            acao: { rotulo: "Ver destinos", href: "/metas" },
          }
        : {
            ponto: "destinos",
            estado: "no-rumo",
            titulo: `${ativos} ${ativos === 1 ? "destino" : "destinos"} em curso`,
            mensagem: `Progresso médio em ${progresso.toFixed(1).replace(".", ",")}%. Aportes mensais mantêm o ritmo.`,
            acao: { rotulo: "Ver destinos", href: "/metas" },
          }

  // 5. Gestão de Crédito
  const qtdCartoes = report.credit_cards?.length ?? 0
  const credito: ZimiLeitura =
    qtdCartoes === 0
      ? {
          ponto: "credito",
          estado: "boas-vindas",
          titulo: "Nenhum cartão cadastrado",
          mensagem: "Cadastre seus cartões para enxergar faturas futuras e limite livre.",
          acao: { rotulo: "Abrir Cartões", href: "/cartoes" },
        }
      : faturaProxima
        ? {
            ponto: "credito",
            estado: faturaProxima.days_to_due <= 2 ? "desvio" : "analisando",
            titulo: `Fatura ${faturaProxima.card_name}`,
            mensagem:
              faturaProxima.days_to_due < 0
                ? `${formatarMoeda(faturaProxima.total_amount)} venceu há ${Math.abs(faturaProxima.days_to_due)}d.`
                : faturaProxima.days_to_due === 0
                  ? `${formatarMoeda(faturaProxima.total_amount)} vence hoje.`
                  : `${formatarMoeda(faturaProxima.total_amount)} vence em ${faturaProxima.days_to_due}d.`,
            acao: { rotulo: "Abrir fatura", href: `/cartoes/${faturaProxima.card_id}` },
          }
        : usoLimite >= 70
        ? {
            ponto: "credito",
            estado: "desvio",
            titulo: `Limite em ${usoLimite}%`,
            mensagem: `Faturas do mês somam ${formatarMoeda(resumo.total_current_invoices)} de ${formatarMoeda(resumo.total_credit_limit)}.`,
            acao: { rotulo: "Gerenciar cartões", href: "/cartoes" },
          }
        : {
            ponto: "credito",
            estado: "no-rumo",
            titulo: `${qtdCartoes} ${qtdCartoes === 1 ? "cartão ativo" : "cartões ativos"}`,
            mensagem:
              limiteCentavos > 0
                ? `Uso atual em ${usoLimite}% do limite total disponível.`
                : "Faturas acompanhadas sem alerta de limite.",
            acao: { rotulo: "Ver cartões", href: "/cartoes" },
          }

  return { indicadores, saude, rotas, destinos, credito }
}

interface ZimiPousadoProps {
  leitura: ZimiLeitura
  balaoAberto: boolean
  voando?: boolean
  ladoBalao?: "esquerda" | "direita"
  onToggleBalao: () => void
  onVoltarAoTopo?: () => void
  /** Compacto quando pousa no canto superior de um card menor */
  compacto?: boolean
  className?: string
}

/**
 * Mascote Zimi pousado em camada absoluta sobre a borda superior de um bloco/card,
 * sem empurrar nem deslocar nenhuma seção do layout.
 * Usa layoutId compartilhado para voar suavemente entre os cards.
 */
export function ZimiPousado({
  leitura,
  balaoAberto,
  voando = false,
  ladoBalao = "esquerda",
  onToggleBalao,
  onVoltarAoTopo,
  compacto = false,
  className,
}: ZimiPousadoProps) {
  const reduced = useReducedMotion()
  const { opcao: tamanhoConfig } = useZimiTamanho()
  const balaoADireita = ladoBalao === "direita"
  const tamanhoDesktop = compacto ? tamanhoConfig.compacto : tamanhoConfig.desktop
  const tamanhoMobile = compacto ? Math.round(tamanhoConfig.mobile * 0.88) : tamanhoConfig.mobile

  return (
    <motion.div
      layout={reduced ? undefined : "position"}
      layoutId={reduced ? undefined : "zimi-pousado-palco"}
      transition={reduced ? { duration: 0 } : { duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "pointer-events-none absolute right-2 z-30 flex max-w-[calc(100%-1rem)] items-end gap-2.5 sm:right-3 sm:gap-3",
        compacto ? "bottom-[calc(100%-6px)]" : "bottom-[calc(100%-8px)]",
        balaoADireita ? "flex-row-reverse" : "flex-row",
        className
      )}
    >
      <AnimatePresence mode="wait">
        {balaoAberto && (
          <motion.div
            key={`${leitura.ponto}-${leitura.titulo}`}
            initial={reduced ? false : { opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            role="status"
            aria-live="polite"
            className={cn(
              "pointer-events-auto relative mb-3 rounded-xl border border-border-strong bg-elevated/95 px-3 py-2.5 text-left shadow-[0_10px_28px_rgba(11,18,32,0.12)] backdrop-blur-sm sm:px-3.5 dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]",
              compacto
                ? "w-[min(215px,calc(100vw-8.5rem))] sm:w-[250px]"
                : "w-[min(230px,calc(100vw-8.5rem))] sm:w-[270px] lg:w-[290px]"
            )}
          >
            {/* Cauda do balão apontando para o Zimi na distância padrão */}
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute bottom-4 h-3 w-3 rotate-45 border-border-strong bg-elevated",
                balaoADireita ? "-left-[6px] border-b border-l" : "-right-[6px] border-r border-t"
              )}
            />

            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">{leitura.titulo}</p>
              <div className="flex shrink-0 items-center gap-0.5">
                {onVoltarAoTopo && leitura.ponto !== "indicadores" && (
                  <button
                    type="button"
                    onClick={onVoltarAoTopo}
                    aria-label="Voltar Zimi para o topo"
                    title="Voltar para o topo"
                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-fg-muted transition-colors duration-fast hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleBalao}
                  aria-label="Recolher fala do Zimi"
                  title="Recolher balão"
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-fg-muted transition-colors duration-fast hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <p className="mt-1 text-xs leading-relaxed text-fg-secondary">{leitura.mensagem}</p>

            {leitura.acao && (
              <Link
                href={leitura.acao.href}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-gold-line transition-colors duration-fast hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {leitura.acao.rotulo}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Zimi pousado: clicar no Zimi faz apenas a animação dele; clicar no ícone de balão abre a fala */}
      <div className="pointer-events-auto relative shrink-0">
        {!balaoAberto && (
          <button
            type="button"
            onClick={onToggleBalao}
            aria-expanded={false}
            aria-label="Abrir fala do Zimi"
            title="Abrir fala do Zimi"
            className={cn(
              "absolute top-1 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border-strong bg-elevated text-gold-line shadow-sm transition-transform duration-fast hover:scale-105 hover:border-gold/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              balaoADireita ? "-right-2" : "-left-2"
            )}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <div className="hidden sm:block">
          <Zimi
            estado={leitura.estado}
            tamanho={tamanhoDesktop}
            interativo
            pousado
            voando={voando}
            ignorarPreferencia
          />
        </div>
        <div className="sm:hidden">
          <Zimi
            estado={leitura.estado}
            tamanho={tamanhoMobile}
            interativo
            pousado
            voando={voando}
            ignorarPreferencia
          />
        </div>
      </div>
    </motion.div>
  )
}

interface BotaoChamarZimiProps {
  ativo: boolean
  rotulo: string
  onClick: () => void
  className?: string
}

/**
 * Gatilho discreto nos cards para chamar o Zimi até o topo daquele bloco.
 * Quando o Zimi já está pousado ali, o botão some para não poluir.
 */
export function BotaoChamarZimi({ ativo, rotulo, onClick, className }: BotaoChamarZimiProps) {
  if (ativo) return null
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Chamar Zimi para analisar ${rotulo}`}
      title={`Ouvir o Zimi sobre ${rotulo}`}
      className={cn(
        "relative z-10 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border-subtle bg-elevated/70 px-2.5 py-1 text-xs font-medium text-fg-secondary transition-colors duration-fast hover:border-gold/40 hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <Compass className="h-3.5 w-3.5 text-gold-line" aria-hidden="true" />
      <span className="hidden sm:inline">Zimi</span>
    </button>
  )
}
