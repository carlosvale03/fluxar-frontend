"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AlertTriangle, CheckCircle2, Crown, Loader2, Lock } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useAuth } from "@/contexts/auth-context"
import { toast } from "sonner"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"

interface ContaElegivel {
  id: string
  name: string
  type: "WALLET" | "CHECKING" | "SAVINGS" | "INVESTMENT" | "PIGGY_BANK" | string
  balance: string
}

interface StatusAdequacao {
  required: boolean
  accounts_required: boolean
  categories_required: boolean
  active_accounts: ContaElegivel[]
  custom_categories_count: number
}

const ROTULO_TIPO: Record<string, string> = {
  WALLET: "Carteira",
  CHECKING: "Conta Corrente",
  SAVINGS: "Poupança",
  INVESTMENT: "Investimento",
  PIGGY_BANK: "Cofrinho",
}

export function ModalAdequacaoPlano() {
  const { user, refreshUser } = useAuth()
  const pathname = usePathname()

  const precisaAdequar = user?.access?.downgrade_required === true && pathname !== "/planos"
  const [dados, setDados] = useState<StatusAdequacao | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erroCarregamento, setErroCarregamento] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [carteiraId, setCarteiraId] = useState<string | null>(null)
  const [correnteId, setCorrenteId] = useState<string | null>(null)
  const [etapaConfirmacao, setEtapaConfirmacao] = useState(false)
  const [ciente, setCiente] = useState(false)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!precisaAdequar) {
      setDados(null)
      setErroCarregamento(false)
      setEtapaConfirmacao(false)
      setCiente(false)
      return
    }

    let ativo = true
    setCarregando(true)
    setErroCarregamento(false)
    api
      .get<StatusAdequacao>("/plans/downgrade-status/")
      .then((res) => {
        if (!ativo) return
        setDados(res.data)
        const primeiraCarteira = res.data.active_accounts.find((c) => c.type === "WALLET")
        const primeiraCorrente = res.data.active_accounts.find((c) => c.type === "CHECKING")
        setCarteiraId(primeiraCarteira?.id ?? null)
        setCorrenteId(primeiraCorrente?.id ?? null)
      })
      .catch((err) => {
        if (ativo) {
          setErroCarregamento(true)
          tratarErro(err, { mensagemPadrao: "Não foi possível carregar os dados de adequação." })
        }
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })

    return () => {
      ativo = false
    }
  }, [precisaAdequar, tentativa])

  const keepIds = useMemo(() => {
    const ids: string[] = []
    if (carteiraId) ids.push(carteiraId)
    if (correnteId) ids.push(correnteId)
    return ids
  }, [carteiraId, correnteId])

  if (!precisaAdequar) return null

  const contas = dados?.active_accounts ?? []
  const carteiras = contas.filter((c) => c.type === "WALLET")
  const correntes = contas.filter((c) => c.type === "CHECKING")
  const outrasContas = contas.filter((c) => c.type !== "WALLET" && c.type !== "CHECKING")
  const totalDesativadas = Math.max(0, contas.length - keepIds.length)

  const confirmarAdequacao = async () => {
    setEnviando(true)
    try {
      await api.post("/plans/adequar/", { keep_account_ids: keepIds })
      await refreshUser()
      toast.success("Conta adequada ao plano Comum. Seus dados históricos foram preservados.")
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível concluir a adequação." })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={precisaAdequar} onOpenChange={() => {}}>
      <DialogContent
        size="md"
        layout="formulario"
        semFechar
        className="bg-card p-0 text-card-foreground"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="space-y-2 rounded-t-none border-b border-border bg-gradient-to-b from-elevated/70 to-card p-6 sm:rounded-t-2xl">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-gold/50 text-gold-line">
              Fim do período de teste
            </Badge>
          </div>
          <DialogTitle className="display-m text-foreground">Adeque sua conta ao plano Comum</DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed text-muted-foreground">
            Seus 14 dias de teste Premium terminaram. Nada será apagado do seu histórico, mas no plano Comum ficam
            ativas no máximo <strong>1 Carteira</strong>, <strong>1 Conta Corrente</strong> e as{" "}
            <strong>categorias padrão</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 p-6">

        {carregando ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : erroCarregamento || !dados ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <AlertTriangle className="h-6 w-6 text-destructive" />
            <p className="text-sm text-muted-foreground">
              Não foi possível carregar suas contas para adequação. Verifique sua conexão e tente novamente.
            </p>
            <Button variant="outline" size="sm" onClick={() => setTentativa((n) => n + 1)}>
              Tentar de novo
            </Button>
          </div>
        ) : etapaConfirmacao ? (
          <div className="space-y-4 py-2">
            <Alert variant="destructive" className="border-destructive/50 bg-destructive/10">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Confirmação irreversível no plano Comum</AlertTitle>
              <AlertDescription className="mt-1 space-y-2 text-xs leading-relaxed">
                <p>
                  Ao confirmar,{" "}
                  {dados.accounts_required && totalDesativadas > 0
                    ? `${totalDesativadas} conta(s) excedente(s)`
                    : ""}
                  {dados.accounts_required && totalDesativadas > 0 && dados.categories_required ? " e " : ""}
                  {dados.categories_required
                    ? `${dados.custom_categories_count} categoria(s)/subcategoria(s) personalizada(s)`
                    : ""}{" "}
                  serão <strong>desativadas</strong>.
                </p>
                <p>
                  <strong>Você não poderá reativar esses itens enquanto estiver no plano Comum.</strong> Para
                  reativá-los no futuro, será necessário assinar o plano Essencial ou superior.
                </p>
              </AlertDescription>
            </Alert>

            <label
              htmlFor="ciente-adequacao"
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-muted/40 p-3 text-sm"
            >
              <Checkbox
                id="ciente-adequacao"
                checked={ciente}
                onCheckedChange={(v) => setCiente(v === true)}
                className="mt-0.5"
              />
              <span className="leading-snug">
                Entendo que as contas e categorias desativadas não poderão ser reativadas no plano Comum.
              </span>
            </label>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {dados.accounts_required && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold">Escolha as contas que continuam ativas</h4>
                  <span className="text-xs text-muted-foreground">
                    {keepIds.length} mantida(s) · {totalDesativadas} desativada(s)
                  </span>
                </div>

                {carteiras.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Carteira (máximo 1)</p>
                    <div className="grid gap-2">
                      {carteiras.map((conta) => {
                        const selecionada = carteiraId === conta.id
                        return (
                          <button
                            key={conta.id}
                            type="button"
                            onClick={() => setCarteiraId(selecionada ? null : conta.id)}
                            aria-pressed={selecionada}
                            className={cn(
                              "flex items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                              selecionada
                                ? "border-primary bg-primary/10"
                                : "border-border hover:bg-muted/50",
                            )}
                          >
                            <div className="flex items-center gap-2.5">
                              <CheckCircle2
                                className={cn("h-4 w-4", selecionada ? "text-primary" : "text-muted-foreground/40")}
                              />
                              <div>
                                <p className="font-medium">{conta.name}</p>
                                <p className="text-xs text-muted-foreground">Carteira</p>
                              </div>
                            </div>
                            <span className="font-mono text-xs tabular-nums">
                              {formatarMoeda(conta.balance)}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {correntes.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Conta Corrente (máximo 1)</p>
                    <div className="grid gap-2">
                      {correntes.map((conta) => {
                        const selecionada = correnteId === conta.id
                        return (
                          <button
                            key={conta.id}
                            type="button"
                            onClick={() => setCorrenteId(selecionada ? null : conta.id)}
                            aria-pressed={selecionada}
                            className={cn(
                              "flex items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                              selecionada
                                ? "border-primary bg-primary/10"
                                : "border-border hover:bg-muted/50",
                            )}
                          >
                            <div className="flex items-center gap-2.5">
                              <CheckCircle2
                                className={cn("h-4 w-4", selecionada ? "text-primary" : "text-muted-foreground/40")}
                              />
                              <div>
                                <p className="font-medium">{conta.name}</p>
                                <p className="text-xs text-muted-foreground">Conta Corrente</p>
                              </div>
                            </div>
                            <span className="font-mono text-xs tabular-nums">
                              {formatarMoeda(conta.balance)}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {outrasContas.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      Contas exclusivas de planos pagos (serão desativadas)
                    </p>
                    <div className="grid gap-1.5">
                      {outrasContas.map((conta) => (
                        <div
                          key={conta.id}
                          className="flex items-center justify-between rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
                        >
                          <div className="flex items-center gap-2">
                            <Lock className="h-3.5 w-3.5" />
                            <span>
                              {conta.name} · {ROTULO_TIPO[conta.type] ?? conta.type}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums">{formatarMoeda(conta.balance)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {dados.categories_required && (
              <Alert className="border-border bg-muted/40">
                <AlertTitle className="text-sm">Categorias personalizadas</AlertTitle>
                <AlertDescription className="text-xs text-muted-foreground">
                  Você possui <strong>{dados.custom_categories_count}</strong> categoria(s)/subcategoria(s) criada(s)
                  por você. Elas serão desativadas para manter apenas as categorias padrão do sistema. Seus
                  lançamentos antigos continuam preservados.
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        </div>

        <DialogFooter className="flex-col gap-2 border-t border-border bg-elevated/40 px-6 py-4 sm:flex-row sm:justify-between sm:rounded-b-2xl">
          <Button variant="outline" asChild className="gap-1.5">
            <Link href="/planos">
              <Crown className="h-4 w-4 text-gold-line" />
              Conhecer planos (a partir de R$ 5,90/mês)
            </Link>
          </Button>

          <div className="flex items-center justify-end gap-2">
            {etapaConfirmacao ? (
              <>
                <Button variant="ghost" onClick={() => setEtapaConfirmacao(false)} disabled={enviando}>
                  Voltar
                </Button>
                <Button variant="destructive" onClick={confirmarAdequacao} disabled={!ciente || enviando}>
                  {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Confirmar adequação
                </Button>
              </>
            ) : (
              <Button onClick={() => setEtapaConfirmacao(true)} disabled={carregando || !dados}>
                Continuar
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
