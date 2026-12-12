"use client"

import { useEffect, useState } from "react"
import { Check, Info, Minus } from "lucide-react"
import { CrownSimple, ShieldCheck, Sparkle } from "@phosphor-icons/react"

import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { Zimi } from "@/components/brand/zimi"
import { descricaoDaTrava, nomeDaTrava } from "@/components/planos/nomes-dos-recursos"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { nomeDoPlano, usePlan } from "@/hooks/use-plan"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import { PLANOS, type Plano, type TravaDoCatalogo, type ValorDaTrava } from "@/types/planos"

interface PlanosDaApi {
  plan: Plano
  catalog: TravaDoCatalogo[]
}

interface CardDePlano {
  plano: Plano
  subtitulo: string
  mensal: string
  anual: string
  anualTotal: string
  destaque?: boolean
  itens: string[]
}

const CARDS_DE_PLANO: CardDePlano[] = [
  {
    plano: "COMMON",
    subtitulo: "Para manter o registro essencial após os 14 dias de teste.",
    mensal: "R$ 0",
    anual: "R$ 0",
    anualTotal: "Sem cobrança e sem anúncios de terceiros",
    itens: [
      "1 Carteira + 1 Conta Corrente e 1 cartão (até 2x)",
      "Até 5 lançamentos por dia no Diário de Bordo",
      "Categorias padrão do sistema e Rotas básicas",
    ],
  },
  {
    plano: "ESSENTIAL",
    subtitulo: "Mais fôlego no dia a dia, sem travas de lançamentos e com Partilha.",
    mensal: "R$ 6,90",
    anual: "R$ 5,90",
    anualTotal: "R$ 70,80/ano · economia no anual",
    itens: [
      "Até 4 contas (qualquer tipo) e 2 cartões sem limite de parcelas",
      "Lançamentos ilimitados no dia + recorrências e calendário",
      "Partilha do salário, até 10 categorias próprias e 5 marcadores",
      "1 Destino (meta financeira) ativo",
    ],
  },
  {
    plano: "PREMIUM",
    subtitulo: "O método completo: importações, vínculos e limites liberados.",
    mensal: "R$ 14,90",
    anual: "R$ 11,90",
    anualTotal: "R$ 142,80/ano · lote fundador",
    destaque: true,
    itens: [
      "Contas, cartões, categorias e marcadores ilimitados",
      "Partilha completa do salário + vínculos entre lançamentos",
      "Importação ilimitada de extratos OFX, CSV e XLSX",
      "Até 3 Destinos (metas financeiras)",
    ],
  },
  {
    plano: "PREMIUM_PLUS",
    subtitulo: "Escala total, análises profundas e exportação livre dos dados.",
    mensal: "R$ 24,90",
    anual: "R$ 19,90",
    anualTotal: "R$ 238,80/ano · lote fundador",
    itens: [
      "Tudo do Premium, sem limite de metas",
      "Cartas avançadas, comparação mensal e monitor de foco",
      "Personalização da Ponte de Comando e análise por marcadores",
      "Exportação completa em PDF e XLSX",
    ],
  },
]

