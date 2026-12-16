"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"

import { ModalConferirSaldos } from "@/components/accounts/modal-conferir-saldos"
import { PaletaComandos } from "@/components/layout/paleta-comandos"
import { useAvisoDoSalario } from "@/components/salario/AvisoDoSalario"
import { ModalLancamentoLote } from "@/components/transactions/modal-lancamento-lote"
import {
  ModalLancamentoUnificado,
  type ValoresIniciaisRegistro,
} from "@/components/transactions/modal-lancamento-unificado"
import { useAuth } from "@/hooks/use-auth"
import { tratarErro } from "@/lib/erros"
import type { AbaDeLancamento } from "@/lib/lancamento-rapido"
import { api } from "@/services/apiClient"
import type { Account } from "@/types/accounts"
import type { CreditCard } from "@/types/cards"
import type { Category } from "@/types/categories"
import type { Transaction } from "@/types/transactions"

interface OpcoesAbrirRegistro {
  aba?: AbaDeLancamento
  recorrentePadrao?: boolean
  dataInicial?: Date
  valoresIniciais?: ValoresIniciaisRegistro
}

interface OpcoesAbrirLote {
  dataInicial?: Date
}

interface RegistroGlobalContextValue {
  abrirRegistro: (opcoes?: OpcoesAbrirRegistro) => void
  abrirLote: (opcoes?: OpcoesAbrirLote) => void
  abrirConferirSaldos: () => void
  abrirPaleta: () => void
  recarregarDependencias: () => Promise<void>
}

const RegistroGlobalContext = createContext<RegistroGlobalContextValue | null>(null)

