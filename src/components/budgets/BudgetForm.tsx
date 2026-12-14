"use client"

import { useCallback, useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Info, Tag } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { MoneyInput } from "@/components/ui/money-input"
import { maiorQueZero } from "@/lib/dinheiro"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Budget } from "@/types/budgets"
import { Category } from "@/types/categories"
import { getCategories } from "@/services/categories"
import { createBudget, updateBudget } from "@/services/budgets"
import { toast } from "sonner"
import { tratarErro } from "@/lib/erros"
import { CategoryForm } from "@/components/categories/CategoryForm"
import { SeletorCategoria } from "@/components/categories/seletor-categoria"
import { DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { ModalDeFormulario, SecaoDoFormulario } from "@/components/ui/modal-de-formulario"

const formSchema = z.object({
  category: z.string().min(1, "Escolha a categoria da rota."),
  month: z.number().min(1).max(12),
  year: z.number().min(2023).max(2030),
  // CONTRATO-17: o limite vai à API como texto decimal ("1234.56")
  amount_limit: z.string().refine(maiorQueZero, "Informe um limite maior que zero."),
})

interface BudgetFormProps {
  budget?: Budget
  onSuccess: () => void
  onCancel: () => void
  defaultMonth?: number
  defaultYear?: number
  emModal?: boolean
  formId?: string
  onLoadingChange?: (loading: boolean) => void
}

type FormValues = z.infer<typeof formSchema>

export function BudgetForm({
  budget,
  onSuccess,
  onCancel,
  defaultMonth,
  defaultYear,
  emModal = false,
  formId,
  onLoadingChange,
}: BudgetFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [criandoCategoria, setCriandoCategoria] = useState(false)
  const [salvandoCategoria, setSalvandoCategoria] = useState(false)

  const currentYear = new Date().getFullYear()
  const currentMonth = new Date().getMonth() + 1

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      category: budget?.category || "",
      month: budget?.month || defaultMonth || currentMonth,
      year: budget?.year || defaultYear || currentYear,
      amount_limit: budget?.amount_limit ?? "",
    },
  })

  const fetchCategories = useCallback(async () => {
    try {
      const data = await getCategories()
      setCategories((data ?? []).filter((cat) => cat.type === "EXPENSE"))
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar as categorias. Feche o formulário e abra de novo." })
    }
  }, [])

  useEffect(() => {
    void fetchCategories()
  }, [fetchCategories])

  const atualizarCarregando = (valor: boolean) => {
    setIsLoading(valor)
    onLoadingChange?.(valor)
  }

  async function onSubmit(values: z.infer<typeof formSchema>) {
    atualizarCarregando(true)
    try {
      if (budget) {
        await updateBudget(budget.id, values)
        toast.success("Rota atualizada.")
      } else {
        await createBudget(values)
        toast.success("Rota traçada.")
      }
      onSuccess()
    } catch (error) {
      // CONTRATO-30: o erro de cada campo vai para o campo, como o orçamento
      // duplicado no campo da categoria
      tratarErro(error, {
        form,
        campos: ["category", "amount_limit", "month", "year"],
        mensagemPadrao: "Não foi possível salvar a rota. Tente de novo.",
      })
    } finally {
      atualizarCarregando(false)
    }
  }

  const months = [
    { value: 1, label: "Janeiro" },
    { value: 2, label: "Fevereiro" },
    { value: 3, label: "Março" },
    { value: 4, label: "Abril" },
    { value: 5, label: "Maio" },
    { value: 6, label: "Junho" },
    { value: 7, label: "Julho" },
    { value: 8, label: "Agosto" },
    { value: 9, label: "Setembro" },
    { value: 10, label: "Outubro" },
    { value: 11, label: "Novembro" },
    { value: 12, label: "Dezembro" },
  ]

  const years = Array.from({ length: 5 }, (_, i) => currentYear - 1 + i)


  return (
    <div className="flex flex-col">
      {!emModal && (
        <DialogHeader className="mb-6">
          <DialogTitle>
            {budget ? "Editar rota" : "Nova rota"}
          </DialogTitle>
          <DialogDescription>
            {budget ? "Ajuste o limite de gastos desta categoria." : "Defina um limite de gastos para uma categoria no mês."}
          </DialogDescription>
        </DialogHeader>
      )}

      <Form {...form}>
        <form id={formId} onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <SecaoDoFormulario titulo="Categoria e período">
            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Categoria</FormLabel>
                  <FormControl>
                    <SeletorCategoria
                      categories={categories}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      disabled={!!budget}
                      fallbackCategory={budget?.category_detail}
                      placeholder="Escolha uma categoria"
                      onCriarNova={!budget ? () => setCriandoCategoria(true) : undefined}
                    />
                  </FormControl>
                  {!!budget && (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>A categoria não pode ser alterada após a criação.</span>
                    </p>
                  )}
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
              control={form.control}
              name="month"
              render={({ field }) => (
                  <FormItem>
                  <FormLabel>Mês</FormLabel>
                  <Select onValueChange={(val) => field.onChange(Number(val))} value={String(field.value)}>
                      <FormControl>
                      <SelectTrigger>
                          <SelectValue placeholder="Mês" />
                      </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                      {months.map((m) => (
                          <SelectItem key={m.value} value={String(m.value)}>
                          {m.label}
                          </SelectItem>
                      ))}
                      </SelectContent>
                  </Select>
                  <FormMessage className="text-xs" />
                  </FormItem>
              )}
              />

              <FormField
              control={form.control}
              name="year"
              render={({ field }) => (
                  <FormItem>
                  <FormLabel>Ano</FormLabel>
                  <Select onValueChange={(val) => field.onChange(Number(val))} value={String(field.value)}>
                      <FormControl>
                      <SelectTrigger>
                          <SelectValue placeholder="Ano" />
                      </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                      {years.map((y) => (
                          <SelectItem key={y} value={String(y)}>
                          {y}
                          </SelectItem>
                      ))}
                      </SelectContent>
                  </Select>
                  <FormMessage className="text-xs" />
                  </FormItem>
              )}
              />
            </div>
          </SecaoDoFormulario>

          <SecaoDoFormulario titulo="Limite planejado">
            <FormField
              control={form.control}
              name="amount_limit"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Limite da rota</FormLabel>
                  <FormControl>
                    <MoneyInput
                      name={field.name}
                      ref={field.ref}
                      variante="destaque"
                      value={field.value ?? ""}
                      onValueChange={(valor) => field.onChange(valor ?? "")}
                      onBlur={field.onBlur}
                      onFocus={(e) => e.target.select()}
                    />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />
          </SecaoDoFormulario>

          {!emModal && (
            <DialogFooter className="pt-2">
              <Button
                  type="button"
                  variant="outline"
                  onClick={onCancel}
              >
                Cancelar
              </Button>
              <Button
                  type="submit"
                  loading={isLoading}
              >
                {budget ? "Salvar alterações" : "Traçar rota"}
              </Button>
            </DialogFooter>
          )}
        </form>
      </Form>

      <ModalDeFormulario
        aberto={criandoCategoria}
        onFechar={() => setCriandoCategoria(false)}
        titulo="Nova categoria"
        descricao="Crie uma categoria de saída para vincular a esta rota."
        icone={Tag}
        tamanho="md"
        acoes={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCriandoCategoria(false)}
              disabled={salvandoCategoria}
            >
              Cancelar
            </Button>
            <Button type="submit" form="form-categoria-rapida-rota" loading={salvandoCategoria}>
              Criar categoria
            </Button>
          </>
        }
      >
        <CategoryForm
          emModal
          formId="form-categoria-rapida-rota"
          defaultType="EXPENSE"
          onLoadingChange={setSalvandoCategoria}
          onSuccess={(criada) => {
            setCriandoCategoria(false)
            void fetchCategories()
            if (criada?.type === "EXPENSE") {
              form.setValue("category", criada.id, { shouldValidate: true, shouldDirty: true })
            } else if (criada) {
              toast.info("Rotas aceitam apenas categorias de saída.")
            }
          }}
          onCancel={() => setCriandoCategoria(false)}
        />
      </ModalDeFormulario>
    </div>
  )
}
