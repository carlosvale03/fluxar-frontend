"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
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
}

const mesmas = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id))

const listaDasCategorias = (categorias: Category[]) =>
  categorias.flatMap((categoria) => [categoria, ...(categoria.subcategories ?? []).filter((sub) => sub.is_active !== false)])

// SALARIO-14 e o fluxo da Partilha, etapa 2: as categorias de receita que
// contam como salário, para a sugestão das entradas do mês, num painel lateral
// aberto por "Categorias de salário". Grava só as categorias; ao salvar, fecha.
export function ReceitasDoSalario({ aberto, onOpenChange, categorias, salvas, onSalvas }: ReceitasDoSalarioProps) {
  const carregando = categorias === null || salvas === null

  const salvou = (plano: PlanoDoSalario) => {
    onSalvas(plano)
    onOpenChange(false)
  }

  return (
    <Sheet open={aberto} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Categorias de salário</SheetTitle>
          <SheetDescription>As receitas nestas categorias entram na sugestão das entradas de cada mês.</SheetDescription>
        </SheetHeader>
        <div className="mt-6">
          {carregando ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-2/3 rounded-md" />
              <Skeleton className="h-10 w-1/2 rounded-md" />
            </div>
          ) : (
            // A chave recomeça a escolha quando as categorias salvas mudam
            <Escolha key={salvas.join(",")} categorias={categorias} salvas={salvas} onSalvas={salvou} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Escolha({ categorias, salvas, onSalvas }: { categorias: Category[]; salvas: string[]; onSalvas: (plano: PlanoDoSalario) => void }) {
  const lista = listaDasCategorias(categorias)
  // SALARIO-14: uma categoria salva que foi inativada não está na lista nem
  // vai no envio, que o backend recusaria
  const ativa = (id: string) => lista.some((c) => c.id === id)
  const ativas = salvas.filter(ativa)
  const [marcadas, setMarcadas] = useState<string[]>(ativas)
  const [salvando, setSalvando] = useState(false)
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

  if (lista.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhuma categoria de entrada ainda. Crie uma em Categorias para marcar o salário.</p>
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-0.5" aria-label="Categorias de salário">
        {lista.map((categoria) => {
          const id = `categoria-do-salario-${categoria.id}`
          return (
            <li key={categoria.id} className={cn(categoria.parent && "pl-6")}>
              <label
                htmlFor={id}
                className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-[15px] hover:bg-elevated"
              >
                <Checkbox
                  id={id}
                  checked={marcadas.includes(categoria.id)}
                  onCheckedChange={(marcada) => alternar(categoria.id, marcada === true)}
                />
                <span>{categoria.name}</span>
              </label>
            </li>
          )
        })}
      </ul>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground tabular-nums">
          {marcadas.length === 0
            ? "Nenhuma marcada"
            : `${marcadas.length} ${marcadas.length === 1 ? "marcada" : "marcadas"}`}
        </p>
        <Button variant="outline" className="h-10 rounded-md px-4" disabled={!mudou || salvando} loading={salvando} onClick={salvar}>
          Salvar
        </Button>
      </div>
    </div>
  )
}
