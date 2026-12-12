"use client"

import { useState } from "react"
import { Compass } from "lucide-react"
import { toast } from "sonner"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  OPCOES_TAMANHO_ZIMI,
  useZimiTamanho,
  type ZimiTamanhoPreset,
} from "@/hooks/use-zimi-tamanho"
import { cn } from "@/lib/utils"

const ESTADOS_PREVIA: { id: ZimiEstado; rotulo: string }[] = [
  { id: "no-rumo", rotulo: "No rumo" },
  { id: "boas-vindas", rotulo: "Boas-vindas" },
  { id: "destino", rotulo: "Destino" },
  { id: "desvio", rotulo: "Desvio" },
  { id: "analisando", rotulo: "Analisando" },
  { id: "dormindo", rotulo: "Dormindo" },
]

/**
 * Seletor de 4 tamanhos pré-definidos do mascote Zimi com prévia interativa
 * ao vivo na página /configuracoes (aba Geral).
 */
export function ZimiTamanhoConfig() {
  const { preset, opcao, definirPreset } = useZimiTamanho()
  const [estadoPrevia, setEstadoPrevia] = useState<ZimiEstado>("no-rumo")

  const selecionar = (novo: ZimiTamanhoPreset) => {
    if (novo === preset) return
    definirPreset(novo)
    const escolhido = OPCOES_TAMANHO_ZIMI.find((o) => o.id === novo)
    if (escolhido) {
      toast.success(`Tamanho do Zimi alterado para ${escolhido.rotulo}.`)
    }
  }

  return (
    <Card className="md:col-span-2">
      <CardHeader className="p-5 pb-4">
        <div className="flex items-center gap-3">
          <Compass className="h-5 w-5 text-gold-line" aria-hidden="true" />
          <div>
            <CardTitle role="heading" aria-level={2}>
              Mascote Zimi
            </CardTitle>
            <CardDescription>
              Escolha o tamanho do Zimi exibido nas telas. A mudança aplica na hora.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="grid grid-cols-1 gap-6 px-5 pb-5 lg:grid-cols-12">
        {/* 4 tamanhos pré-definidos */}
        <div className="space-y-3 lg:col-span-6">
          <p id="rotulo-tamanho-zimi" className="label text-muted-foreground">
            Tamanho nas telas
          </p>
          <div
            role="group"
            aria-labelledby="rotulo-tamanho-zimi"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {OPCOES_TAMANHO_ZIMI.map((item) => {
              const ativo = preset === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => selecionar(item.id)}
                  className={cn(
                    "flex min-h-[84px] cursor-pointer flex-col items-start justify-between gap-2 rounded-lg border p-3.5 text-left transition-colors duration-fast ease-az-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    ativo
                      ? "border-gold-line bg-elevated"
                      : "border-border bg-surface hover:bg-elevated"
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className={cn("text-sm", ativo ? "font-semibold text-foreground" : "font-medium text-fg-secondary")}>
                      {item.rotulo}
                    </span>
                    <span className="font-mono text-xs text-fg-muted">{item.desktop}px</span>
                  </div>
                  <span className="text-xs leading-snug text-fg-muted">{item.descricao}</span>
                </button>
              )
            })}
          </div>
          <p className="text-xs text-fg-muted">
            Clique no Zimi ao lado para testar as animações de cada estado.
          </p>
        </div>

        {/* Prévia interativa ao vivo */}
        <div className="flex flex-col justify-between gap-4 overflow-x-clip rounded-xl border border-border-subtle bg-canvas p-4 sm:p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <span className="label text-fg-muted">Prévia ao vivo</span>
            <span className="font-mono text-xs text-fg-secondary">
              {opcao.rotulo} · {opcao.desktop}px
            </span>
          </div>

          {/* Palco simulando a borda superior de um card */}
          <div className="relative flex min-h-[210px] flex-col items-center justify-end pt-8">
            <div className="relative z-10 -mb-2">
              <Zimi
                estado={estadoPrevia}
                tamanho={opcao.desktop}
                interativo
                pousado
                ignorarPreferencia
              />
            </div>
            <div className="w-full rounded-t-xl border border-b-0 border-border-subtle bg-surface px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-fg-secondary">Exemplo de card</span>
                <span className="font-mono text-xs text-fg-muted">Ponte de Comando</span>
              </div>
            </div>
          </div>

          {/* Seletor rápido de humor na prévia */}
          <div
            role="group"
            aria-label="Testar humor do Zimi na prévia"
            className="flex flex-wrap gap-1.5"
          >
            {ESTADOS_PREVIA.map((e) => {
              const ativo = estadoPrevia === e.id
              return (
                <button
                  key={e.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => setEstadoPrevia(e.id)}
                  className={cn(
                    "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-fast",
                    ativo
                      ? "border-gold-line bg-elevated text-foreground"
                      : "border-border-subtle bg-surface text-fg-secondary hover:bg-elevated hover:text-foreground"
                  )}
                >
                  {e.rotulo}
                </button>
              )
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
