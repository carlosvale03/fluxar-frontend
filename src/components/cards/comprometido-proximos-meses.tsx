"use client"

import { useEffect, useMemo, useState } from "react"
import { CalendarClock } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Valor } from "@/components/ui/valor"
import { nomeDoMes } from "@/lib/datas"
import { deCentavos, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import type { Invoice } from "@/types/cards"

interface ComprometidoProximosMesesProps {
  cardId?: string
  versao?: number
  className?: string
}

interface MesComprometido {
  chave: string
  month: number
  year: number
  centavos: number
}

function proximosMesesJanela(quantidade = 6): { month: number; year: number; chave: string }[] {
  const hoje = new Date()
  const baseMes = hoje.getMonth()
  const baseAno = hoje.getFullYear()
  const lista: { month: number; year: number; chave: string }[] = []

  for (let i = 0; i < quantidade; i++) {
    const data = new Date(baseAno, baseMes + i, 1)
    const month = data.getMonth() + 1
    const year = data.getFullYear()
    lista.push({
      month,
      year,
      chave: `${year}-${String(month).padStart(2, "0")}`,
    })
  }

  return lista
}

export function ComprometidoProximosMeses({ cardId, versao = 0, className }: ComprometidoProximosMesesProps) {
  const [faturas, setFaturas] = useState<Invoice[]>([])
  const [carregando, setCarregando] = useState(true)
  const [falhou, setFalhou] = useState(false)

  useEffect(() => {
    let ativo = true

    const carregar = async () => {
      try {
        setCarregando(true)
        setFalhou(false)
        const endpoint = cardId ? `/credit-cards/${cardId}/invoices/` : "/invoices/"
        const res = await api.get<Invoice[] | { results?: Invoice[] }>(endpoint)
        if (!ativo) return
        const dados = res?.data
        const lista = Array.isArray(dados) ? dados : (dados?.results ?? [])
        setFaturas(lista)
      } catch {
        if (ativo) setFalhou(true)
      } finally {
        if (ativo) setCarregando(false)
      }
    }

    void carregar()
    return () => {
      ativo = false
    }
  }, [cardId, versao])

  const resumo = useMemo(() => {
    const janela = proximosMesesJanela(6)
    const mapa = new Map<string, MesComprometido>()
    for (const m of janela) {
      mapa.set(m.chave, { chave: m.chave, month: m.month, year: m.year, centavos: 0 })
    }

    for (const fatura of faturas) {
      if (fatura.status === "PAID") continue
      const chave = `${fatura.year}-${String(fatura.month).padStart(2, "0")}`
      const alvo = mapa.get(chave)
      if (!alvo) continue
      const valor = paraCentavos(fatura.total_amount)
      if (valor > 0) alvo.centavos += valor
    }

    const meses = Array.from(mapa.values())
    const totalCentavos = meses.reduce((acc, item) => acc + item.centavos, 0)
    const maiorCentavos = meses.reduce((max, item) => (item.centavos > max ? item.centavos : max), 0)

    return { meses, totalCentavos, maiorCentavos }
  }, [faturas])

  if (carregando || falhou || resumo.totalCentavos <= 0) {
    return null
  }

  return (
    <Card className={cn("mb-6 rounded-2xl border border-border/70 bg-card/80", className)}>
      <CardHeader className="flex flex-col gap-2 p-5 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="h-4 w-4 text-fg-secondary" aria-hidden="true" />
            <span>Comprometido nos próximos meses</span>
          </CardTitle>
          <CardDescription>
            Parcelas e lançamentos já em aberto nos próximos 6 meses
          </CardDescription>
        </div>
        <div className="sm:text-right">
          <p className="label text-muted-foreground">Total comprometido</p>
          <Valor valor={deCentavos(resumo.totalCentavos)} direcao="neutro" tamanho="l" />
        </div>
      </CardHeader>
      <CardContent className="p-5 pt-2">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {resumo.meses.map((item) => {
            const pct =
              resumo.maiorCentavos > 0
                ? Math.round((item.centavos / resumo.maiorCentavos) * 100)
                : 0
            return (
              <div
                key={item.chave}
                className="flex flex-col justify-between gap-2 rounded-md border border-border-subtle bg-surface p-3"
              >
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-xs font-medium capitalize text-foreground">
                    {nomeDoMes(item.month).slice(0, 3)}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">{item.year}</span>
                </div>
                <div className="space-y-1.5">
                  <Valor
                    valor={deCentavos(item.centavos)}
                    direcao="neutro"
                    className={item.centavos === 0 ? "text-xs text-muted-foreground" : "text-sm font-semibold"}
                  />
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
                    <div
                      className="h-full rounded-full bg-gold transition-all"
                      style={{ width: `${item.centavos > 0 ? Math.max(8, pct) : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
