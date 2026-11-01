"use client"

import { useEffect, useId, useState } from "react"
import { Info } from "lucide-react"

import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { avisoDosMeses } from "@/lib/salario"
import { salarioService } from "@/services/salario"
import type { PadroesDeGasto as Padroes } from "@/types/salario"

export const SEM_PADROES = "Nenhum padrão no histórico. Crie um padrão para cada categoria que você quer acompanhar."

interface PadroesDeGastoProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  // Categorias de despesa do plano, para criar um padrão para outra categoria
  categorias: { id: string; name: string }[]
  // Um padrão mudou: o plano do mês é relido
  onMudou?: () => void
}

// O erro de valor do backend (PLANO-10), ou null quando o erro é outro
function erroDoValor(erro: unknown): string | null {
  const resposta = (erro as { response?: { status?: number; data?: Record<string, unknown> } } | null)?.response
  const valor = resposta?.status === 400 ? resposta.data?.value : undefined
  if (Array.isArray(valor) && valor.length) return String(valor[0])
  return typeof valor === "string" ? valor : null
}

interface EdicaoProps {
  nome: string
  inicial: string
  onSalvar: (valor: string) => Promise<string | null>
  onCancelar: () => void
}

// O valor do padrão em edição; o erro do backend fica junto do campo e o
// valor digitado continua nele
function EdicaoDoValor({ nome, inicial, onSalvar, onCancelar }: EdicaoProps) {
  const [valor, setValor] = useState<string>(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const idDoErro = useId()

  const salvar = async () => {
    setSalvando(true)
    setErro(await onSalvar(valor))
    setSalvando(false)
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <MoneyInput
          aria-label={`Valor do padrão de ${nome}`}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? idDoErro : undefined}
          value={valor}
          onValueChange={(lido) => setValor(lido ?? "")}
          className="h-9 w-36 rounded-md tabular-nums"
        />
        <Button size="sm" aria-label={`Salvar o padrão de ${nome}`} disabled={salvando} onClick={salvar}>
          Salvar
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
      {erro && (
        <p id={idDoErro} className="text-xs text-outflow">
          {erro}
        </p>
      )}
    </div>
  )
}

function Media({ valor }: { valor: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      <span>Média dos últimos 3 meses</span>: <span className="value-m">{formatarMoeda(valor)}</span>
    </p>
  )
}

