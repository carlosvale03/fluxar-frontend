"use client"

import { Fragment, useEffect, useMemo, useState } from "react"
import {
  Check,
  CornerDownRight,
  Layers,
  LayoutGrid,
  MoreVertical,
  Pencil,
  PlusCircle,
  Search,
  Tag,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import {
  CategoriaCard,
  ClasseDaCategoria,
  getCategoryIcon,
  IconeDaCategoria,
} from "@/components/categories/categoria-card"
import { CategoryForm } from "@/components/categories/CategoryForm"
import { GerenciarClasses } from "@/components/categories/GerenciarClasses"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { AvisoDeLimite } from "@/components/planos/aviso-de-limite"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ConfirmacaoDestrutiva } from "@/components/ui/confirmacao-destrutiva"
import { ModalDeFormulario } from "@/components/ui/modal-de-formulario"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { usePlan } from "@/hooks/use-plan"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { deleteCategory, getCategories } from "@/services/categories"
import { getExpenseClasses } from "@/services/expense-classes"
import { Category, ExpenseClass } from "@/types/categories"

type FiltroResumo = "ALL" | "EXPENSE" | "INCOME" | "SEM_CLASSE"

const classeDoFiltro = (ativo: boolean) =>
  cn(
    "transition-colors duration-fast",
    ativo ? "border-gold-line bg-elevated text-foreground" : "text-fg-secondary"
  )

const ACOES_DA_LINHA =
  "flex justify-end gap-1 transition-opacity duration-fast ease-az-out sm:opacity-75 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"

