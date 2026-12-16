"use client"

import { useEffect, useId, useRef, useState } from "react"
import { format } from "date-fns"
import { CalendarCheck, Lock } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DestinoDaEntrada, destinoDe } from "@/components/salario/DestinoDaEntrada"
import { ModalDeFormulario } from "@/components/ui/modal-de-formulario"
import { Skeleton } from "@/components/ui/skeleton"
import { lerData, nomeDoMes } from "@/lib/datas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { mesDeAno } from "@/lib/salario"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { EntradaDaJanela, MesDoPlano, PlanoDoMes } from "@/types/salario"

interface EntradasDoMesProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  mes: MesDoPlano
  // PMES-14: falso nos meses passados, que só mostram a escolha
  editavel: boolean
  // O plano do mês que a API devolveu depois de confirmar
  onPlano: (plano: PlanoDoMes) => void
  // AD-066: os potes do plano, na ordem, para o destino de cada entrada
  potes?: { id: string; name: string }[]
}

const mesmoMes = (a: MesDoPlano, b: MesDoPlano) => a.year === b.year && a.month === b.month

// PMES-04: a entrada já conta em outro mês e não pode ser marcada
const emOutroMes = (entrada: EntradaDaJanela, mes: MesDoPlano) => entrada.used_in !== null && !mesmoMes(entrada.used_in, mes)

// Mais recentes primeiro; no mesmo dia, a ordem da API
const porData = (entradas: EntradaDaJanela[]) => [...entradas].sort((a, b) => b.date.localeCompare(a.date))

// A escolha que abre marcada: a confirmada ou, sem ela, a sugestão
function marcadasDe(entradas: EntradaDaJanela[], mes: MesDoPlano): Set<string> {
  const livres = entradas.filter((e) => !emOutroMes(e, mes))
  const confirmadas = livres.filter((e) => e.selected)
  return new Set((confirmadas.length ? confirmadas : livres.filter((e) => e.suggested)).map((e) => e.id))
}