// PERM-27: o que cada plano libera, pela configuração atual do painel, com o
// plano do usuário em destaque.
export default function PlanosPage() {
  const { liberacaoDeTestes, trialAtivo, diasRestantesDoTrial } = usePlan()
  const [dados, setDados] = useState<PlanosDaApi | null>(null)
  const [ciclo, setCiclo] = useState<"anual" | "mensal">("anual")

  const carregar = async () => {
    try {
      const response = await api.get<PlanosDaApi>("/plans/")
      setDados(response.data)
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar os planos.", tentarDeNovo: carregar })
    }
  }

  useEffect(() => {
    carregar()
  }, [])

  const recursos = dados?.catalog.filter((trava) => trava.type === "feature") ?? []
  const limites = dados?.catalog.filter((trava) => trava.type === "limit") ?? []

  return (
    <div className="container mx-auto max-w-7xl space-y-6 px-4 py-8">
      <CabecalhoDePagina titulo="Planos" apoio="O que cada plano do Azimute libera" />

      {liberacaoDeTestes && (
        <Alert variant="info">
          <Info className="h-4 w-4" aria-hidden="true" />
          <AlertDescription>Todos os recursos estão liberados durante a fase de testes.</AlertDescription>
        </Alert>
      )}

      {/* Banner de Trial de 14 dias sem cartão */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-gold/30 bg-surface p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <Zimi estado={trialAtivo ? "boas-vindas" : "no-rumo"} tamanho={52} interativo />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label inline-flex items-center gap-1 text-gold-line">
                <Sparkle size={14} weight="duotone" aria-hidden="true" />
                14 dias grátis do Premium completo
              </span>
              {trialAtivo && (
                <Badge variant="destino">
                  Restam {diasRestantesDoTrial} {diasRestantesDoTrial === 1 ? "dia" : "dias"}
                </Badge>
              )}
            </div>
            <p className="text-sm font-medium text-foreground">
              {trialAtivo
                ? "Seu teste completo do Premium está ativo — sem cartão cadastrado e sem anúncios."
                : "Todo cadastro começa com 14 dias de Premium completo, sem pedir cartão e sem anúncios."}
            </p>
            <p className="text-xs text-fg-secondary">
              Matriz transparente: garantia de 7 dias após cobrança e exportação livre dos seus dados a qualquer momento.
            </p>
          </div>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-border-subtle bg-elevated p-1 sm:self-center">
          <Button
            type="button"
            size="sm"
            variant={ciclo === "anual" ? "default" : "ghost"}
            onClick={() => setCiclo("anual")}
            className="h-8 text-xs"
          >
            Anual (-20%)
          </Button>
          <Button
            type="button"
            size="sm"
            variant={ciclo === "mensal" ? "default" : "ghost"}
            onClick={() => setCiclo("mensal")}
            className="h-8 text-xs"
          >
            Mensal
          </Button>
        </div>
      </div>

      {/* Cards de resumo dos 4 planos */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {CARDS_DE_PLANO.map((card) => {
          const doUsuario = dados?.plan === card.plano
          const valor = ciclo === "anual" ? card.anual : card.mensal
          return (
            <Card
              key={card.plano}
              className={cn(
                "flex flex-col justify-between transition-colors",
                card.destaque && "border-gold/50 shadow-[0_0_0_1px_rgba(245,165,36,0.18)]",
              )}
            >
              <CardHeader className="space-y-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    {card.destaque && <CrownSimple size={18} weight="duotone" className="text-gold-line" aria-hidden="true" />}
                    {nomeDoPlano(card.plano)}
                  </CardTitle>
                  {doUsuario ? (
                    <Badge variant="destino">Seu plano</Badge>
                  ) : card.destaque ? (
                    <Badge variant="default">Recomendado</Badge>
                  ) : null}
                </div>
                <CardDescription className="min-h-10 text-xs leading-relaxed">{card.subtitulo}</CardDescription>
                <div className="pt-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="display-l font-mono tabular-nums text-foreground">{valor}</span>
                    {card.plano !== "COMMON" && <span className="text-xs text-fg-muted">/mês</span>}
                  </div>
                  <p className="mt-1 text-xs text-fg-muted">
                    {ciclo === "anual" || card.plano === "COMMON" ? card.anualTotal : "Cobrança mensal sem fidelidade"}
                  </p>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5 p-5 pt-0">
                <ul className="space-y-2 text-xs text-fg-secondary">
                  {card.itens.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-inflow" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {!dados ? (
        <div role="status" className="space-y-3 rounded-lg border border-border bg-card p-5">
          <span className="sr-only">Carregando os planos</span>
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-36" />
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <CardHeader className="p-5 pb-3">
            <CardTitle role="heading" aria-level={2}>Recursos e limites</CardTitle>
            <CardDescription className="flex items-center gap-1.5">
              <ShieldCheck size={15} weight="duotone" className="text-inflow" aria-hidden="true" />
              Seu plano atual: {nomeDoPlano(dados.plan)}
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto p-5 pt-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-3 pr-4">
                    <span className="sr-only">Recurso</span>
                  </th>
                  {PLANOS.map((plano) => {
                    const doUsuario = plano === dados.plan
                    return (
                      <th
                        key={plano}
                        aria-current={doUsuario ? "true" : undefined}
                        className={cn(
                          "label px-4 py-3 text-center text-muted-foreground",
                          doUsuario && "border-b-2 border-gold-line text-foreground",
                        )}
                      >
                        {nomeDoPlano(plano)}
                        {doUsuario && (
                          <Badge variant="destino" className="ml-2">Seu plano</Badge>
                        )}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <Grupo titulo="Recursos" />
                {recursos.map((trava) => (
                  <Linha key={trava.key} trava={trava} planoDoUsuario={dados.plan} />
                ))}
                <Grupo titulo="Limites" />
                {limites.map((trava) => (
                  <Linha key={trava.key} trava={trava} planoDoUsuario={dados.plan} />
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function Grupo({ titulo }: { titulo: string }) {
  return (
    <tr>
      <td colSpan={PLANOS.length + 1} className="label pb-2 pt-6 text-gold-line">
        {titulo}
      </td>
    </tr>
  )
}

function Linha({ trava, planoDoUsuario }: { trava: TravaDoCatalogo; planoDoUsuario: Plano }) {
  return (
    <tr>
      <td className="py-3 pr-4">
        <p className="font-medium text-foreground">{nomeDaTrava(trava)}</p>
        <p className="text-xs text-muted-foreground">{descricaoDaTrava(trava)}</p>
      </td>
      {PLANOS.map((plano) => (
        <td
          key={plano}
          className={cn("px-4 py-3 text-center", plano === planoDoUsuario && "bg-elevated")}
        >
          <Valor valor={trava.values[plano]} />
        </td>
      ))}
    </tr>
  )
}

function Valor({ valor }: { valor: ValorDaTrava }) {
  if (typeof valor === "boolean") {
    return valor ? (
      <span className="inline-flex items-center gap-1 text-inflow">
        <Check className="h-4 w-4" aria-hidden />
        <span className="sr-only">Incluído</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Minus className="h-4 w-4" aria-hidden />
        <span className="sr-only">Não incluído</span>
      </span>
    )
  }
  return <span className="font-mono tabular-nums text-foreground">{valor.limit === null ? "Sem limite" : `Até ${valor.limit}`}</span>
}
