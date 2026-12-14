"use client"

import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CornerDownRight,
  CreditCard,
  PlusCircle,
} from "lucide-react"
import { toast } from "sonner"

import { CreditCardFormDialog } from "@/components/cards/credit-card-form-dialog"
import { CategoryForm } from "@/components/categories/CategoryForm"
import { AvisoCompacto } from "@/components/planos/recurso-bloqueado"
import { TagSelector } from "@/components/tags/TagSelector"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { LucideIcon } from "@/components/ui/icon-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalDeFormulario, SecaoDoFormulario } from "@/components/ui/modal-de-formulario"
import { MoneyInput } from "@/components/ui/money-input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { usePlan } from "@/hooks/use-plan"
import { lerData } from "@/lib/datas"
import { maiorQueZero } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import { textoDaPrincipal } from "@/services/vinculos"
import { CreditCard as CreditCardType } from "@/types/cards"
import { Category } from "@/types/categories"
import { PrincipalDoVinculo, Transaction } from "@/types/transactions"

const formSchema = z.object({
  description: z.string().min(3, "A descrição deve ter pelo menos 3 caracteres."),
  // CONTRATO-17: o valor vai à API como texto decimal ("1234.56")
  amount: z.string().refine(maiorQueZero, "O valor precisa ser maior que zero."),
  date: z.date(),
  category_id: z.string().min(1, "Selecione uma categoria."),
  card_id: z.string().min(1, "Selecione um cartão."),
  installments: z.coerce
    .number()
    .min(1, "Informe pelo menos 1 parcela.")
    .max(99, "O limite é de 99 parcelas.")
    .default(1),
  update_scope: z.enum(["SINGLE", "ALL_FUTURE"]).optional(),
  tags: z.array(z.string()).default([]),
})

type FormValues = z.infer<typeof formSchema>

interface CardExpenseFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  initialData?: Transaction | null
  principal?: PrincipalDoVinculo | null
}

