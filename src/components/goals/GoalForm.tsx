"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Building,
  Calendar as CalendarIcon,
  Camera,
  Check,
  ChevronsUpDown,
  ImagePlus,
  Search,
} from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { toast } from "sonner"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Input } from "@/components/ui/input"
import { MoneyInput } from "@/components/ui/money-input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { usePlan } from "@/hooks/use-plan"
import { lerData, paraApi } from "@/lib/datas"
import { formatarMoeda, maiorQueZero } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { buscarInstituicoes, resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { accountsService } from "@/services/accounts"
import { goalsService } from "@/services/goals"
import { Account, AccountType } from "@/types/accounts"
import { Cofrinho, CreateGoalData, Goal } from "@/types/goals"

const goalSchema = z.object({
  name: z.string().min(1, "Informe o nome do destino."),
  description: z.string().optional(),
  // CONTRATO-17 e CONTRATO-19: o MoneyInput lê o valor por AD-009 e entrega
  // o texto decimal ("1500.00") que vai à API
  target_amount: z.string().refine(maiorQueZero, {
    message: "O valor precisa ser maior que zero.",
  }),
  target_date: z.date().optional().nullable(),
  image: z.any().optional(),
  account: z.string().optional().nullable(),
  // Campos para novo cofrinho
  cofrinho_name: z.string().optional(),
  institution: z.string().optional(),
  color: z.string().optional(),
})

type GoalFormValues = z.infer<typeof goalSchema>

interface GoalFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  initialData?: Goal | null
}

function normalizarListaContas(resposta: unknown): Account[] {
  if (Array.isArray(resposta)) return resposta as Account[]
  if (resposta && typeof resposta === "object" && "results" in resposta) {
    const lista = (resposta as { results?: Account[] }).results
    return Array.isArray(lista) ? lista : []
  }
  return []
}

