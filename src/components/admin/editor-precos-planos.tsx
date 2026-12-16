"use client"

import { useEffect, useState } from "react"
import { Loader2, Save } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { MoneyInput } from "@/components/ui/money-input"
import { useAuth } from "@/contexts/auth-context"
import { nomeDoPlano } from "@/hooks/use-plan"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import type { MudancaDosPlanos } from "@/services/admin"
import { PLANOS, type Plano, type PrecosDosPlanos } from "@/types/planos"

interface EditorPrecosPlanosProps {
  precos: PrecosDosPlanos
  aoMudar: (mudanca: MudancaDosPlanos) => Promise<void>
}

interface ValoresEditaveis {
  mensal: string
  anual: string
}

function paraNumero(valor: string): number {
  const numero = Number(valor)
  return Number.isFinite(numero) ? numero : 0
}

export function EditorPrecosPlanos({ precos, aoMudar }: EditorPrecosPlanosProps) {
  const { user } = useAuth()
  const [valores, setValores] = useState<Record<Plano, ValoresEditaveis>>(() => ({
    COMMON: { mensal: precos.COMMON.monthly_price, anual: precos.COMMON.annual_monthly_price },
    ESSENTIAL: { mensal: precos.ESSENTIAL.monthly_price, anual: precos.ESSENTIAL.annual_monthly_price },
    PREMIUM: { mensal: precos.PREMIUM.monthly_price, anual: precos.PREMIUM.annual_monthly_price },
    PREMIUM_PLUS: { mensal: precos.PREMIUM_PLUS.monthly_price, anual: precos.PREMIUM_PLUS.annual_monthly_price },
  }))
  const [salvandoPlano, setSalvandoPlano] = useState<Plano | null>(null)

  useEffect(() => {
    setValores({
      COMMON: { mensal: precos.COMMON.monthly_price, anual: precos.COMMON.annual_monthly_price },
      ESSENTIAL: { mensal: precos.ESSENTIAL.monthly_price, anual: precos.ESSENTIAL.annual_monthly_price },
      PREMIUM: { mensal: precos.PREMIUM.monthly_price, anual: precos.PREMIUM.annual_monthly_price },
      PREMIUM_PLUS: { mensal: precos.PREMIUM_PLUS.monthly_price, anual: precos.PREMIUM_PLUS.annual_monthly_price },
    })
  }, [precos])

  // Defesa extra no cliente: só renderiza controles para administradores
  if (user?.role !== "ADMIN") {
    return null
  }

  const atualizarCampo = (plano: Plano, campo: keyof ValoresEditaveis, valor: string | null) => {
    setValores((atuais) => ({
      ...atuais,
      [plano]: {
        ...atuais[plano],
        [campo]: valor ?? "0.00",
      },
    }))
  }

  const salvarPlano = async (plano: Plano) => {
    const atual = valores[plano]
    const mensal = paraNumero(atual.mensal)
    const anual = paraNumero(atual.anual)

    if (mensal < 0 || anual < 0) {
      toast.error("Os valores dos planos não podem ser negativos.")
      return
    }
    if (anual > mensal) {
      toast.error("O valor mensal no plano anual não pode ser maior que o valor mensal.")
      return
    }

    try {
      setSalvandoPlano(plano)
      await aoMudar({
        plan: plano,
        monthly_price: mensal.toFixed(2),
        annual_monthly_price: anual.toFixed(2),
      })
      toast.success(`Valores do plano ${nomeDoPlano(plano)} atualizados.`)
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível salvar os valores do plano. Tente de novo." })
    } finally {
      setSalvandoPlano(null)
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border">
        <CardTitle className="display-m">Valores dos planos</CardTitle>
        <CardDescription>
          Preços exibidos na página de planos para todos os usuários. Alterações ficam registradas no log de auditoria.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {PLANOS.map((plano) => {
            const editavel = plano !== "COMMON"
            const atual = valores[plano]
            const original = precos[plano]
            const mensalNum = paraNumero(atual.mensal)
            const anualNum = paraNumero(atual.anual)
            const anualTotal = (anualNum * 12).toFixed(2)
            const desconto = mensalNum > 0 && anualNum <= mensalNum
              ? Math.round((1 - anualNum / mensalNum) * 100)
              : 0
            const alterou = editavel && (
              mensalNum.toFixed(2) !== Number(original.monthly_price).toFixed(2)
              || anualNum.toFixed(2) !== Number(original.annual_monthly_price).toFixed(2)
            )
            const salvando = salvandoPlano === plano

            return (
              <div
                key={plano}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface/60 p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{nomeDoPlano(plano)}</span>
                    {!editavel ? (
                      <Badge variant="secondary">Gratuito</Badge>
                    ) : desconto > 0 ? (
                      <Badge variant="destino">-{desconto}% no anual</Badge>
                    ) : null}
                  </div>

                  {!editavel ? (
                    <div className="space-y-1 text-xs text-muted-foreground">
                      <p className="font-mono text-base font-semibold text-foreground">R$ 0,00</p>
                      <p>O plano Comum é sempre gratuito.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <Label htmlFor={`preco-mensal-${plano}`} className="text-xs text-muted-foreground">
                          Mensal (R$/mês)
                        </Label>
                        <MoneyInput
                          id={`preco-mensal-${plano}`}
                          aria-label={`Valor mensal do plano ${nomeDoPlano(plano)}`}
                          variante="compacto"
                          value={atual.mensal}
                          onValueChange={(v) => atualizarCampo(plano, "mensal", v)}
                          disabled={salvando}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor={`preco-anual-${plano}`} className="text-xs text-muted-foreground">
                          Anual (equiv./mês)
                        </Label>
                        <MoneyInput
                          id={`preco-anual-${plano}`}
                          aria-label={`Valor anual mensal do plano ${nomeDoPlano(plano)}`}
                          variante="compacto"
                          value={atual.anual}
                          onValueChange={(v) => atualizarCampo(plano, "anual", v)}
                          disabled={salvando}
                        />
                      </div>

                      <p className="text-xs text-muted-foreground">
                        Cobrança anual: <span className="font-mono text-foreground">{formatarMoeda(anualTotal)}</span>/ano
                      </p>
                    </div>
                  )}
                </div>

                {editavel && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => salvarPlano(plano)}
                    disabled={!alterou || salvando}
                    className="w-full"
                  >
                    {salvando ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Salvar valores
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