export function RegistroGlobalProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const { conferirSalario, avisoDoSalario } = useAvisoDoSalario()

  const [registroAberto, setRegistroAberto] = useState(false)
  const [abaInicial, setAbaInicial] = useState<AbaDeLancamento>("EXPENSE")
  const [recorrentePadrao, setRecorrentePadrao] = useState(false)
  const [dataRegistro, setDataRegistro] = useState<Date | undefined>(undefined)
  const [valoresIniciais, setValoresIniciais] = useState<ValoresIniciaisRegistro | undefined>(undefined)

  const [loteAberto, setLoteAberto] = useState(false)
  const [dataLote, setDataLote] = useState<Date | undefined>(undefined)

  const [conferirSaldosAberto, setConferirSaldosAberto] = useState(false)
  const [paletaAberta, setPaletaAberta] = useState(false)

  const [contas, setContas] = useState<Account[]>([])
  const [cartoes, setCartoes] = useState<CreditCard[]>([])
  const [categorias, setCategorias] = useState<Category[]>([])
  const [historico, setHistorico] = useState<Transaction[]>([])
  const [carregandoDependencias, setCarregandoDependencias] = useState(false)

  const jaCarregou = useRef(false)

  // Limpa cache ao trocar de usuário / sair
  useEffect(() => {
    if (!user) {
      jaCarregou.current = false
      setContas([])
      setCartoes([])
      setCategorias([])
      setHistorico([])
    }
  }, [user])

  const recarregarDependencias = useCallback(async () => {
    if (!user) return
    setCarregandoDependencias(true)
    try {
      const [accRes, catRes, cardRes, histRes] = await Promise.allSettled([
        api.get<Account[]>("/accounts/"),
        api.get<Category[]>("/categories/"),
        api.get<CreditCard[]>("/credit-cards/"),
        api.get<{ results?: Transaction[] }>("/transactions/", { params: { page_size: 50 } }),
      ])

      if (accRes.status === "fulfilled") setContas(accRes.value.data || [])
      if (catRes.status === "fulfilled") setCategorias(catRes.value.data || [])
      if (cardRes.status === "fulfilled") setCartoes(cardRes.value.data || [])
      if (histRes.status === "fulfilled") {
        setHistorico(histRes.value.data?.results ?? [])
      }
      jaCarregou.current = true
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar contas e categorias." })
    } finally {
      setCarregandoDependencias(false)
    }
  }, [user])

  const garantirDependencias = useCallback(() => {
    if (!jaCarregou.current && !carregandoDependencias) {
      void recarregarDependencias()
    }
  }, [carregandoDependencias, recarregarDependencias])

  const abrirRegistro = useCallback(
    (opcoes?: OpcoesAbrirRegistro) => {
      garantirDependencias()
      setAbaInicial(opcoes?.aba ?? "EXPENSE")
      setRecorrentePadrao(opcoes?.recorrentePadrao === true)
      setDataRegistro(opcoes?.dataInicial)
      setValoresIniciais(opcoes?.valoresIniciais)
      setRegistroAberto(true)
    },
    [garantirDependencias]
  )

  const abrirLote = useCallback(
    (opcoes?: OpcoesAbrirLote) => {
      garantirDependencias()
      setDataLote(opcoes?.dataInicial)
      setLoteAberto(true)
    },
    [garantirDependencias]
  )

  const abrirConferirSaldos = useCallback(() => {
    void recarregarDependencias()
    setConferirSaldosAberto(true)
  }, [recarregarDependencias])

  const abrirPaleta = useCallback(() => {
    garantirDependencias()
    setPaletaAberta(true)
  }, [garantirDependencias])

  // Atalhos globais: Ctrl/Cmd+K (paleta), N (novo lançamento) e L (lançamento em lote)
  useEffect(() => {
    if (!user) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.key) return
      const tecla = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && !event.altKey && tecla === "k") {
        event.preventDefault()
        garantirDependencias()
        setPaletaAberta((aberta) => !aberta)
        return
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return
      const alvo = event.target as HTMLElement | null
      if (alvo) {
        const tag = alvo.tagName
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          alvo.isContentEditable
        ) {
          return
        }
      }
      // Evita abrir por cima de qualquer outro diálogo já aberto
      if (document.querySelector('[role="dialog"]')) return

      if (tecla === "n") {
        event.preventDefault()
        abrirRegistro()
      } else if (tecla === "l") {
        event.preventDefault()
        abrirLote()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [user, abrirRegistro, abrirLote, garantirDependencias])

  const aoCriarTransacao = (criada?: Transaction) => {
    if (criada) {
      setHistorico((prev) => [criada, ...prev.slice(0, 49)])
      void conferirSalario(criada)
    }
  }

  return (
    <RegistroGlobalContext.Provider
      value={{ abrirRegistro, abrirLote, abrirConferirSaldos, abrirPaleta, recarregarDependencias }}
    >
      {children}

      {user && (
        <>
          <ModalLancamentoUnificado
            open={registroAberto}
            onOpenChange={setRegistroAberto}
            abaInicial={abaInicial}
            recorrentePadrao={recorrentePadrao}
            dataInicial={dataRegistro}
            valoresIniciais={valoresIniciais}
            contas={contas}
            cartoes={cartoes}
            categorias={categorias}
            historico={historico}
            carregandoDependencias={carregandoDependencias}
            onRecarregarDependencias={recarregarDependencias}
            onCriado={aoCriarTransacao}
          />
          <ModalLancamentoLote
            open={loteAberto}
            onOpenChange={setLoteAberto}
            dataInicial={dataLote}
            contas={contas}
            cartoes={cartoes}
            categorias={categorias}
            historico={historico}
            onConcluido={() => {
              void recarregarDependencias()
            }}
          />
          <ModalConferirSaldos
            open={conferirSaldosAberto}
            onOpenChange={setConferirSaldosAberto}
            contas={contas}
            onConcluido={() => {
              void recarregarDependencias()
            }}
          />
          <PaletaComandos
            open={paletaAberta}
            onOpenChange={setPaletaAberta}
            contas={contas}
            cartoes={cartoes}
            ehAdmin={user.role === "ADMIN"}
            onAbrirRegistro={() => abrirRegistro()}
            onAbrirLote={() => abrirLote()}
            onAbrirConferirSaldos={abrirConferirSaldos}
            onAbrirCompraCartao={(cardId) =>
              abrirRegistro({ aba: "CARD", valoresIniciais: { cardId } })
            }
          />
          {avisoDoSalario}
        </>
      )}
    </RegistroGlobalContext.Provider>
  )
}

const REGISTRO_GLOBAL_PADRAO: RegistroGlobalContextValue = {
  abrirRegistro: () => {},
  abrirLote: () => {},
  abrirConferirSaldos: () => {},
  abrirPaleta: () => {},
  recarregarDependencias: async () => {},
}

export function useRegistroGlobal(): RegistroGlobalContextValue {
  return useContext(RegistroGlobalContext) ?? REGISTRO_GLOBAL_PADRAO
}