export function GoalForm({ open, onOpenChange, onSuccess, initialData }: GoalFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingPiggyBanks, setIsLoadingPiggyBanks] = useState(false)
  // PERM-20: criar ou excluir muda o uso dos limites do /auth/me
  const { atualizarUso } = usePlan()
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [cofrinhoType, setCofrinhoType] = useState<"new" | "existing">("new")
  const [piggyBanks, setPiggyBanks] = useState<Account[]>([])
  const [instituicaoAberta, setInstituicaoAberta] = useState(false)
  const [buscaInstituicao, setBuscaInstituicao] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)

  const form = useForm<GoalFormValues>({
    resolver: zodResolver(goalSchema),
    defaultValues: {
      name: "",
      description: "",
      target_amount: "",
      target_date: null,
      image: null,
      account: null,
      cofrinho_name: "",
      institution: "other",
      color: "#10b981",
    },
  })

  const selectedInstitution = form.watch("institution")
  const selectedColor = form.watch("color")
  const selectedCofrinhoNome = form.watch("cofrinho_name")
  const goalName = form.watch("name")

  const instituicaoEscolhida = useMemo(
    () =>
      selectedInstitution && selectedInstitution !== "other"
        ? resolverInstituicao(selectedInstitution)
        : null,
    [selectedInstitution]
  )

  const previaInstituicao = useMemo(
    () => resolverInstituicao(selectedInstitution, selectedCofrinhoNome || goalName),
    [selectedInstitution, selectedCofrinhoNome, goalName]
  )

  const instituicoesFiltradas = useMemo(
    () => buscarInstituicoes(buscaInstituicao, 40),
    [buscaInstituicao]
  )

  useEffect(() => {
    if (!instituicaoAberta) setBuscaInstituicao("")
  }, [instituicaoAberta])

  // Auto-fill cofrinho name if empty
  useEffect(() => {
    if (goalName && !form.getValues("cofrinho_name")) {
      form.setValue("cofrinho_name", `Cofrinho: ${goalName}`)
    }
  }, [goalName, form])

  const fetchPiggyBanks = useCallback(async () => {
    try {
      setIsLoadingPiggyBanks(true)
      const rawAccounts = await accountsService.getAccounts()
      const listaContas = normalizarListaContas(rawAccounts)
      let filtered = listaContas.filter(
        (acc: Account) =>
          String(acc.type ?? "").toUpperCase() === AccountType.PIGGY_BANK &&
          acc.is_active !== false
      )

      if (filtered.length === 0 && typeof goalsService.getPiggyBanks === "function") {
        const cofrinhos: Cofrinho[] | undefined = await goalsService.getPiggyBanks()
        if (Array.isArray(cofrinhos) && cofrinhos.length > 0) {
          filtered = cofrinhos.map((c) => ({
            id: c.account_id,
            name: c.name,
            type: AccountType.PIGGY_BANK,
            balance: c.balance,
            initial_balance: "0.00",
            is_active: true,
            created_at: "",
            updated_at: "",
          }))
        }
      }

      setPiggyBanks(filtered)
    } catch (error) {
      // CONTRATO-33: nenhuma falha silenciosa
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar os cofrinhos. Tente de novo.",
        tentarDeNovo: fetchPiggyBanks,
      })
    } finally {
      setIsLoadingPiggyBanks(false)
    }
  }, [])

  useEffect(() => {
    if (open) {
      void fetchPiggyBanks()
    }
  }, [open, fetchPiggyBanks])

  useEffect(() => {
    if (initialData) {
      form.reset({
        name: initialData.name,
        description: initialData.description ?? "",
        target_amount: initialData.target_amount,
        // CONTRATO-24: a data-alvo não tem hora; lida no dia gravado
        target_date: initialData.target_date ? lerData(initialData.target_date) : null,
        image: initialData.image ?? null,
        account: initialData.account ?? null,
      })
      setImagePreview(initialData.image ?? null)
      if (initialData.account) setCofrinhoType("existing")
    } else {
      form.reset({
        name: "",
        description: "",
        target_amount: "",
        target_date: null,
        image: null,
        account: null,
        cofrinho_name: "",
        institution: "other",
        color: "#10b981",
      })
      setImagePreview(null)
      setCofrinhoType("new")
    }
  }, [initialData, form, open])

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      form.setValue("image", file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setImagePreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const onSubmit = async (values: GoalFormValues) => {
    try {
      setIsLoading(true)
      const data: Partial<CreateGoalData> & { name: string; target_amount: string } = {
        name: values.name,
        description: values.description,
        target_amount: values.target_amount,
        // CONTRATO-25: enviada como AAAA-MM-DD, sem hora
        target_date: values.target_date ? paraApi(values.target_date) : undefined,
        image: values.image,
      }

      if (cofrinhoType === "existing") {
        data.account = values.account ?? undefined
      } else {
        data.cofrinho_name = values.cofrinho_name
        data.institution = values.institution === "other" ? "" : values.institution
        data.color = values.color
      }

      if (initialData) {
        await goalsService.updateGoal(initialData.id, data)
        toast.success("Destino atualizado.")
      } else {
        await goalsService.createGoal(data as CreateGoalData)
        toast.success("Destino criado.")
        void atualizarUso()
      }

      onSuccess()
      onOpenChange(false)
    } catch (error) {
      // CONTRATO-30: o erro de cada campo vai para o campo
      tratarErro(error, {
        form,
        campos: [
          "name",
          "description",
          "target_amount",
          "target_date",
          "account",
          "cofrinho_name",
          "institution",
          "color",
          "image",
        ],
        mensagemPadrao: "Não foi possível salvar o destino. Confira os campos e tente de novo.",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const cofrinhoVinculado = piggyBanks.find((b) => String(b.id) === String(initialData?.account))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-[520px]">
        <DialogHeader className="space-y-1 border-b border-border p-6">
          <DialogTitle>{initialData ? "Editar destino" : "Novo destino"}</DialogTitle>
          <DialogDescription>
            Defina o valor, o prazo e o cofrinho, a conta onde o dinheiro fica.
          </DialogDescription>
        </DialogHeader>

        <div className="custom-scrollbar max-h-[68vh] overflow-y-auto px-6 py-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
              {/* Seção 1: o objetivo */}
              <section className="space-y-4">
                <h3 className="label text-muted-foreground">Informações básicas</h3>

                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome do destino</FormLabel>
                      <FormControl>
                        <Input placeholder="Ex.: Viagem de férias 2026" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="target_amount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Valor alvo</FormLabel>
                        <FormControl>
                          <MoneyInput
                            name={field.name}
                            ref={field.ref}
                            variante="destaque"
                            value={field.value}
                            onValueChange={(valor) => field.onChange(valor ?? "")}
                            onBlur={field.onBlur}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="target_date"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Prazo</FormLabel>
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                type="button"
                                variant="outline"
                                className={cn(
                                  "w-full justify-between border-border-input px-3 font-normal",
                                  !field.value && "text-muted-foreground"
                                )}
                              >
                                {field.value ? (
                                  <span className="value-m">
                                    {format(field.value, "MM/yyyy", { locale: ptBR })}
                                  </span>
                                ) : (
                                  <span>Opcional</span>
                                )}
                                <CalendarIcon className="text-muted-foreground" aria-hidden="true" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="end">
                            <Calendar
                              mode="single"
                              selected={field.value ?? undefined}
                              onSelect={field.onChange}
                              disabled={(date) => date < new Date()}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </FormItem>
                    )}
                  />
                </div>
              </section>

              {/* Seção 2: o cofrinho */}
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="label text-muted-foreground">Cofrinho</h3>
                  <LogoInstituicao
                    instituicao={previaInstituicao}
                    corFallback={selectedColor}
                    tipoConta={AccountType.PIGGY_BANK}
                    tamanho="xs"
                  />
                </div>

                {!initialData ? (
                  <Tabs
                    value={cofrinhoType}
                    onValueChange={(val) => {
                      const next = val as "new" | "existing"
                      setCofrinhoType(next)
                      if (next === "existing" && piggyBanks.length === 0 && !isLoadingPiggyBanks) {
                        void fetchPiggyBanks()
                      }
                    }}
                    className="w-full"
                  >
                    <TabsList className="mb-4 grid w-full grid-cols-2">
                      <TabsTrigger value="new">Novo cofrinho</TabsTrigger>
                      <TabsTrigger value="existing">Usar existente</TabsTrigger>
                    </TabsList>

                    <TabsContent value="new" className="space-y-4">
                      <FormField
                        control={form.control}
                        name="cofrinho_name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Nome do cofrinho</FormLabel>
                            <FormControl>
                              <Input placeholder="Ex.: Cofrinho viagem" {...field} />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <FormField
                          control={form.control}
                          name="institution"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Instituição</FormLabel>
                              <Popover open={instituicaoAberta} onOpenChange={setInstituicaoAberta} modal>
                                <PopoverTrigger asChild>
                                  <FormControl>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      role="combobox"
                                      aria-expanded={instituicaoAberta}
                                      className="w-full justify-between px-3 font-normal"
                                    >
                                      <span className="flex min-w-0 items-center gap-2">
                                        {instituicaoEscolhida ? (
                                          <>
                                            <LogoInstituicao
                                              instituicao={instituicaoEscolhida}
                                              tamanho="xs"
                                            />
                                            <span className="truncate">{instituicaoEscolhida.nome}</span>
                                          </>
                                        ) : (
                                          <>
                                            <Building
                                              className="h-4 w-4 shrink-0 text-muted-foreground"
                                              aria-hidden="true"
                                            />
                                            <span className="truncate text-muted-foreground">
                                              Outro / Sem instituição
                                            </span>
                                          </>
                                        )}
                                      </span>
                                      <ChevronsUpDown
                                        className="ml-2 h-4 w-4 shrink-0 opacity-50"
                                        aria-hidden="true"
                                      />
                                    </Button>
                                  </FormControl>
                                </PopoverTrigger>
                                <PopoverContent align="start" className="w-[300px] p-0 sm:w-[320px]">
                                  <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                                    <Search
                                      className="h-4 w-4 shrink-0 text-muted-foreground"
                                      aria-hidden="true"
                                    />
                                    <Input
                                      value={buscaInstituicao}
                                      onChange={(e) => setBuscaInstituicao(e.target.value)}
                                      placeholder="Buscar banco, código ou benefício..."
                                      aria-label="Buscar instituição"
                                      className="h-7 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                                    />
                                  </div>
                                  <div className="max-h-[240px] space-y-0.5 overflow-y-auto p-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        field.onChange("other")
                                        setInstituicaoAberta(false)
                                      }}
                                      className={cn(
                                        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-elevated",
                                        (!field.value || field.value === "other") &&
                                          "bg-elevated font-medium"
                                      )}
                                    >
                                      <span className="flex items-center gap-2">
                                        <Building
                                          className="h-4 w-4 text-muted-foreground"
                                          aria-hidden="true"
                                        />
                                        <span>Outro / Sem instituição</span>
                                      </span>
                                      {(!field.value || field.value === "other") && (
                                        <Check
                                          className="h-4 w-4 text-gold-line"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </button>

                                    {instituicoesFiltradas.length === 0 ? (
                                      <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                                        Nenhuma instituição encontrada.
                                      </p>
                                    ) : (
                                      instituicoesFiltradas.map((inst) => {
                                        const selecionada = instituicaoEscolhida?.id === inst.id
                                        return (
                                          <button
                                            key={inst.id}
                                            type="button"
                                            onClick={() => {
                                              field.onChange(inst.id)
                                              form.setValue("color", inst.cor)
                                              setInstituicaoAberta(false)
                                            }}
                                            className={cn(
                                              "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-elevated",
                                              selecionada && "bg-elevated font-medium"
                                            )}
                                          >
                                            <span className="flex min-w-0 items-center gap-2.5">
                                              <LogoInstituicao instituicao={inst} tamanho="xs" />
                                              <span className="truncate">{inst.nome}</span>
                                            </span>
                                            <span className="flex shrink-0 items-center gap-1.5">
                                              {inst.compe && (
                                                <span className="font-mono text-[11px] text-muted-foreground">
                                                  {inst.compe}
                                                </span>
                                              )}
                                              {selecionada && (
                                                <Check
                                                  className="h-4 w-4 text-gold-line"
                                                  aria-hidden="true"
                                                />
                                              )}
                                            </span>
                                          </button>
                                        )
                                      })
                                    )}
                                  </div>
                                </PopoverContent>
                              </Popover>
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="color"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Cor</FormLabel>
                              <FormControl>
                                <div className="flex gap-2">
                                  {/* A cor do cofrinho é dado do usuário */}
                                  <div
                                    className="relative h-9 w-9 shrink-0 rounded-md border border-border-input"
                                    style={{ backgroundColor: field.value }}
                                  >
                                    <Input
                                      type="color"
                                      {...field}
                                      aria-label="Escolher a cor"
                                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                    />
                                  </div>
                                  <Input
                                    {...field}
                                    className="flex-1 font-mono uppercase"
                                    maxLength={7}
                                    placeholder="#000000"
                                  />
                                </div>
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      </div>
                    </TabsContent>

                    <TabsContent value="existing">
                      <FormField
                        control={form.control}
                        name="account"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Cofrinhos disponíveis</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value ?? ""}>
                              <FormControl>
                                <SelectTrigger className="h-auto min-h-9 py-2">
                                  <SelectValue placeholder="Selecione um cofrinho" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {isLoadingPiggyBanks && piggyBanks.length === 0 ? (
                                  <div className="p-4 text-center text-sm text-muted-foreground">
                                    Carregando cofrinhos...
                                  </div>
                                ) : piggyBanks.length > 0 ? (
                                  piggyBanks.map((bank) => {
                                    const inst = resolverInstituicao(bank.institution, bank.name)
                                    return (
                                      <SelectItem key={bank.id} value={String(bank.id)} className="py-2">
                                        <div className="flex items-center gap-2.5">
                                          <LogoInstituicao
                                            instituicao={inst}
                                            corFallback={bank.color}
                                            tipoConta={AccountType.PIGGY_BANK}
                                            tamanho="xs"
                                          />
                                          <div className="flex flex-col">
                                            <span className="text-sm font-medium">{bank.name}</span>
                                            <span className="text-xs text-muted-foreground">
                                              Saldo real: {formatarMoeda(bank.balance)}
                                            </span>
                                          </div>
                                        </div>
                                      </SelectItem>
                                    )
                                  })
                                ) : (
                                  <div className="p-4 text-center text-sm text-muted-foreground">
                                    Nenhum cofrinho ativo. Crie um novo cofrinho.
                                  </div>
                                )}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </TabsContent>
                  </Tabs>
                ) : (
                  <div className="flex items-center gap-3 rounded-xl border border-border bg-elevated p-4">
                    <LogoInstituicao
                      instituicao={
                        cofrinhoVinculado
                          ? resolverInstituicao(cofrinhoVinculado.institution, cofrinhoVinculado.name)
                          : null
                      }
                      corFallback={cofrinhoVinculado?.color}
                      tipoConta={AccountType.PIGGY_BANK}
                      tamanho="sm"
                    />
                    <div>
                      <p className="label text-muted-foreground">Cofrinho vinculado</p>
                      <p className="text-sm font-medium">
                        {cofrinhoVinculado?.name ?? "Cofrinho do destino"}
                      </p>
                    </div>
                  </div>
                )}
              </section>

              {/* Seção 3: personalização */}
              <section className="space-y-4">
                <h3 className="label text-muted-foreground">Personalização</h3>

                <div className="space-y-2">
                  <p className="text-sm font-medium" id="capa-da-meta">
                    Capa do destino
                  </p>
                  <button
                    type="button"
                    aria-labelledby="capa-da-meta"
                    aria-describedby="capa-da-meta-ajuda"
                    className={cn(
                      "relative flex h-36 w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed bg-elevated/50 transition-colors duration-fast ease-az-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      imagePreview ? "border-border" : "border-border-strong hover:bg-elevated"
                    )}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {imagePreview ? (
                      <img
                        src={imagePreview}
                        alt="Prévia da capa"
                        className="relative z-10 h-full w-full object-contain p-2"
                      />
                    ) : (
                      <span className="flex flex-col items-center gap-2 text-muted-foreground">
                        <ImagePlus className="h-5 w-5" aria-hidden="true" />
                        <span className="text-sm">Escolher imagem</span>
                      </span>
                    )}
                  </button>
                  <p
                    id="capa-da-meta-ajuda"
                    className="flex items-center gap-1.5 text-xs text-muted-foreground"
                  >
                    {imagePreview && <Camera className="h-3.5 w-3.5" aria-hidden="true" />}
                    {imagePreview
                      ? "Clique na imagem para trocar."
                      : "Opcional. Aparece no topo do cartão do destino."}
                  </p>
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept="image/*"
                    onChange={handleImageChange}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Notas</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="O que este destino significa para você"
                          className="h-24 resize-none"
                          {...field}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </section>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button type="submit" loading={isLoading}>
                  {initialData ? "Salvar destino" : "Criar destino"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  )
}
