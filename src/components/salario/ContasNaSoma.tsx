"use client"

import { useId, useMemo, useState } from "react"
import { Landmark, Search } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { ModalDeFormulario } from "@/components/ui/modal-de-formulario"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { normalizarNome } from "@/lib/explicacoes-dos-modelos"
import type { ContaNoComprometido } from "@/types/salario"

// A busca aparece a partir desse número de contas
const CONTAS_PARA_BUSCAR = 7

interface ContasNaSomaProps {
  aberta: boolean
  onOpenChange: (aberta: boolean) => void
  contas: ContaNoComprometido[]
  salvando: boolean
  // Os ids das contas marcadas
  onSalvar: (marcadas: string[]) => void
}

// AD-070: a escolha das contas que entram no dinheiro em conta, numa janela
// própria para não poluir o resumo, mesmo com muitas contas: busca,
// "Marcar todas" e "Desmarcar todas" ("estas", com busca, valem só para as
// contas encontradas), e a soma das
// marcadas, sem o salário que caiu nelas, ao vivo.
export function ContasNaSoma({ aberta, onOpenChange, contas, salvando, onSalvar }: ContasNaSomaProps) {
  const idDaBusca = useId()
  const [marcadas, setMarcadas] = useState<Set<string>>(
    () => new Set(contas.filter((c) => c.included).map((c) => c.id)),
  )
  const [busca, setBusca] = useState("")
  const [abertaAntes, setAbertaAntes] = useState(aberta)

  // A janela recomeça da escolha gravada cada vez que abre
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta)
    if (aberta) {
      setMarcadas(new Set(contas.filter((c) => c.included).map((c) => c.id)))
      setBusca("")
    }
  }

  const visiveis = useMemo(() => {
    const termo = normalizarNome(busca.trim())
    return termo ? contas.filter((c) => normalizarNome(c.name).includes(termo)) : contas
  }, [busca, contas])

  // Com busca, marcar e desmarcar valem só para as contas encontradas
  const buscando = busca.trim() !== ""
  const soma = contas
    .filter((c) => marcadas.has(c.id))
    .reduce((total, c) => total + paraCentavos(c.balance) - paraCentavos(c.salary), 0)

  function marcarVisiveis(marcar: boolean) {
    setMarcadas((atuais) => {
      const novas = new Set(atuais)
      for (const conta of visiveis) {
        if (marcar) novas.add(conta.id)
        else novas.delete(conta.id)
      }
      return novas
    })
  }

  function alternar(id: string, marcar: boolean) {
    setMarcadas((atuais) => {
      const novas = new Set(atuais)
      if (marcar) novas.add(id)
      else novas.delete(id)
      return novas
    })
  }

  return (
    <ModalDeFormulario
      aberto={aberta}
      onFechar={() => onOpenChange(false)}
      titulo="Contas na soma"
      descricao="O dinheiro das contas marcadas soma no não comprometido. O salário do mês que caiu numa conta não conta de novo."
      icone={Landmark}
      tamanho="md"
      acoes={
        <div className="flex w-full flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[14px] text-fg-secondary">
            Soma, fora o salário:{" "}
            <span className="font-mono font-medium text-fg tabular-nums">{formatarMoeda(deCentavos(soma))}</span>
          </p>
          <span className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={salvando} onClick={() => onSalvar([...marcadas])}>
              Salvar contas
            </Button>
          </span>
        </div>
      }
    >
      <div className="space-y-4">
        {contas.length >= CONTAS_PARA_BUSCAR && (
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
            />
            <label htmlFor={idDaBusca} className="sr-only">
              Buscar conta
            </label>
            <Input
              id={idDaBusca}
              type="search"
              placeholder="Buscar conta"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="h-10 pl-9"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
          <span className="text-fg-secondary">
            {marcadas.size} de {contas.length} contas marcadas
          </span>
          <span className="flex gap-1">
            <Button type="button" variant="ghost" className="h-8 px-2 text-[13px]" onClick={() => marcarVisiveis(true)}>
              {buscando ? "Marcar estas" : "Marcar todas"}
            </Button>
            <Button type="button" variant="ghost" className="h-8 px-2 text-[13px]" onClick={() => marcarVisiveis(false)}>
              {buscando ? "Desmarcar estas" : "Desmarcar todas"}
            </Button>
          </span>
        </div>

        <ul aria-label="Contas" className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
          {visiveis.map((conta) => {
            const id = `conta-na-soma-${conta.id}`
            const salario = paraCentavos(conta.salary)
            return (
              <li key={conta.id}>
                <label
                  htmlFor={id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-elevated"
                >
                  <Checkbox
                    id={id}
                    className="shrink-0"
                    checked={marcadas.has(conta.id)}
                    onCheckedChange={(v) => alternar(conta.id, v === true)}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[14px] font-medium">{conta.name}</span>
                    {salario > 0 && (
                      <span className="text-[13px] text-fg-secondary">
                        <span className="font-mono tabular-nums">{formatarMoeda(conta.salary)}</span> do salário, fora
                        da soma
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-mono text-[14px] tabular-nums">{formatarMoeda(conta.balance)}</span>
                </label>
              </li>
            )
          })}
          {!visiveis.length && (
            <li className="px-3 py-3 text-[14px] text-fg-secondary">Nenhuma conta com esse nome.</li>
          )}
        </ul>
      </div>
    </ModalDeFormulario>
  )
}