export function CardExpenseFormDialog({
  open,
  onOpenChange,
  onSuccess,
  initialData,
  principal,
}: CardExpenseFormDialogProps) {
  const principalDoNovo = !initialData ? (principal ?? null) : null
  const [categories, setCategories] = useState<any[]>([])
  const [cards, setCards] = useState<CreditCardType[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false)
  const [isCardDialogOpen, setIsCardDialogOpen] = useState(false)
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)

  const { podeUsar, limiteAtingido } = usePlan()
  const compraBloqueada = !initialData && podeUsar("cartoes") === false
  const parceladasLiberadas = podeUsar("compras_parceladas") === true
  const tagsLiberadas = podeUsar("tags") === true
  const limiteCartoesAtingido = limiteAtingido("limite_cartoes")

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      description: "",
      amount: "",
      category_id: "",
      card_id: "",
      installments: 1,
      update_scope: "SINGLE",
    },
  })

  const isEditingInstallment =
    initialData?.is_installment || (initialData?.installment_total || 0) > 1

  const fetchResources = async () => {
    try {
      const [catRes, cardRes] = await Promise.all([
        api.get("/categories/?type=EXPENSE"),
        api.get("/credit-cards/"),
      ])

      const rawCats: Category[] = Array.isArray(catRes.data)
        ? catRes.data
        : (catRes.data?.results ?? [])

      const organized: any[] = []
      rawCats.forEach((parent) => {
        organized.push({ ...parent, isSubcategory: false })
        if (parent.subcategories) {
          parent.subcategories.forEach((child) => {
            organized.push({
              ...child,
              isSubcategory: true,
              parentIcon: parent.icon,
              parentColor: parent.color,
            })
          })
        }
      })

      const rawCards: CreditCardType[] = Array.isArray(cardRes.data)
        ? cardRes.data
        : (cardRes.data?.results ?? [])

      setCategories(organized)
      setCards(rawCards)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao:
          "Não foi possível carregar os cartões e as categorias. Feche o formulário e abra de novo.",
        tentarDeNovo: fetchResources,
      })
    }
  }

  useEffect(() => {
    if (open) {
      void fetchResources()

      if (initialData) {
        form.reset({
          description: initialData.description,
          amount: initialData.amount,
          date: lerData(initialData.purchase_date || initialData.date),
          category_id:
            (typeof initialData.category === "object"
              ? (initialData.category as any).id
              : initialData.category) ||
            initialData.category_detail?.id ||
            "",
          card_id:
            (typeof initialData.credit_card === "object"
              ? (initialData.credit_card as any).id
              : initialData.credit_card) ||
            initialData.credit_card_detail?.id ||
            "",
          installments: initialData.installment_total || 1,
          update_scope: "SINGLE",
          tags: initialData.tags?.map((t: any) => (typeof t === "string" ? t : t.id)) || [],
        })
      } else {
        form.reset({
          description: "",
          amount: "",
          date: new Date(),
          category_id: "",
          card_id: "",
          installments: 1,
          update_scope: "SINGLE",
          tags: [],
        })
      }
    }
  }, [open, initialData, form])

  const onSubmit = async (data: FormValues) => {
    setIsLoading(true)
    try {
      const payload = {
        ...data,
        date: format(data.date, "yyyy-MM-dd"),
        type: initialData ? initialData.type : "CREDIT_CARD_EXPENSE",
      }

      const finalPayload = {
        ...payload,
        credit_card: payload.card_id,
        category: payload.category_id,
        tags: payload.tags,
      }
      delete (finalPayload as any).card_id
      delete (finalPayload as any).category_id
      delete (finalPayload as any).installments

      if (initialData) {
        if (isEditingInstallment) {
          ;(finalPayload as any).update_scope = data.update_scope
        }
        Object.assign(finalPayload, { purchase_date: payload.date })

        await api.put(`/transactions/${initialData.id}/`, finalPayload)
        toast.success("Compra atualizada.")
      } else {
        ;(finalPayload as any).installments = parceladasLiberadas ? data.installments : 1
        if (principalDoNovo) Object.assign(finalPayload, { principal: principalDoNovo.id })

        await api.post("/transactions/credit-card-expense/", finalPayload)
        toast.success("Compra registrada.")
      }

      onSuccess()
      onOpenChange(false)
    } catch (error) {
      tratarErro(error, {
        form,
        campos: {
          description: "description",
          amount: "amount",
          date: "date",
          purchase_date: "date",
          credit_card: "card_id",
          category: "category_id",
          installments: "installments",
          tags: "tags",
          update_scope: "update_scope",
        },
        mensagemPadrao: "Não foi possível salvar a compra. Confira os campos e tente de novo.",
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <>
      <Form {...form}>
        <ModalDeFormulario
          aberto={open}
          onFechar={() => onOpenChange(false)}
          titulo={initialData ? "Editar compra no cartão" : "Nova compra no cartão"}
          descricao={
            initialData
              ? "Ajuste os detalhes desta compra."
              : "Registre uma compra feita no crédito."
          }
          icone={CreditCard}
          tamanho="md"
          onSubmit={compraBloqueada ? undefined : form.handleSubmit(onSubmit)}
          semValidacaoNativa
          acoes={
            compraBloqueada ? (
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Fechar
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={isLoading}
                >
                  Cancelar
                </Button>
                <Button type="submit" loading={isLoading}>
                  {initialData ? "Salvar compra" : "Registrar compra"}
                </Button>
              </>
            )
          }
        >
          {/* VINCULO-01 */}
          {principalDoNovo && !compraBloqueada && (
            <div
              role="note"
              className="rounded-sm border border-l-[3px] border-border border-l-info bg-surface px-4 py-2 text-sm text-fg-secondary"
            >
              {textoDaPrincipal(principalDoNovo)}
            </div>
          )}

          {compraBloqueada ? (
            <AvisoCompacto />
          ) : (
            <>
              <SecaoDoFormulario titulo="Compra e valor">
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem className="space-y-2">
                      <FormLabel>Descrição</FormLabel>
                      <FormControl>
                        <Input placeholder="Ex.: Assinatura de streaming, Jantar" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Valor em linha própria (destaque) */}
                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem className="space-y-2">
                      <FormLabel>Valor total</FormLabel>
                      <FormControl>
                        <MoneyInput
                          variante="destaque"
                          value={field.value ?? ""}
                          onValueChange={(valor) => field.onChange(valor ?? "")}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="date"
                    render={({ field }) => (
                      <FormItem className="flex flex-col space-y-2">
                        <FormLabel>Data da compra</FormLabel>
                        <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn(
                                  "w-full justify-start font-normal",
                                  !field.value && "text-muted-foreground"
                                )}
                              >
                                {field.value ? (
                                  format(field.value, "dd 'de' MMM", { locale: ptBR })
                                ) : (
                                  <span>Selecione a data</span>
                                )}
                                <CalendarIcon
                                  className="ml-auto h-4 w-4 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={(date) => {
                                field.onChange(date)
                                setIsCalendarOpen(false)
                              }}
                              disabled={(date) =>
                                date > new Date("2100-01-01") || date < new Date("1900-01-01")
                              }
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {!initialData && (
                    <FormField
                      control={form.control}
                      name="installments"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel>Parcelas</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="1"
                              max="99"
                              placeholder="1"
                              {...field}
                              value={parceladasLiberadas ? field.value : 1}
                              disabled={!parceladasLiberadas}
                            />
                          </FormControl>
                          {!parceladasLiberadas && <AvisoCompacto className="mt-2" />}
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>
              </SecaoDoFormulario>

              <SecaoDoFormulario titulo="Cartão, categoria e marcadores">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="card_id"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel>Cartão</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione o cartão" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="max-h-[450px] p-2">
                            <div className="flex flex-col">
                              {!limiteCartoesAtingido && (
                                <>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    className="mb-1 w-full justify-start gap-2"
                                    onClick={(e) => {
                                      e.preventDefault()
                                      e.stopPropagation()
                                      setIsCardDialogOpen(true)
                                    }}
                                  >
                                    <PlusCircle aria-hidden="true" />
                                    Novo cartão
                                  </Button>
                                  <div className="mb-2 px-2">
                                    <Separator />
                                  </div>
                                </>
                              )}
                              {cards.map((card) => (
                                <SelectItem key={card.id} value={card.id}>
                                  <div className="flex items-center gap-2">
                                    <span
                                      aria-hidden="true"
                                      className={cn(
                                        "h-2.5 w-2.5 rounded-full",
                                        !card.color && "bg-muted-foreground"
                                      )}
                                      style={card.color ? { backgroundColor: card.color } : undefined}
                                    />
                                    <span>{card.name}</span>
                                  </div>
                                </SelectItem>
                              ))}
                            </div>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="category_id"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel>Categoria</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione a categoria" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="max-h-[450px] p-2">
                            <div className="flex flex-col">
                              <Button
                                type="button"
                                variant="ghost"
                                className="mb-1 w-full justify-start gap-2"
                                onClick={(e) => {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  setIsCategoryDialogOpen(true)
                                }}
                              >
                                <PlusCircle aria-hidden="true" />
                                Criar categoria
                              </Button>

                              <div className="mb-2 px-2">
                                <Separator />
                              </div>

                              {categories.map((cat: any, index: number) => {
                                const isMaster = !cat.isSubcategory
                                const isFirstMaster =
                                  isMaster && !categories.slice(0, index).some((c: any) => !c.isSubcategory)
                                const showSeparator = isMaster && !isFirstMaster

                                return (
                                  <div key={cat.id}>
                                    {showSeparator && (
                                      <div className="my-2 px-2">
                                        <Separator />
                                      </div>
                                    )}
                                    <SelectItem
                                      value={cat.id}
                                      className={cn("group", cat.isSubcategory ? "py-1.5" : "py-2")}
                                    >
                                      <div className={cn("flex items-center gap-3", cat.isSubcategory && "pl-8")}>
                                        {cat.isSubcategory && (
                                          <div className="flex shrink-0 items-center">
                                            <CornerDownRight
                                              className="mr-2 h-3 w-3 text-muted-foreground"
                                              aria-hidden="true"
                                            />
                                          </div>
                                        )}

                                        <div
                                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
                                          style={{
                                            backgroundColor: `${cat.color}15`,
                                            color: cat.color,
                                          }}
                                        >
                                          <LucideIcon name={cat.icon || "Tag"} className="h-4 w-4" />
                                        </div>

                                        <div className="flex flex-col">
                                          <span
                                            className={cn(
                                              "transition-colors duration-fast",
                                              cat.isSubcategory
                                                ? "text-sm text-fg-secondary group-data-[highlighted]:text-foreground"
                                                : "text-sm font-medium"
                                            )}
                                          >
                                            {cat.name}
                                          </span>
                                          {!cat.isSubcategory && (
                                            <span className="text-xs text-muted-foreground">
                                              Categoria principal
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </SelectItem>
                                  </div>
                                )
                              })}
                            </div>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {tagsLiberadas && (
                  <FormField
                    control={form.control}
                    name="tags"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel>Marcadores</FormLabel>
                        <FormControl>
                          <TagSelector selectedTagIds={field.value} onChange={field.onChange} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                {isEditingInstallment && (
                  <FormField
                    control={form.control}
                    name="update_scope"
                    render={({ field }) => (
                      <div className="space-y-3 rounded-sm border border-l-[3px] border-border border-l-warn bg-surface p-4">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <AlertCircle className="h-4 w-4 text-warn" aria-hidden="true" />
                          Alcance da edição
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <Label htmlFor="escopo-das-parcelas">Aplicar a</Label>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger id="escopo-das-parcelas" className="w-[200px]">
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="SINGLE">Só esta parcela</SelectItem>
                              <SelectItem value="ALL_FUTURE">Esta e as próximas</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    )}
                  />
                )}
              </SecaoDoFormulario>
            </>
          )}
        </ModalDeFormulario>
      </Form>

      {/* Modal secundário: nova categoria */}
      <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
        <DialogContent size="sm" layout="formulario" className="bg-card text-card-foreground">
          <DialogHeader className="mb-4">
            <DialogTitle>Nova categoria</DialogTitle>
            <DialogDescription>Crie uma categoria sem sair do lançamento.</DialogDescription>
          </DialogHeader>
          <CategoryForm
            defaultType="EXPENSE"
            onSuccess={(categoriaCriada) => {
              setIsCategoryDialogOpen(false)
              void fetchResources()
              if (categoriaCriada?.id) {
                form.setValue("category_id", categoriaCriada.id, { shouldValidate: true })
              }
            }}
            onCancel={() => setIsCategoryDialogOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Modal secundário: novo cartão */}
      <CreditCardFormDialog
        open={isCardDialogOpen}
        onOpenChange={setIsCardDialogOpen}
        onSuccess={() => void fetchResources()}
      />
    </>
  )
}
