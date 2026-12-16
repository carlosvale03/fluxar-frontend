"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { format } from "date-fns"
import { ArrowRight, CheckCircle2, Loader2, Sparkles, XCircle } from "lucide-react"

import { AuthShell } from "@/components/auth/auth-shell"
import { Zimi } from "@/components/brand/zimi"
import { Button } from "@/components/ui/button"
import { usePlan } from "@/hooks/use-plan"
import { api, mensagemDeErro } from "@/services/apiClient"

const LINK_INVALIDO = "Este convite é inválido, expirou ou já foi utilizado."

function EstenderTrialConteudo() {
  const searchParams = useSearchParams()
  const token = searchParams.get("token")?.trim() ?? ""
  const { atualizarUso } = usePlan()

  const [estado, setEstado] = useState<"loading" | "ready" | "activated" | "error">("loading")
  const [dias, setDias] = useState(16)
  const [trialEndsAt, setTrialEndsAt] = useState<string | null>(null)
  const [mensagemErro, setMensagemErro] = useState(LINK_INVALIDO)
  const [ativando, setAtivando] = useState(false)

  useEffect(() => {
    if (!token) {
      setMensagemErro(LINK_INVALIDO)
      setEstado("error")
      return
    }

    let ativo = true
    const validar = async () => {
      try {
        const response = await api.get<{ valid: boolean; days: number }>("/plans/estender-trial/", {
          params: { token },
        })
        if (!ativo) return
        setDias(response.data.days ?? 16)
        setEstado("ready")
      } catch (erro) {
        if (!ativo) return
        setMensagemErro(mensagemDeErro(erro, LINK_INVALIDO))
        setEstado("error")
      }
    }

    void validar()
    return () => {
      ativo = false
    }
  }, [token])

  const ativar = async () => {
    if (!token || ativando) return
    setAtivando(true)
    try {
      const response = await api.post<{ activated: boolean; days: number; trial_ends_at: string }>(
        "/plans/estender-trial/",
        { token },
      )
      setDias(response.data.days ?? 16)
      setTrialEndsAt(response.data.trial_ends_at ?? null)
      setEstado("activated")
      void atualizarUso()
    } catch (erro) {
      setMensagemErro(mensagemDeErro(erro, LINK_INVALIDO))
      setEstado("error")
    } finally {
      setAtivando(false)
    }
  }

  const dataFormatada = trialEndsAt ? format(new Date(trialEndsAt), "dd/MM/yyyy") : null

  return (
    <AuthShell
      title="Estender período de teste"
      description="Convite exclusivo por e-mail para completar 30 dias grátis do Azimute Premium."
    >
      <div className="flex flex-col items-center justify-center py-2">
        {estado === "loading" && (
          <div className="flex flex-col items-center space-y-4" role="status">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-hidden="true" />
            <p className="label text-muted-foreground">Verificando convite</p>
          </div>
        )}

        {estado === "ready" && (
          <div className="flex w-full flex-col items-center space-y-5 text-center">
            <Zimi estado="boas-vindas" tamanho={64} />
            <div className="space-y-2">
              <h2 className="display-m">+{dias} dias grátis de Premium</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Ative a extensão do seu teste sem cadastrar cartão para acompanhar um ciclo inteiro de fatura no Azimute.
              </p>
            </div>
            <Button onClick={ativar} loading={ativando} className="w-full max-md:h-11">
              {!ativando && <Sparkles className="h-4 w-4" aria-hidden="true" />}
              Ativar +{dias} dias grátis
            </Button>
          </div>
        )}

        {estado === "activated" && (
          <div className="flex w-full flex-col items-center space-y-5 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border-strong text-inflow">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h2 className="display-m">Teste estendido</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Você ganhou mais <strong className="font-semibold text-foreground">{dias} dias grátis</strong> de Premium completo
                {dataFormatada ? ` (válido até ${dataFormatada})` : ""}.
              </p>
            </div>
            <Button asChild className="w-full max-md:h-11">
              <Link href="/dashboard">
                Ir para o Azimute
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}

        {estado === "error" && (
          <div className="flex w-full flex-col items-center space-y-5 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border-strong text-outflow">
              <XCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h2 className="display-m">Convite indisponível</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{mensagemErro}</p>
            </div>
            <Button asChild variant="outline" className="w-full max-md:h-11">
              <Link href="/auth/login">Entrar no Azimute</Link>
            </Button>
          </div>
        )}
      </div>
    </AuthShell>
  )
}

export default function EstenderTrialPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-hidden="true" />
        </div>
      }
    >
      <EstenderTrialConteudo />
    </Suspense>
  )
}