// PLANO-07 a PLANO-12: as sugestões do histórico (aceitar, editar, recusar),
// os padrões salvos com a média ao lado e um padrão novo para outra categoria
export function PadroesDeGasto({ aberto, onOpenChange, categorias, onMudou }: PadroesDeGastoProps) {
  const [dados, setDados] = useState<Padroes | null>(null)
  // Categoria com o valor em edição
  const [editando, setEditando] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [novaCategoria, setNovaCategoria] = useState("")
  const [novoValor, setNovoValor] = useState("")
  const [erroDoNovo, setErroDoNovo] = useState<string | null>(null)
  const idDoErroDoNovo = useId()

  async function carregar() {
    try {
      setDados(await salarioService.getPadroes())
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar os padrões de gasto. Tente de novo.", tentarDeNovo: carregar })
    }
  }

  useEffect(() => {
    if (aberto) void carregar()
    // Relê a cada abertura do painel
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto])

  const mudou = (novos: Padroes) => {
    setDados(novos)
    onMudou?.()
  }

  // Grava o padrão; devolve o erro do valor para o campo, ou null
  const salvar = async (categoria: string, valor: string): Promise<string | null> => {
    try {
      mudou(await salarioService.salvarPadrao(categoria, valor))
      setEditando(null)
      return null
    } catch (erro) {
      const doValor = erroDoValor(erro)
      if (!doValor) tratarErro(erro, { mensagemPadrao: "Não foi possível salvar o padrão. Tente de novo." })
      return doValor
    }
  }

  const executar = async (categoria: string, acao: () => Promise<Padroes>, mensagem: string) => {
    setOcupado(categoria)
    try {
      mudou(await acao())
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: mensagem })
    } finally {
      setOcupado(null)
    }
  }

  const aceitar = (categoria: string, valor: string) =>
    executar(categoria, () => salarioService.salvarPadrao(categoria, valor), "Não foi possível salvar o padrão. Tente de novo.")
  const recusar = (categoria: string) =>
    executar(categoria, () => salarioService.recusarSugestao(categoria), "Não foi possível recusar a sugestão. Tente de novo.")
  const excluir = (categoria: string) =>
    executar(categoria, () => salarioService.excluirPadrao(categoria), "Não foi possível excluir o padrão. Tente de novo.")

  const criar = async () => {
    if (!novaCategoria || !novoValor) {
      setErroDoNovo(!novaCategoria ? "Escolha a categoria." : "Informe o valor.")
      return
    }
    const erro = await salvar(novaCategoria, novoValor)
    setErroDoNovo(erro)
    if (!erro) {
      setNovaCategoria("")
      setNovoValor("")
    }
  }

  const comPadrao = new Set(dados?.patterns.map((p) => p.category) ?? [])
  const semPadrao = categorias.filter((c) => !comPadrao.has(c.id))
  const aviso = dados ? avisoDosMeses(dados.months_used) : null

  return (
    <Sheet open={aberto} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Padrões de gasto</SheetTitle>
          <SheetDescription>Quanto você costuma gastar por mês em cada categoria. O plano do mês parte destes valores.</SheetDescription>
        </SheetHeader>

        {!dados ? (
          <div className="mt-6 space-y-2">
            <Skeleton className="h-14 w-full rounded-md" />
            <Skeleton className="h-14 w-full rounded-md" />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {aviso && (
              <p role="note" className="flex items-center gap-2 text-xs font-medium text-warn">
                <Info aria-hidden className="h-3.5 w-3.5 shrink-0" />
                {aviso}
              </p>
            )}

            {!dados.patterns.length && !dados.suggestions.length && (
              <p className="text-sm text-muted-foreground">{SEM_PADROES}</p>
            )}

            {dados.suggestions.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Sugestões do histórico</h3>
                <ul aria-label="Sugestões do histórico" className="divide-y divide-border rounded-md border border-border">
                  {dados.suggestions.map((s) => (
                    <li key={s.category} aria-label={s.category_name} className="space-y-2 p-3">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium">{s.category_name}</span>
                        <span className="value-m">{formatarMoeda(s.suggested_value)}</span>
                      </div>
                      <Media valor={s.average} />
                      {editando === s.category ? (
                        <EdicaoDoValor
                          nome={s.category_name}
                          inicial={s.suggested_value}
                          onSalvar={(valor) => salvar(s.category, valor)}
                          onCancelar={() => setEditando(null)}
                        />
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" disabled={ocupado === s.category} onClick={() => aceitar(s.category, s.suggested_value)}>
                            Aceitar
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setEditando(s.category)}>
                            Editar
                          </Button>
                          <Button size="sm" variant="ghost" disabled={ocupado === s.category} onClick={() => recusar(s.category)}>
                            Recusar
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {dados.patterns.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Padrões salvos</h3>
                <ul aria-label="Padrões salvos" className="divide-y divide-border rounded-md border border-border">
                  {dados.patterns.map((p) => (
                    <li key={p.category} aria-label={p.category_name} className="space-y-2 p-3">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium">{p.category_name}</span>
                        <span className="value-m">{formatarMoeda(p.value)}</span>
                      </div>
                      <Media valor={p.average} />
                      {editando === p.category ? (
                        <EdicaoDoValor
                          nome={p.category_name}
                          inicial={p.value}
                          onSalvar={(valor) => salvar(p.category, valor)}
                          onCancelar={() => setEditando(null)}
                        />
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => setEditando(p.category)}>
                            Editar
                          </Button>
                          <Button size="sm" variant="ghost" disabled={ocupado === p.category} onClick={() => excluir(p.category)}>
                            Excluir
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {semPadrao.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Novo padrão</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={novaCategoria} onValueChange={setNovaCategoria}>
                    <SelectTrigger aria-label="Categoria do novo padrão" className="h-9 w-44">
                      <SelectValue placeholder="Categoria" />
                    </SelectTrigger>
                    <SelectContent>
                      {semPadrao.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <MoneyInput
                    aria-label="Valor do novo padrão"
                    aria-invalid={erroDoNovo ? true : undefined}
                    aria-describedby={erroDoNovo ? idDoErroDoNovo : undefined}
                    value={novoValor}
                    onValueChange={(lido) => setNovoValor(lido ?? "")}
                    className="h-9 w-32 rounded-md tabular-nums"
                  />
                  <Button size="sm" onClick={criar}>
                    Criar padrão
                  </Button>
                </div>
                {erroDoNovo && (
                  <p id={idDoErroDoNovo} className="text-xs text-outflow">
                    {erroDoNovo}
                  </p>
                )}
              </section>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