function SemCategorias({
  buscando,
  onLimparFiltros,
  onCriar,
  criacaoBloqueada,
}: {
  buscando: boolean
  onLimparFiltros: () => void
  onCriar: () => void
  criacaoBloqueada: boolean
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong px-6 py-14 text-center">
      {buscando ? (
        <Search className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
      ) : (
        <Tag className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
      )}
      <h2 className="display-s text-foreground">
        {buscando ? "Nenhuma categoria neste recorte" : "Nenhuma categoria cadastrada"}
      </h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        {buscando
          ? "Ajuste a busca ou limpe os filtros para ver todas as categorias."
          : "Crie uma categoria para organizar suas saídas e entradas."}
      </p>
      {buscando ? (
        <Button variant="outline" onClick={onLimparFiltros}>
          Limpar filtros
        </Button>
      ) : (
        <Button variant="outline" disabled={criacaoBloqueada} onClick={onCriar}>
          Criar categoria
        </Button>
      )}
    </div>
  )
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [filtroResumo, setFiltroResumo] = useState<FiltroResumo>("ALL")
  const [modoVisao, setModoVisao] = useState<"agrupado" | "grade">("agrupado")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null)
  const [creatingSubcategoryFor, setCreatingSubcategoryFor] = useState<Category | null>(null)
  const [salvandoModal, setSalvandoModal] = useState(false)
  const [classes, setClasses] = useState<ExpenseClass[]>([])

  const { limite, limiteAtingido, atualizarUso } = usePlan()
  const limiteDeSubcategorias = limite("limite_subcategorias")?.limit ?? null
  const criacaoBloqueada = limiteAtingido("limite_categorias")

  const subcategoriasAtivas = (parent: Category) =>
    (categories.find((c) => c.id === parent.id) ?? parent).subcategories?.filter(
      (s) => s.is_active !== false
    ).length ?? 0

  const subcategoriasNoLimite = (parent: Category) =>
    limiteAtingido("limite_subcategorias", subcategoriasAtivas(parent))

  const fetchClasses = async () => {
    try {
      const data = await getExpenseClasses()
      setClasses(Array.isArray(data) ? data : [])
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar as classes.",
        tentarDeNovo: fetchClasses,
      })
    }
  }

  const fetchCategories = async () => {
    try {
      setIsLoading(true)
      const data = await getCategories()
      setCategories(Array.isArray(data) ? data : [])
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar as categorias.",
        tentarDeNovo: fetchCategories,
      })
    } finally {
      setIsLoading(false)
    }
  }

  const refreshCategories = async () => {
    try {
      const data = await getCategories()
      setCategories(Array.isArray(data) ? data : [])
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar as categorias.",
        tentarDeNovo: refreshCategories,
      })
    }
  }

  useEffect(() => {
    void fetchCategories()
    void fetchClasses()
  }, [])

  const handleDelete = async () => {
    if (!deletingCategory) return

    try {
      await deleteCategory(deletingCategory.id)
      toast.success("Categoria excluída.")
      void atualizarUso()
      void refreshCategories()
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao:
          "Não foi possível excluir a categoria. Confira se há lançamentos ligados a ela e tente de novo.",
      })
      throw error
    }
  }

  const resumo = useMemo(() => {
    let despesasPrincipais = 0
    let receitasPrincipais = 0
    let totalSubcategorias = 0
    let despesasSubcategorias = 0
    let receitasSubcategorias = 0
    let semClasseQtd = 0

    for (const cat of categories) {
      const subs = cat.subcategories ?? []
      totalSubcategorias += subs.length
      if (cat.type === "EXPENSE") {
        despesasPrincipais += 1
        despesasSubcategorias += subs.length
        if (!cat.effective_class) semClasseQtd += 1
        for (const sub of subs) {
          if (!sub.effective_class) semClasseQtd += 1
        }
      } else {
        receitasPrincipais += 1
        receitasSubcategorias += subs.length
      }
    }

    return {
      totalPrincipais: categories.length,
      totalSubcategorias,
      despesasPrincipais,
      receitasPrincipais,
      despesasSubcategorias,
      receitasSubcategorias,
      semClasseQtd,
    }
  }, [categories])

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    return categories.filter((cat) => {
      if (filtroResumo === "EXPENSE" && cat.type !== "EXPENSE") return false
      if (filtroResumo === "INCOME" && cat.type !== "INCOME") return false
      if (filtroResumo === "SEM_CLASSE") {
        if (cat.type !== "EXPENSE") return false
        const maeSemClasse = !cat.effective_class
        const filhaSemClasse = cat.subcategories?.some((s) => !s.effective_class) ?? false
        if (!maeSemClasse && !filhaSemClasse) return false
      }

      if (!q) return true
      const parentMatches = cat.name.toLowerCase().includes(q)
      const childMatches = cat.subcategories?.some((sub) => sub.name.toLowerCase().includes(q))
      return parentMatches || childMatches
    })
  }, [categories, filtroResumo, searchQuery])

  const expenseCategories = useMemo(
    () => filteredCategories.filter((cat) => cat.type === "EXPENSE"),
    [filteredCategories]
  )
  const incomeCategories = useMemo(
    () => filteredCategories.filter((cat) => cat.type === "INCOME"),
    [filteredCategories]
  )

  const grupos = useMemo(() => {
    const lista: {
      id: "expenses" | "incomes"
      titulo: string
      apoio: string
      mostrarClasse: boolean
      itens: Category[]
    }[] = []

    if (expenseCategories.length > 0) {
      lista.push({
        id: "expenses",
        titulo: "Despesas",
        apoio: "Categorias de saída e compras no cartão",
        mostrarClasse: true,
        itens: expenseCategories,
      })
    }
    if (incomeCategories.length > 0) {
      lista.push({
        id: "incomes",
        titulo: "Receitas",
        apoio: "Categorias de entrada e rendimentos",
        mostrarClasse: false,
        itens: incomeCategories,
      })
    }

    return lista
  }, [expenseCategories, incomeCategories])

  const filtroAtivo = searchQuery.trim() !== "" || filtroResumo !== "ALL"

  const limparFiltros = () => {
    setSearchQuery("")
    setFiltroResumo("ALL")
  }

  const leituraZimi = useMemo((): {
    estado: ZimiEstado
    titulo: string
    fala: string
    acao?: { rotulo: string; onClick: () => void; disabled?: boolean }
  } => {
    if (categories.length === 0) {
      return {
        estado: "boas-vindas",
        titulo: "Organize suas categorias",
        fala: "Crie categorias de despesa e receita para classificar lançamentos e planejar rotas.",
        acao: {
          rotulo: "Criar categoria",
          onClick: () => setIsCreateOpen(true),
          disabled: criacaoBloqueada,
        },
      }
    }

    if (filteredCategories.length === 0 && filtroAtivo) {
      return {
        estado: "analisando",
        titulo: "Nada com este filtro",
        fala: "Nenhuma categoria corresponde à busca ou filtro selecionado.",
        acao: {
          rotulo: "Limpar filtros",
          onClick: limparFiltros,
        },
      }
    }

    if (resumo.semClasseQtd > 0) {
      return {
        estado: "analisando",
        titulo:
          resumo.semClasseQtd === 1
            ? "1 despesa sem classe"
            : `${resumo.semClasseQtd} despesas sem classe`,
        fala: "Definir se a categoria é essencial ou dispensável melhora a leitura do orçamento.",
        acao: {
          rotulo: filtroResumo === "SEM_CLASSE" ? "Ver todas" : "Filtrar sem classe",
          onClick: () =>
            setFiltroResumo((prev) => (prev === "SEM_CLASSE" ? "ALL" : "SEM_CLASSE")),
        },
      }
    }

    return {
      estado: "no-rumo",
      titulo: "Categorias classificadas",
      fala: "Todas as categorias de despesa já possuem classe definida para acompanhar o mês.",
    }
  }, [categories.length, criacaoBloqueada, filteredCategories.length, filtroAtivo, filtroResumo, resumo.semClasseQtd])

  const CategoryMobileList = ({
    data,
    mostrarClasse = false,
  }: {
    data: Category[]
    mostrarClasse?: boolean
  }) => (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border/70 bg-card/80 sm:hidden">
      {data.map((category) => (
        <li key={category.id}>
          <div className="flex items-center gap-3 p-4">
            <IconeDaCategoria cor={category.color} icone={getCategoryIcon(category)} />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="truncate text-sm font-semibold text-foreground">{category.name}</p>
                {category.is_default && (
                  <Badge variant="secondary" className="text-[10px]">
                    Padrão
                  </Badge>
                )}
              </div>
              {mostrarClasse && (
                <div className="mt-1">
                  <ClasseDaCategoria categoria={category} />
                </div>
              )}
              {category.subcategories && category.subcategories.length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {category.subcategories.length}{" "}
                  {category.subcategories.length === 1 ? "subcategoria" : "subcategorias"}
                </p>
              )}
            </div>

            <div className="flex items-center">
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10"
                disabled={subcategoriasNoLimite(category)}
                aria-label={`Nova subcategoria em ${category.name}`}
                onClick={() => setCreatingSubcategoryFor(category)}
              >
                <PlusCircle aria-hidden="true" />
              </Button>

              {!category.is_default && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-10 w-10"
                      aria-label={`Ações de ${category.name}`}
                    >
                      <MoreVertical aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-[180px]">
                    <DropdownMenuItem onClick={() => setEditingCategory(category)} className="gap-2">
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Editar categoria</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setDeletingCategory(category)}
                      className="gap-2 text-outflow focus:text-outflow"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Excluir categoria</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>

          {category.subcategories && category.subcategories.length > 0 && (
            <ul className="divide-y divide-border border-t border-border bg-surface/40">
              {category.subcategories.map((child) => (
                <li key={child.id} className="flex items-center gap-3 py-3 pl-8 pr-4">
                  <CornerDownRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <IconeDaCategoria cor={child.color} icone={getCategoryIcon(child)} pequeno />

                  <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                    <span className="max-w-full truncate text-sm text-fg-secondary">{child.name}</span>
                    {mostrarClasse && <ClasseDaCategoria categoria={child} />}
                  </div>

                  {!child.is_default && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-10 w-10"
                          aria-label={`Ações de ${child.name}`}
                        >
                          <MoreVertical aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-[150px]">
                        <DropdownMenuItem onClick={() => setEditingCategory(child)} className="gap-2">
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          <span>Editar</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => setDeletingCategory(child)}
                          className="gap-2 text-outflow focus:text-outflow"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span>Excluir</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )

  const CategoryTable = ({
    data,
    mostrarClasse = false,
  }: {
    data: Category[]
    mostrarClasse?: boolean
  }) => (
    <div className="hidden overflow-hidden rounded-2xl border border-border/70 bg-card/80 sm:block">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="label text-muted-foreground">Categoria</TableHead>
            {mostrarClasse && (
              <TableHead className="label text-muted-foreground">Classe</TableHead>
            )}
            <TableHead className="label text-muted-foreground">Subcategorias</TableHead>
            <TableHead className="label text-right text-muted-foreground">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((parent) => (
            <Fragment key={parent.id}>
              <TableRow className="group">
                <TableCell>
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="h-6 w-1 shrink-0 rounded-full"
                      style={{ backgroundColor: parent.color || "#64748B" }}
                    />
                    <IconeDaCategoria cor={parent.color} icone={getCategoryIcon(parent)} />
                    <span className="font-semibold text-foreground">{parent.name}</span>
                    {parent.is_default && <Badge variant="secondary">Padrão</Badge>}
                  </div>
                </TableCell>
                {mostrarClasse && (
                  <TableCell>
                    <ClasseDaCategoria categoria={parent} />
                  </TableCell>
                )}
                <TableCell>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {subcategoriasAtivas(parent)}
                    {limiteDeSubcategorias !== null && ` / ${limiteDeSubcategorias}`}
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <div className={ACOES_DA_LINHA}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setCreatingSubcategoryFor(parent)}
                      disabled={subcategoriasNoLimite(parent)}
                      aria-label={`Nova subcategoria em ${parent.name}`}
                      title="Nova subcategoria"
                    >
                      <PlusCircle aria-hidden="true" />
                    </Button>
                    {!parent.is_default && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Editar ${parent.name}`}
                          title="Editar"
                          onClick={() => setEditingCategory(parent)}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-outflow hover:bg-outflow/10 hover:text-outflow"
                          aria-label={`Excluir ${parent.name}`}
                          title="Excluir"
                          onClick={() => setDeletingCategory(parent)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>

              {parent.subcategories?.map((child) => (
                <TableRow key={child.id} className="group bg-surface/35 hover:bg-elevated/60">
                  <TableCell className="py-2">
                    <div className="flex items-center gap-3 pl-5">
                      <CornerDownRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <IconeDaCategoria cor={child.color} icone={getCategoryIcon(child)} pequeno />
                      <span className="text-sm text-fg-secondary">{child.name}</span>
                    </div>
                  </TableCell>
                  {mostrarClasse && (
                    <TableCell className="py-2">
                      <ClasseDaCategoria categoria={child} />
                    </TableCell>
                  )}
                  <TableCell className="py-2" />
                  <TableCell className="py-2 text-right">
                    {!child.is_default && (
                      <div className={ACOES_DA_LINHA}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Editar ${child.name}`}
                          title="Editar"
                          onClick={() => setEditingCategory(child)}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-outflow hover:bg-outflow/10 hover:text-outflow"
                          aria-label={`Excluir ${child.name}`}
                          title="Excluir"
                          onClick={() => setDeletingCategory(child)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  )

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8 md:px-6">
      <CabecalhoDePagina
        titulo="Categorias"
        apoio="Categorias e classes"
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            {/* CLASSE-03 a CLASSE-09: classes de saída, ao lado de Criar categoria */}
            <GerenciarClasses
              onAlterar={() => {
                void refreshCategories()
                void fetchClasses()
              }}
            />

            <Button disabled={criacaoBloqueada} onClick={() => setIsCreateOpen(true)}>
              <PlusCircle aria-hidden="true" />
              Criar categoria
            </Button>
          </div>
        }
      />

      <ModalDeFormulario
        aberto={isCreateOpen}
        onFechar={() => setIsCreateOpen(false)}
        titulo="Nova categoria"
        descricao="Crie uma categoria para organizar entradas ou saídas."
        icone={Tag}
        tamanho="md"
        acoes={
          <>
            <Button type="button" variant="ghost" onClick={() => setIsCreateOpen(false)} disabled={salvandoModal}>
              Cancelar
            </Button>
            <Button type="submit" form="form-nova-categoria" loading={salvandoModal}>
              Criar categoria
            </Button>
          </>
        }
      >
        <CategoryForm
          emModal
          formId="form-nova-categoria"
          classes={classes}
          onLoadingChange={setSalvandoModal}
          onClassesChanged={() => {
            void refreshCategories()
            void fetchClasses()
          }}
          onSuccess={() => {
            setIsCreateOpen(false)
            void refreshCategories()
          }}
          onCancel={() => setIsCreateOpen(false)}
        />
      </ModalDeFormulario>

      {/* PERM-20: uso e limite de categorias principais do plano */}
      <div className="mb-6">
        <AvisoDeLimite chave="limite_categorias" rotulo="categorias" />
      </div>

      {/* Faixa de Resumo Consolidado + Zimi contextual */}
      {isLoading ? (
        <section aria-label="Resumo das categorias" className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
            <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-8 w-24" />
                </div>
                <Skeleton className="h-5 w-28 rounded-full" />
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <Skeleton className="h-[74px] rounded-xl" />
                <Skeleton className="h-[74px] rounded-xl" />
                <Skeleton className="h-[74px] rounded-xl" />
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border border-border-subtle bg-surface lg:col-span-4">
            <CardContent className="flex h-full items-center gap-3.5 p-5">
              <Skeleton className="h-[60px] w-[60px] shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-full" />
              </div>
            </CardContent>
          </Card>
        </section>
      ) : (
        <section aria-label="Resumo das categorias" className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
            <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setFiltroResumo("ALL")}
                  aria-pressed={filtroResumo === "ALL"}
                  className={cn(
                    "-mx-2 -my-1 cursor-pointer rounded-xl px-2 py-1 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    filtroResumo !== "ALL" && "hover:bg-elevated/70"
                  )}
                >
                  <p className="label text-muted-foreground">Total de categorias</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground sm:text-3xl">
                    {resumo.totalPrincipais}
                  </p>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="font-mono text-xs">
                    {resumo.totalSubcategorias}{" "}
                    {resumo.totalSubcategorias === 1 ? "subcategoria" : "subcategorias"}
                  </Badge>
                  {resumo.despesasPrincipais > 0 && (
                    <Badge
                      variant={resumo.semClasseQtd > 0 ? "warning" : "success"}
                      className="text-xs"
                    >
                      {resumo.semClasseQtd > 0
                        ? `${resumo.semClasseQtd} sem classificação`
                        : "Todas classificadas"}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() =>
                    setFiltroResumo((prev) => (prev === "EXPENSE" ? "ALL" : "EXPENSE"))
                  }
                  aria-pressed={filtroResumo === "EXPENSE"}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    filtroResumo === "EXPENSE"
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Despesas</p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-base font-semibold tabular-nums text-outflow">
                      {resumo.despesasPrincipais}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {resumo.despesasSubcategorias} sub
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFiltroResumo((prev) => (prev === "INCOME" ? "ALL" : "INCOME"))
                  }
                  aria-pressed={filtroResumo === "INCOME"}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    filtroResumo === "INCOME"
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Receitas</p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-base font-semibold tabular-nums text-inflow">
                      {resumo.receitasPrincipais}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {resumo.receitasSubcategorias} sub
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFiltroResumo((prev) => (prev === "SEM_CLASSE" ? "ALL" : "SEM_CLASSE"))
                  }
                  aria-pressed={filtroResumo === "SEM_CLASSE"}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    filtroResumo === "SEM_CLASSE"
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Sem classificação</p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-base font-semibold tabular-nums text-foreground">
                      {resumo.semClasseQtd}
                    </span>
                    <span className="text-xs text-muted-foreground">em despesas</span>
                  </div>
                </button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border border-border-subtle bg-surface lg:col-span-4">
            <CardContent className="flex h-full items-center gap-3.5 p-5">
              <div className="shrink-0">
                <Zimi estado={leituraZimi.estado} tamanho={60} interativo ignorarPreferencia />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-semibold text-foreground">{leituraZimi.titulo}</p>
                <p className="text-xs leading-relaxed text-fg-secondary">{leituraZimi.fala}</p>
                {leituraZimi.acao && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={leituraZimi.acao.disabled}
                    onClick={leituraZimi.acao.onClick}
                    className="mt-1 h-7 px-2.5 text-xs"
                  >
                    {leituraZimi.acao.rotulo}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Filtros rápidos, busca e alternância Agrupado | Grade */}
      <div className="mb-6 flex flex-col items-stretch gap-3 md:flex-row md:items-center md:justify-between">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filtrar categorias"
        >
          {(
            [
              { valor: "ALL", rotulo: "Todas" },
              { valor: "EXPENSE", rotulo: "Despesas" },
              { valor: "INCOME", rotulo: "Receitas" },
              { valor: "SEM_CLASSE", rotulo: "Sem classificação" },
            ] as const
          ).map((opcao) => {
            const ativo = filtroResumo === opcao.valor
            return (
              <Button
                key={opcao.valor}
                type="button"
                variant="outline"
                size="sm"
                aria-pressed={ativo}
                onClick={() => setFiltroResumo(opcao.valor)}
                className={cn("rounded-full", classeDoFiltro(ativo))}
              >
                {ativo && <Check aria-hidden="true" />}
                {opcao.rotulo}
              </Button>
            )
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center md:ml-auto">
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Buscar categoria"
              placeholder="Ex.: Mercado"
              className="pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div
            role="group"
            aria-label="Modo de visualização"
            className="inline-flex self-start rounded-lg border border-border bg-surface p-0.5 sm:self-auto"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={modoVisao === "agrupado"}
              onClick={() => setModoVisao("agrupado")}
              className={cn(
                "h-8 gap-1.5 rounded-md px-2.5 text-xs",
                modoVisao === "agrupado" ? "bg-elevated text-foreground shadow-xs" : "text-fg-secondary"
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Agrupado
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={modoVisao === "grade"}
              onClick={() => setModoVisao("grade")}
              className={cn(
                "h-8 gap-1.5 rounded-md px-2.5 text-xs",
                modoVisao === "grade" ? "bg-elevated text-foreground shadow-xs" : "text-fg-secondary"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              Grade
            </Button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Carregando categorias">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-[360px] w-full rounded-2xl" />
        </div>
      ) : filteredCategories.length === 0 ? (
        <SemCategorias
          buscando={filtroAtivo}
          onLimparFiltros={limparFiltros}
          onCriar={() => setIsCreateOpen(true)}
          criacaoBloqueada={criacaoBloqueada}
        />
      ) : (
        <section aria-labelledby="lista-de-categorias" className="space-y-8 pb-10">
          <h2 id="lista-de-categorias" className="sr-only">
            Suas categorias
          </h2>

          {modoVisao === "agrupado" ? (
            <div className="space-y-8">
              {grupos.map((grupo) => (
                <div key={grupo.id} className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle pb-2">
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="display-s text-foreground">{grupo.titulo}</h3>
                      <span className="text-xs text-muted-foreground">
                        {grupo.itens.length}{" "}
                        {grupo.itens.length === 1 ? "categoria" : "categorias"}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">{grupo.apoio}</span>
                  </div>

                  <CategoryTable data={grupo.itens} mostrarClasse={grupo.mostrarClasse} />
                  <CategoryMobileList data={grupo.itens} mostrarClasse={grupo.mostrarClasse} />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredCategories.map((cat) => (
                <CategoriaCard
                  key={cat.id}
                  categoria={cat}
                  subcategoriasAtivasCount={subcategoriasAtivas(cat)}
                  limiteDeSubcategorias={limiteDeSubcategorias}
                  subcategoriasNoLimite={subcategoriasNoLimite(cat)}
                  onNovaSubcategoria={setCreatingSubcategoryFor}
                  onEditar={setEditingCategory}
                  onExcluir={setDeletingCategory}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Nova subcategoria */}
      <ModalDeFormulario
        aberto={!!creatingSubcategoryFor}
        onFechar={() => setCreatingSubcategoryFor(null)}
        titulo="Nova subcategoria"
        descricao={creatingSubcategoryFor ? `Subcategoria de ${creatingSubcategoryFor.name}.` : undefined}
        icone={Tag}
        tamanho="md"
        acoes={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreatingSubcategoryFor(null)}
              disabled={salvandoModal}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="form-nova-subcategoria"
              loading={salvandoModal}
              disabled={!!creatingSubcategoryFor && subcategoriasNoLimite(creatingSubcategoryFor)}
            >
              Criar categoria
            </Button>
          </>
        }
      >
        {creatingSubcategoryFor && (
          <CategoryForm
            emModal
            formId="form-nova-subcategoria"
            parentCategory={creatingSubcategoryFor}
            classes={classes}
            currentSubcategoryCount={subcategoriasAtivas(creatingSubcategoryFor)}
            onLoadingChange={setSalvandoModal}
            onClassesChanged={() => {
              void refreshCategories()
              void fetchClasses()
            }}
            onSuccess={() => {
              setCreatingSubcategoryFor(null)
              void refreshCategories()
            }}
            onCancel={() => setCreatingSubcategoryFor(null)}
          />
        )}
      </ModalDeFormulario>

      {/* Edição */}
      <ModalDeFormulario
        aberto={!!editingCategory}
        onFechar={() => setEditingCategory(null)}
        titulo="Editar categoria"
        descricao="Altere o nome, a classe ou a identidade visual da categoria."
        icone={Pencil}
        tamanho="md"
        acoes={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditingCategory(null)}
              disabled={salvandoModal}
            >
              Cancelar
            </Button>
            <Button type="submit" form="form-editar-categoria" loading={salvandoModal}>
              Salvar alterações
            </Button>
          </>
        }
      >
        {editingCategory && (
          <CategoryForm
            emModal
            formId="form-editar-categoria"
            category={editingCategory}
            categoriaMae={categories.find((c) => c.id === editingCategory.parent)}
            classes={classes}
            onLoadingChange={setSalvandoModal}
            onClassesChanged={() => {
              void refreshCategories()
              void fetchClasses()
            }}
            onSuccess={() => {
              setEditingCategory(null)
              void refreshCategories()
            }}
            onCancel={() => setEditingCategory(null)}
          />
        )}
      </ModalDeFormulario>

      {/* Exclusão: confirmação padrão (AZ-15) */}
      <ConfirmacaoDestrutiva
        aberta={!!deletingCategory}
        onAbertaChange={(aberta) => !aberta && setDeletingCategory(null)}
        titulo={`Excluir a categoria ${deletingCategory?.name ?? ""}?`}
        descricao={
          <>
            A categoria{" "}
            <strong className="font-semibold text-foreground">{deletingCategory?.name}</strong> e as
            vinculações dela serão excluídas. Isso não pode ser desfeito.
          </>
        }
        rotuloConfirmar="Excluir categoria"
        onConfirmar={handleDelete}
      />
    </div>
  )
}
