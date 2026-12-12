"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/contexts/auth-context"
import { Loader2 } from "lucide-react"
import { AvisoDeConexao } from "@/components/sessao/aviso-de-conexao"
import { ModalAdequacaoPlano } from "@/components/planos/modal-adequacao-plano"

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading, erroDeConexao, tentarDeNovo, precisaAceitarTermos } = useAuth()
  const router = useRouter()

  useEffect(() => {
    // Sem resposta do servidor, a sessão não é dada como encerrada (SESSAO-12)
    if (!isLoading && !isAuthenticated && !erroDeConexao) {
      router.push("/auth/login")
    }
  }, [isLoading, isAuthenticated, erroDeConexao, router])

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (erroDeConexao) {
    return <AvisoDeConexao onTentarDeNovo={tentarDeNovo} />
  }

  if (!isAuthenticated) {
    return null
  }

  // LGPD-28: a tela de aceite dos termos vem antes; o auth-context leva até ela
  if (precisaAceitarTermos) {
    return null
  }

  return (
    <>
      {children}
      {user?.access?.downgrade_required === true && <ModalAdequacaoPlano />}
    </>
  )
}
