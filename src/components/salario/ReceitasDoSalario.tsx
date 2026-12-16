"use client"

import { useState } from "react"
import { Plus, Settings2 } from "lucide-react"
import { toast } from "sonner"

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
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { createCategory } from "@/services/categories"
import { salarioService } from "@/services/salario"
import type { Category } from "@/types/categories"
import type { PlanoDoSalario } from "@/types/salario"

interface ReceitasDoSalarioProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  // Categorias de receita ativas, raízes com as subcategorias; null carregando
  categorias: Category[] | null
  // Categorias de salário salvas; null enquanto o plano carrega
  salvas: string[] | null
  onSalvas: (plano: PlanoDoSalario) => void
  onCategoriaCriada?: () => Promise<void> | void
}

const mesmas = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id))

const listaDasCategorias = (categorias: Category[]) =>
  categorias.flatMap((categoria) => [categoria, ...(categoria.subcategories ?? []).filter((sub) => sub.is_active !== false)])

// SALARIO-14 e o fluxo da Partilha, etapa 2: as categorias de receita que
// contam como salário, para a sugestão das entradas do mês, num modal padrão
// aberto por "Categorias de salário". Grava só as categorias; ao salvar, fecha.
export function ReceitasDoSalario({
  aberto,
  onOpenChange,
  categorias,
  salvas,
  onSalvas,
  onCategoriaCriada,
}: ReceitasDoSalarioProps) {
  const carregando = categorias === null || salvas === null

  const salvou = (plano: PlanoDoSalario) => {
    onSalvas(plano)
    onOpenChange(false)
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent size="md" layout="formulario" className="bg-card p-0 text-card-foreground">
        <DialogHeader className="space-y-0 rounded-t-none border-b border-border bg-gradient-to-b from-elevated/70 to-card pb-5 pl-6 pr-14 pt-6 sm:rounded-t-2xl">
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold-line ring-1 ring-inset ring-gold/20"
            >
              <Settings2 className="size-5" />
            </span>
            <div className="min-w-0 flex-1 space-y-1 pt-0.5 text-left">
              <DialogTitle className="display-m leading-tight text-foreground">Categorias de salário</DialogTitle>
              <DialogDescription className="text-[13px] leading-relaxed text-muted-foreground">
                As receitas nestas categorias entram na sugestão das entradas de cada mês.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {carregando ? (
          <div className="space-y-2 p-6">
            <Skeleton className="h-10 w-2/3 rounded-md" />
            <Skeleton className="h-10 w-1/2 rounded-md" />
          </div>
        ) : (
          // A chave recomeça a escolha quando as categorias salvas mudam
          <Escolha
            key={salvas.join(",")}
            categorias={categorias}
            salvas={salvas}
            onSalvas={salvou}
            onFechar={() => onOpenChange(false)}
            onCategoriaCriada={onCategoriaCriada}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Escolha({
  categorias,
  salvas,
  onSalvas,
  onFechar,
  onCategoriaCriada,
}: {
  categorias: Category[]
  salvas: string[]
  onSalvas: (plano: PlanoDoSalario) => void
  onFechar: () => void
  onCategoriaCriada?: () => Promise<void> | void
}) {
  const lista = listaDasCategorias(categorias)
  // SALARIO-14: uma categoria salva que foi inativada não está na lista nem
  // vai no envio, que o backend recusaria
  const ativa = (id: string) => lista.some((c) => c.id === id)
  const ativas = salvas.filter(ativa)
  const [marcadas, setMarcadas] = useState<string[]>(ativas)
  const [salvando, setSalvando] = useState(false)
  const [criandoAberto, setCriandoAberto] = useState(false)
  const [novaCategoria, setNovaCategoria] = useState("")
  const [criando, setCriando] = useState(false)
  const mudou = !mesmas(marcadas, ativas)

  const alternar = (id: string, marcada: boolean) =>
    setMarcadas((atuais) => (marcada ? [...atuais, id] : atuais.filter((c) => c !== id)))

  const salvar = async () => {
    setSalvando(true)
    try {
      const plano = await salarioService.salvarCategorias(marcadas.filter(ativa))
      toast.success("Categorias de salário salvas.")
      onSalvas(plano)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível salvar as entradas do salário. Tente de novo." })
    } finally {
      setSalvando(false)
    }
  }

  const criarCategoria = async () => {
    const nome = novaCategoria.trim()
    if (nome.length < 2) {
      toast.error("Informe um nome com pelo menos 2 caracteres.")
      return
    }
    setCriando(true)
    try {
      const criada = await createCategory({
        name: nome,
        type: "INCOME",
        icon: "Banknote",
        color: "#10b981",
      })
      setNovaCategoria("")
      setCriandoAberto(false)
      if (criada?.id) {
        setMarcadas((atuais) => (atuais.includes(criada.id) ? atuais : [...atuais, criada.id]))
      }
      await onCategoriaCriada?.()
      toast.success("Categoria de entrada criada.")
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível criar a categoria. Tente de novo." })
    } finally {
      setCriando(false)
    }
  }

  return (
    <>
      <div className="min-w-0 space-y-4 p-6">
        {lista.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma categoria de entrada ainda. Crie uma abaixo para marcar o salário.
          </p>
        ) : (
          <ul
            className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface"
            aria-label="Categorias de salário"
          >
            {lista.map((categoria) => {
              const id = `categoria-do-salario-${categoria.id}`
              return (
                <li key={categoria.id} className={cn("px-3 py-1", categoria.parent && "pl-8")}>
                  <label
                    htmlFor={id}
                    className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-[15px] hover:bg-elevated"
                  >
                    <Checkbox
                      id={id}
                      className="shrink-0"
                      checked={marcadas.includes(categoria.id)}
                      onCheckedChange={(marcada) => alternar(categoria.id, marcada === true)}
                    />
                    <span className="min-w-0 break-words">{categoria.name}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        )}

        {onCategoriaCriada && (
          <div className="pt-1">
            {criandoAberto ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-surface p-3">
                <Input
                  value={novaCategoria}
                  onChange={(e) => setNovaCategoria(e.target.value)}
                  placeholder="Ex.: Pró-labore, Bônus"
                  aria-label="Nome da nova categoria de receita"
                  className="h-9 min-w-[12rem] flex-1"
                  disabled={criando}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCriandoAberto(false)
                    setNovaCategoria("")
                  }}
                  disabled={criando}
                >
                  Cancelar
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={criarCategoria} loading={criando}>
                  Criar categoria
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 gap-1.5 px-2 text-xs text-fg-secondary hover:text-foreground"
                onClick={() => setCriandoAberto(true)}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Nova categoria de receita
              </Button>
            )}
          </div>
        )}
      </div>

      <DialogFooter className="items-center justify-between gap-3 border-t border-border bg-elevated/40 px-6 py-4 sm:justify-between sm:rounded-b-2xl">
        <p className="text-[13px] text-muted-foreground tabular-nums">
          {marcadas.length === 0
            ? "Nenhuma marcada"
            : `${marcadas.length} ${marcadas.length === 1 ? "marcada" : "marcadas"}`}
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" onClick={onFechar}>
            Fechar
          </Button>
          <Button
            variant="outline"
            className="h-10 rounded-md px-4"
            disabled={!mudou || salvando}
            loading={salvando}
            onClick={salvar}
          >
            Salvar
          </Button>
        </div>
      </DialogFooter>
    </>
  )
}