// PMES-01 a PMES-04 e PMES-14: as receitas da janela do mês para escolher
// as que formam o total, com a soma ao vivo
export function EntradasDoMes({ aberto, onOpenChange, mes, editavel, onPlano, potes = [] }: EntradasDoMesProps) {
  const [entradas, setEntradas] = useState<EntradaDaJanela[] | null>(null)
  // AD-066: os destinos que o usuário mudou aqui; as outras entradas ficam
  // com o destino do mês ou com a sugestão
  const [destinos, setDestinos] = useState<Record<string, string | null>>({})
  const [janela, setJanela] = useState<{ start: string; end: string } | null>(null)
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [enviando, setEnviando] = useState(false)
  const idDaSoma = useId()
  // Só a resposta do último pedido entra na tela
  const pedido = useRef(0)

  async function carregar(manter?: Set<string>) {
    const numero = ++pedido.current
    try {
      const lido = await salarioService.getEntradasDoMes(mes)
      if (numero !== pedido.current) return
      const lista = porData(lido.incomes)
      setEntradas(lista)
      setJanela(lido.window)
      // Cada abertura começa dos destinos gravados ou sugeridos; depois de um
      // erro, os destinos escolhidos ficam
      if (!manter) setDestinos({})
      // Depois de um erro, a escolha do usuário fica, menos o que já conta em outro mês
      setMarcadas(
        manter
          ? new Set(lista.filter((e) => manter.has(e.id) && !emOutroMes(e, mes)).map((e) => e.id))
          : marcadasDe(lista, mes),
      )
    } catch (erro) {
      if (numero !== pedido.current) return
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar as entradas. Tente de novo.", tentarDeNovo: () => carregar(manter) })
    }
  }

  useEffect(() => {
    if (aberto) void carregar()
    // Relê a cada abertura e a cada mês
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, mes.year, mes.month])

  const alternar = (id: string, marcar: boolean) =>
    setMarcadas((atuais) => {
      const novas = new Set(atuais)
      if (marcar) novas.add(id)
      else novas.delete(id)
      return novas
    })

  // PMES-02: a soma acompanha cada marca, em centavos (AD-041)
  const soma = (entradas ?? []).filter((e) => marcadas.has(e.id)).reduce((total, e) => total + paraCentavos(e.amount), 0)

  const confirmar = async () => {
    if (!entradas) return
    setEnviando(true)
    const escolha = new Set(marcadas)
    try {
      const ids = entradas.filter((e) => escolha.has(e.id)).map((e) => e.id)
      const escolhidos = Object.fromEntries(Object.entries(destinos).filter(([id]) => escolha.has(id)))
      const plano = await salarioService.confirmarEntradas(mes, ids, escolhidos)
      onPlano(plano)
      toast.success(escolha.size ? "Entradas confirmadas." : "A escolha de entradas do mês foi apagada.")
      onOpenChange(false)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível confirmar as entradas. Tente de novo.", tentarDeNovo: confirmar })
      // PMES-04: numa corrida, outra escolha pode ter levado a entrada; a lista é relida
      const status = (erro as { response?: { status?: number } } | null)?.response?.status
      if (status === 400) void carregar(escolha)
    } finally {
      setEnviando(false)
    }
  }

  const nomeDoMesPlanejado = nomeDoMes(mes.month)

  return (
    <ModalDeFormulario
      aberto={aberto}
      onFechar={() => onOpenChange(false)}
      titulo={`Entradas de ${nomeDoMesPlanejado}`}
      descricao={
        editavel
          ? `Marque as receitas que pagam ${nomeDoMesPlanejado}. Cada uma conta para um mês só.`
          : "As receitas que formaram o total do mês."
      }
      icone={CalendarCheck}
      tamanho="md"
      dispensavel
      acoes={
        <div className="flex w-full flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p id={idDaSoma} aria-live="polite" className="flex items-baseline gap-2 text-sm">
            <span className="text-muted-foreground">Soma</span>
            <span className="value-l">{formatarMoeda(deCentavos(soma))}</span>
          </p>
          <span className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {editavel ? "Cancelar" : "Fechar"}
            </Button>
            {editavel && (
              <Button type="button" disabled={!entradas || enviando} onClick={confirmar}>
                Confirmar entradas
              </Button>
            )}
          </span>
        </div>
      }
    >
      <div className="min-w-0 space-y-4">
        {!editavel && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Lock aria-hidden className="h-3.5 w-3.5" />
            Mês passado: só leitura.
          </p>
        )}

        {!entradas ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full rounded-md" />
            <Skeleton className="h-14 w-full rounded-md" />
          </div>
        ) : !entradas.length ? (
          <p className="text-sm text-muted-foreground">
            {janela
              ? `Nenhuma receita entre ${format(lerData(janela.start), "dd/MM/yyyy")} e ${format(lerData(janela.end), "dd/MM/yyyy")}.`
              : "Nenhuma receita na janela do mês."}
          </p>
        ) : (
          <ul aria-label="Entradas" className="min-w-0 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
            {entradas.map((entrada) => {
              const outroMes = emOutroMes(entrada, mes)
              const idDoRotulo = `${idDaSoma}-${entrada.id}`
              return (
                <li
                  key={entrada.id}
                  aria-label={entrada.description}
                  className={cn("flex min-w-0 items-start gap-3 px-3.5 py-3", outroMes && "opacity-70")}
                >
                  <Checkbox
                    className="mt-1 shrink-0"
                    aria-labelledby={idDoRotulo}
                    checked={marcadas.has(entrada.id)}
                    disabled={!editavel || outroMes || enviando}
                    onCheckedChange={(marcar) => alternar(entrada.id, marcar === true)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-baseline justify-between gap-3">
                      <span id={idDoRotulo} className="min-w-0 flex-1 text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">
                        {entrada.description}
                      </span>
                      <span className="value-m shrink-0 text-inflow">{formatarMoeda(entrada.amount)}</span>
                    </div>
                    <p className="flex flex-wrap gap-x-2 text-[13px] text-muted-foreground">
                      <span className="font-mono tabular-nums">{format(lerData(entrada.date), "dd/MM/yyyy")}</span>
                      {entrada.account_name && <span>{entrada.account_name}</span>}
                      {entrada.category_name && <span>{entrada.category_name}</span>}
                      {entrada.status === "PENDING" && <span>Pendente</span>}
                    </p>
                    {outroMes && entrada.used_in && (
                      <p className="mt-1 text-[13px] font-medium text-fg-secondary">Conta em {mesDeAno(entrada.used_in)}</p>
                    )}
                    {/* AD-066: o destino de cada entrada marcada; a sugestão vem com o selo */}
                    {editavel && potes.length > 0 && marcadas.has(entrada.id) && (
                      <DestinoDaEntrada
                        className="mt-2"
                        descricao={entrada.description}
                        potes={potes}
                        valor={entrada.id in destinos ? destinos[entrada.id] : (destinoDe(entrada)?.id ?? null)}
                        sugerido={!(entrada.id in destinos) && !entrada.selected}
                        disabled={enviando}
                        onTrocar={(pote) => setDestinos((atuais) => ({ ...atuais, [entrada.id]: pote }))}
                      />
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </ModalDeFormulario>
  )
}
