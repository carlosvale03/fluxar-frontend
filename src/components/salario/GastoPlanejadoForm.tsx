"use client"

import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { MoneyInput } from "@/components/ui/money-input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatarMoeda, maiorQueZero } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { salarioService } from "@/services/salario"
import type { GastoPlanejado, MesDoPlano, PlanoDoMes } from "@/types/salario"

const OBRIGATORIO = "Este campo é obrigatório."

// PLANO-36: as mesmas regras e mensagens do backend
const schema = z.object({
  description: z.string().trim().min(1, OBRIGATORIO).max(120, "Use até 120 caracteres."),
  category: z.string().min(1, OBRIGATORIO),
  // CONTRATO-17: o valor vai à API como texto decimal ("1234.56")
  value: z.string().refine(maiorQueZero, "O valor deve ser maior que zero."),
})

type Valores = z.infer<typeof schema>

const VAZIO: Valores = { description: "", category: "", value: "" }

interface GastoPlanejadoFormProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  mes: MesDoPlano
  // Categorias de despesa do plano do mês
  categorias: { id: string; name: string }[]
  // Com um gasto, o diálogo é o da exclusão dele
  gasto?: GastoPlanejado | null
  // O plano do mês que a API devolveu
  onPlano: (plano: PlanoDoMes) => void
}

// PLANO-35 a PLANO-37: inclui um gasto que só acontece no mês, com
// descrição, categoria e valor, ou exclui um já incluído
export function GastoPlanejadoForm({ aberto, onOpenChange, mes, categorias, gasto = null, onPlano }: GastoPlanejadoFormProps) {
  const [enviando, setEnviando] = useState(false)
  const form = useForm<Valores>({ resolver: zodResolver(schema), defaultValues: VAZIO })

  // Cada abertura começa do zero
  useEffect(() => {
    if (aberto) form.reset(VAZIO)
  }, [aberto, form])

  const incluir = async (valores: Valores) => {
    setEnviando(true)
    try {
      const plano = await salarioService.incluirGastoPlanejado(mes, {
        description: valores.description.trim(),
        category: valores.category,
        value: valores.value,
      })
      onPlano(plano)
      onOpenChange(false)
    } catch (erro) {
      tratarErro(erro, {
        form,
        campos: ["description", "category", "value"],
        mensagemPadrao: "Não foi possível incluir o gasto planejado. Tente de novo.",
      })
    } finally {
      setEnviando(false)
    }
  }

  const excluir = async () => {
    if (!gasto) return
    setEnviando(true)
    try {
      onPlano(await salarioService.excluirGastoPlanejado(gasto.id))
      onOpenChange(false)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível excluir o gasto planejado. Tente de novo." })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent>
        {gasto ? (
          <>
            <DialogHeader>
              <DialogTitle>Gasto planejado</DialogTitle>
              <DialogDescription>Excluir tira o valor do previsto da categoria neste mês.</DialogDescription>
            </DialogHeader>
            <div className="flex items-baseline justify-between gap-3 rounded-md bg-elevated p-3 text-sm">
              <span>{gasto.description}</span>
              <span className="value-m">{formatarMoeda(gasto.amount)}</span>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" disabled={enviando} onClick={excluir}>
                Excluir
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Novo gasto planejado</DialogTitle>
              <DialogDescription>Um gasto que só acontece neste mês. Ele entra no previsto da categoria.</DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(incluir)} className="space-y-4" noValidate>
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Descrição</FormLabel>
                      <FormControl>
                        <Input placeholder="Presente da mãe" maxLength={120} {...field} />
                      </FormControl>
                      <FormMessage className="text-[13px]" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Categoria</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Escolha uma categoria" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="max-h-[300px]">
                          {categorias.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage className="text-[13px]" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="value"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Valor</FormLabel>
                      <FormControl>
                        <MoneyInput
                          variante="destaque"
                          value={field.value}
                          onValueChange={(valor) => field.onChange(valor ?? "")}
                          onBlur={field.onBlur}
                          name={field.name}
                          ref={field.ref}
                        />
                      </FormControl>
                      <FormMessage className="text-[13px]" />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={enviando}>
                    Incluir no plano
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
