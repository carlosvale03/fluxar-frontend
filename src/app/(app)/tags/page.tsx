"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  BarChart3,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  Pencil,
  PlusCircle,
  Search,
  Tag as TagIcon,
  TrendingDown,
  TrendingUp,
} from "lucide-react"
import { toast } from "sonner"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { AvisoDeLimite } from "@/components/planos/aviso-de-limite"
import { RecursoBloqueado } from "@/components/planos/recurso-bloqueado"
import { GraficoAreaEntradasSaidas } from "@/components/reports/graficos-avancados"
import { TagCard } from "@/components/tags/tag-card"
import { TagForm } from "@/components/tags/TagForm"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ConfirmacaoDestrutiva } from "@/components/ui/confirmacao-destrutiva"
import { Input } from "@/components/ui/input"
import { BlocoDeDetalhes, ModalDeDetalhes } from "@/components/ui/modal-de-detalhes"
import { ModalDeFormulario } from "@/components/ui/modal-de-formulario"
import { Skeleton } from "@/components/ui/skeleton"
import { usePlan } from "@/hooks/use-plan"
import { percentualDaMedia, SEM_HISTORICO } from "@/lib/comparacoes"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { deleteTag, getTagInsights, getTags, getTagsPaginado } from "@/services/tags"
import { Tag as TagType } from "@/types/categories"

// Texto expansível dos exemplos de marcadores
function ExpandableText({ text }: { text: string }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const maxLength = 80
  const shouldTruncate = text.length > maxLength

  return (
    <div className="space-y-1">
      <p className="text-sm text-fg-secondary">
        {isExpanded ? text : shouldTruncate ? `${text.slice(0, maxLength)}...` : text}
      </p>
      {shouldTruncate && (
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
          className="cursor-pointer text-xs font-semibold text-gold-line underline-offset-4 hover:underline"
        >
          {isExpanded ? "Mostrar menos" : "Mostrar mais"}
        </button>
      )}
    </div>
  )
}

// Exemplos do guia: as cores são sugestões de cor de marcador, como as pré-definidas do formulário
const EXEMPLOS_DE_TAGS = [
  {
    name: "Renda Extra / Freelance",
    desc: "Identifique ganhos além do salário fixo para medir quanto rendem os projetos paralelos.",
    color: "#10b981",
    tag: "Entrada",
  },
  {
    name: "Reembolsável",
    desc: "Para gastos de trabalho ou compras para terceiros que serão devolvidos à sua conta. Ajuda a cobrar e conferir cada devolução.",
    color: "#3b82f6",
    tag: "Mista",
  },
  {
    name: "Renda Passiva / Dividendos",
    desc: "Marque juros, proventos e aluguéis recebidos para acompanhar quanto eles somam mês a mês.",
    color: "#059669",
    tag: "Entrada",
  },
  {
    name: "Assinaturas / SaaS",
    desc: "Identifique pagamentos recorrentes de serviços e softwares para avaliar quais ainda valem a pena manter nos gastos do mês.",
    color: "#a855f7",
    tag: "Recorrente",
  },
  {
    name: "Viagem / Férias",
    desc: "Agrupe todos os custos de um evento sem misturar com as saídas recorrentes, para ver o total depois da viagem.",
    color: "#f97316",
    tag: "Sazonal",
  },
  {
    name: "Emergência / Saúde",
    desc: "Marque gastos inesperados para ver com que frequência eles acontecem e ajustar a sua reserva.",
    color: "#ef4444",
    tag: "Alerta",
  },
]

// Situação do mês contra a média: cor, ícone e texto andam juntos
const SITUACAO_DO_MONITOR = {
  success: { texto: "text-inflow", barra: "bg-inflow", listra: "border-l-inflow", Icone: TrendingDown },
  warning: { texto: "text-warn", barra: "bg-warn", listra: "border-l-warn", Icone: TrendingUp },
  error: { texto: "text-outflow", barra: "bg-outflow", listra: "border-l-outflow", Icone: TrendingUp },
} as const

// PERM-19: com `tags` fechado, a tela mostra o aviso do plano e /tags/ não é chamado
export default function TagsPage() {
  return (
    <RecursoBloqueado chave="tags" titulo="Marcadores" className="container mx-auto my-10 max-w-3xl">
      <TelaDeTags />
    </RecursoBloqueado>
  )
}

function TelaDeTags() {
  // PERM-19: a análise por tag só aparece com analise_por_tag aberto, e
  // /reports/charts/tag-insights/ não é chamado com a trava fechada
  const { podeUsar, limite, limiteAtingido, atualizarUso } = usePlan()
  const analisePorTag = podeUsar("analise_por_tag") === true
  // PERM-20: no limite de tags do plano, a criação fica desabilitada
  const tagsNoLimite = limiteAtingido("limite_tags")
  const limiteTags = limite("limite_tags")

  const [tags, setTags] = useState<TagType[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingTag, setEditingTag] = useState<TagType | undefined>(undefined)
  const [deletingTag, setDeletingTag] = useState<TagType | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [salvandoMarcador, setSalvandoMarcador] = useState(false)

  // Insights State
  const [selectedInsightsTag, setSelectedInsightsTag] = useState<TagType | null>(null)
  const [isInsightsModalOpen, setIsInsightsModalOpen] = useState(false)
  const [insightsData, setInsightsData] = useState<any>(null)
  const [isLoadingInsights, setIsLoadingInsights] = useState(false)
  const [insightsMonths, setInsightsMonths] = useState(6)

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1)
  const [totalServerItems, setTotalServerItems] = useState<number | null>(null)
  const [totalServerPages, setTotalServerPages] = useState<number | null>(null)
  const ITEMS_PER_PAGE = 12

  const usandoPaginacaoServidor = totalServerItems !== null && totalServerPages !== null

  const filteredTags = useMemo(
    () =>
      usandoPaginacaoServidor
        ? tags
        : tags.filter((tag) => tag.name.toLowerCase().includes(searchTerm.toLowerCase())),
    [tags, searchTerm, usandoPaginacaoServidor]
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm])

  const totalItems = usandoPaginacaoServidor ? totalServerItems : filteredTags.length
  const totalPages = usandoPaginacaoServidor
    ? Math.max(1, totalServerPages)
    : Math.ceil(filteredTags.length / ITEMS_PER_PAGE)
  const paginatedTags = usandoPaginacaoServidor
    ? tags
    : filteredTags.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)
  const hasMultiplePages = totalPages > 1

  const carregarTags = useCallback(async (pagina = currentPage, busca = searchTerm, silencioso = false) => {
    try {
      if (!silencioso) setIsLoading(true)
      const data = await getTagsPaginado({
        page: pagina,
        page_size: ITEMS_PER_PAGE,
        search: busca,
      })
      if (Array.isArray(data)) {
        setTags(data)
        setTotalServerItems(null)
        setTotalServerPages(null)
      } else {
        setTags(data?.results ?? [])
        setTotalServerItems(data?.count ?? 0)
        setTotalServerPages(data?.total_pages ?? 1)
      }
    } catch (error) {
      // CONTRATO-33: a carga que falha pode ser repetida pelo aviso
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar os marcadores.",
        tentarDeNovo: () => carregarTags(pagina, busca, silencioso),
      })
    } finally {
      if (!silencioso) setIsLoading(false)
    }
  }, [currentPage, searchTerm])

  const fetchTags = () => carregarTags(currentPage, searchTerm, false)

  useEffect(() => {
    void carregarTags(currentPage, searchTerm, false)
  }, [carregarTags])

  const refreshTags = () => carregarTags(currentPage, searchTerm, true)

  // A confirmação padrão fica aberta se a exclusão falhar
  const handleDelete = async () => {
    if (!deletingTag) return

    try {
      await deleteTag(deletingTag.id)
      toast.success("Marcador excluído.")
      // PERM-20: o item excluído sai do uso dos limites do /auth/me
      void atualizarUso()
      void refreshTags()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível excluir o marcador. Tente de novo." })
      throw error
    }
  }

  const handleOpenInsights = async (tag: TagType, months: number = 6) => {
    setSelectedInsightsTag(tag)
    setIsInsightsModalOpen(true)
    setIsLoadingInsights(true)
    setInsightsMonths(months)

    try {
      const data = await getTagInsights(tag.id, months)
      setInsightsData(data)
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar a análise do marcador. Tente de novo." })
      if (!insightsData) setIsInsightsModalOpen(false)
    } finally {
      setIsLoadingInsights(false)
    }
  }

  const resumo = useMemo(() => {
    const comContagemDeUso = tags.some((t) => typeof t.usage_count === "number")
    const emUso = comContagemDeUso ? tags.filter((t) => (t.usage_count ?? 0) > 0).length : null
    const maxUso = comContagemDeUso ? Math.max(0, ...tags.map((t) => t.usage_count ?? 0)) : 0
    const coresDistintas = new Set(tags.map((t) => (t.color || "").toUpperCase()).filter(Boolean)).size
    const limiteNumero = limiteTags?.limit ?? null
    const totalGeral = totalItems
    const disponiveis = limiteNumero !== null ? Math.max(0, limiteNumero - totalGeral) : null

    return {
      total: totalGeral,
      exibidos: usandoPaginacaoServidor ? totalGeral : filteredTags.length,
      emUso,
      maxUso,
      coresDistintas,
      limiteNumero,
      disponiveis,
    }
  }, [tags, totalItems, filteredTags.length, limiteTags, usandoPaginacaoServidor])

  const leituraZimi = useMemo((): {
    estado: ZimiEstado
    titulo: string
    fala: string
    acao: "limpar" | "exemplos" | null
  } => {
    if (totalItems === 0 && !searchTerm.trim()) {
      return {
        estado: "boas-vindas",
        titulo: "Organize por contexto",
        fala: "Crie marcadores para cruzar lançamentos de viagens, projetos ou reembolsos entre contas.",
        acao: "exemplos",
      }
    }

    if (totalItems === 0) {
      return {
        estado: "analisando",
        titulo: "Nenhum marcador na busca",
        fala: "Nenhum marcador corresponde ao termo digitado. Limpe a busca para ver todos.",
        acao: "limpar",
      }
    }

    if (tagsNoLimite) {
      return {
        estado: "desvio",
        titulo: "Limite do plano atingido",
        fala: `Você usa ${totalItems} marcadores neste plano. Veja exemplos ou revise os existentes.`,
        acao: "exemplos",
      }
    }

    return {
      estado: "no-rumo",
      titulo: "Marcadores organizados",
      fala:
        totalItems === 1
          ? "1 marcador pronto para agrupar lançamentos de diferentes categorias e contas."
          : `${totalItems} marcadores prontos para agrupar lançamentos de diferentes categorias e contas.`,
      acao: "exemplos",
    }
  }, [totalItems, searchTerm, tagsNoLimite])

  const situacao = insightsData
    ? SITUACAO_DO_MONITOR[insightsData.focus_monitor.status as keyof typeof SITUACAO_DO_MONITOR] ?? null
    : null
  // REL-23: média zero não vira porcentagem
  const percentualDoMes = insightsData
    ? percentualDaMedia(insightsData.focus_monitor.current_month, insightsData.focus_monitor.average_month)
    : null

  return (
    <div className="container mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-6">
      <CabecalhoDePagina
        titulo="Marcadores"
        apoio="Tags"
        className="pb-0"
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setIsHelpOpen(true)}>
              <BookOpen aria-hidden="true" />
              Exemplos de uso
            </Button>
            <Button disabled={tagsNoLimite} onClick={() => setIsCreateOpen(true)}>
              <PlusCircle aria-hidden="true" />
              Criar marcador
            </Button>
          </div>
        }
      />

      {/* PERM-20: uso e limite de marcadores do plano */}
      <AvisoDeLimite chave="limite_tags" rotulo="marcadores" />

      {/* Card de resumo consolidado + Zimi contextual */}
      {!isLoading && (
        <section aria-label="Posição dos marcadores" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
            <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="label text-muted-foreground">Total de marcadores</p>
                  <p className="value-l mt-1 text-2xl sm:text-3xl">{resumo.total}</p>
                </div>

                <div className="relative w-full sm:max-w-xs">
                  <Search
                    className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    aria-label="Filtrar por nome do marcador"
                    placeholder="Ex.: Viagem"
                    className="pl-9"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-border-subtle bg-surface p-3">
                  <p className="label text-muted-foreground">
                    {resumo.emUso !== null ? "Em uso" : "Na busca"}
                  </p>
                  <p className="value-m mt-1 text-base font-semibold">
                    {resumo.emUso !== null ? resumo.emUso : resumo.exibidos}
                  </p>
                </div>

                <div className="rounded-xl border border-border-subtle bg-surface p-3">
                  <p className="label text-muted-foreground">Disponíveis</p>
                  <p className="value-m mt-1 text-base font-semibold">
                    {resumo.disponiveis !== null ? `${resumo.disponiveis} de ${resumo.limiteNumero}` : "Ilimitado"}
                  </p>
                </div>

                <div className="rounded-xl border border-border-subtle bg-surface p-3">
                  <p className="label text-muted-foreground">Cores distintas</p>
                  <p className="value-m mt-1 text-base font-semibold">{resumo.coresDistintas}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-4">
            <CardContent className="flex h-full items-center gap-3.5 p-5">
              <div className="shrink-0">
                <Zimi estado={leituraZimi.estado} tamanho={60} interativo ignorarPreferencia />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-semibold text-foreground">{leituraZimi.titulo}</p>
                <p className="text-xs leading-relaxed text-fg-secondary">{leituraZimi.fala}</p>
                {leituraZimi.acao === "limpar" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSearchTerm("")}
                    className="mt-1 h-7 px-2.5 text-xs"
                  >
                    Limpar busca
                  </Button>
                )}
                {leituraZimi.acao === "exemplos" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsHelpOpen(true)}
                    className="mt-1 h-7 px-2.5 text-xs"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Ver exemplos
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Explicação permanente do que é um marcador */}
      <div className="flex items-start gap-3 rounded-r-xl border border-border border-l-[3px] border-l-info bg-card/80 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden="true" />
        <p className="text-sm text-fg-secondary">
          Marcadores identificam lançamentos de qualquer categoria ou conta, como uma viagem, um projeto ou um gasto que
          você quer acompanhar de perto. Um lançamento pode ter vários marcadores.
        </p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Carregando marcadores">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
      ) : filteredTags.length === 0 ? (
        tags.length > 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong bg-card px-4 py-14 text-center">
            <Search className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <h2 className="display-s text-foreground">Nenhum marcador com este nome</h2>
            <p className="max-w-xs text-sm text-muted-foreground">
              Confira a grafia ou limpe a busca para ver todos os marcadores.
            </p>
            <Button variant="outline" onClick={() => setSearchTerm("")}>
              Limpar busca
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong bg-card px-4 py-14 text-center">
            <div className="mb-1">
              <Zimi estado="boas-vindas" tamanho={68} interativo ignorarPreferencia />
            </div>
            <h2 className="display-s text-foreground">Nenhum marcador criado</h2>
            <p className="max-w-xs text-sm text-muted-foreground">
              Crie marcadores para ver juntos os lançamentos de uma viagem, um projeto ou um hábito.
            </p>
            <Button variant="outline" disabled={tagsNoLimite} onClick={() => setIsCreateOpen(true)}>
              Criar primeiro marcador
            </Button>
          </div>
        )
      ) : (
        <section aria-label="Lista de marcadores" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {paginatedTags.map((tag) => {
            const proporcao =
              typeof tag.usage_count === "number" && resumo.maxUso > 0
                ? (tag.usage_count / resumo.maxUso) * 100
                : undefined
            return (
              <TagCard
                key={tag.id}
                tag={tag}
                analisePorTag={analisePorTag}
                proporcaoUso={proporcao}
                onAnalisar={(item) => void handleOpenInsights(item)}
                onEditar={setEditingTag}
                onExcluir={setDeletingTag}
              />
            )
          })}
        </section>
      )}

      {/* Paginação */}
      {hasMultiplePages && (
        <nav
          aria-label="Páginas de marcadores"
          className="flex flex-col items-center justify-between gap-4 border-t border-border pt-6 sm:flex-row"
        >
          <p className="text-xs text-muted-foreground">
            Mostrando{" "}
            <span className="font-mono tabular-nums text-foreground">
              {Math.min(totalItems, (currentPage - 1) * ITEMS_PER_PAGE + 1)}
            </span>{" "}
            a{" "}
            <span className="font-mono tabular-nums text-foreground">
              {Math.min(totalItems, currentPage * ITEMS_PER_PAGE)}
            </span>{" "}
            de <span className="font-mono tabular-nums text-foreground">{totalItems}</span> marcadores
          </p>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Página anterior"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
              const isActive = currentPage === page
              return (
                <button
                  key={page}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setCurrentPage(page)}
                  className={cn(
                    "h-9 min-w-9 cursor-pointer rounded-md px-2 font-mono text-xs tabular-nums transition-colors duration-fast ease-az-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "border border-border-strong bg-elevated text-foreground"
                      : "text-muted-foreground hover:bg-elevated hover:text-foreground"
                  )}
                >
                  {page.toString().padStart(2, "0")}
                </button>
              )
            })}

            <Button
              variant="ghost"
              size="icon"
              aria-label="Próxima página"
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </nav>
      )}

      {/* Novo marcador */}
      <ModalDeFormulario
        aberto={isCreateOpen}
        onFechar={() => setIsCreateOpen(false)}
        titulo="Novo marcador"
        descricao="Crie um marcador para identificar lançamentos de qualquer categoria ou conta."
        icone={TagIcon}
        tamanho="md"
        acoes={
          <>
            <Button type="button" variant="ghost" onClick={() => setIsCreateOpen(false)} disabled={salvandoMarcador}>
              Cancelar
            </Button>
            <Button type="submit" form="form-novo-marcador" loading={salvandoMarcador}>
              Criar marcador
            </Button>
          </>
        }
      >
        <TagForm
          emModal
          formId="form-novo-marcador"
          onLoadingChange={setSalvandoMarcador}
          onSuccess={() => {
            setIsCreateOpen(false)
            void refreshTags()
          }}
          onCancel={() => setIsCreateOpen(false)}
        />
      </ModalDeFormulario>

      {/* Edição */}
      <ModalDeFormulario
        aberto={!!editingTag}
        onFechar={() => setEditingTag(undefined)}
        titulo="Editar marcador"
        descricao="Altere o nome ou a cor do marcador. Os lançamentos marcados com ele mudam junto."
        icone={Pencil}
        tamanho="md"
        acoes={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditingTag(undefined)}
              disabled={salvandoMarcador}
            >
              Cancelar
            </Button>
            <Button type="submit" form="form-editar-marcador" loading={salvandoMarcador}>
              Salvar alterações
            </Button>
          </>
        }
      >
        {editingTag && (
          <TagForm
            emModal
            formId="form-editar-marcador"
            tag={editingTag}
            onLoadingChange={setSalvandoMarcador}
            onSuccess={() => {
              setEditingTag(undefined)
              void refreshTags()
            }}
            onCancel={() => setEditingTag(undefined)}
          />
        )}
      </ModalDeFormulario>

      {/* Exclusão: confirmação padrão (AZ-15) */}
      <ConfirmacaoDestrutiva
        aberta={!!deletingTag}
        onAbertaChange={(aberta) => !aberta && setDeletingTag(null)}
        titulo={`Excluir o marcador ${deletingTag?.name ?? ""}?`}
        descricao={
          <>
            O marcador <strong className="font-semibold text-foreground">{deletingTag?.name}</strong> sai de todos os
            lançamentos marcados com ele; os lançamentos continuam. Isso não pode ser desfeito.
          </>
        }
        rotuloConfirmar="Excluir marcador"
        onConfirmar={handleDelete}
      />

      {/* Guia com exemplos de uso */}
      <ModalDeDetalhes
        aberto={isHelpOpen}
        onFechar={() => setIsHelpOpen(false)}
        titulo="Exemplos de marcadores"
        descricao="Sugestões de marcadores para identificar lançamentos e ver esses gastos juntos."
        icone={BookOpen}
        tamanho="lg"
        acoes={
          <Button variant="outline" onClick={() => setIsHelpOpen(false)}>
            Fechar
          </Button>
        }
      >
        <BlocoDeDetalhes titulo="Sugestões de uso">
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {EXEMPLOS_DE_TAGS.map((example) => (
              <li key={example.name} className="space-y-2 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: example.color }}
                  />
                  <span className="truncate text-sm font-semibold">{example.name}</span>
                  <Badge variant="secondary" className="ml-auto">
                    {example.tag}
                  </Badge>
                </div>
                <ExpandableText text={example.desc} />
              </li>
            ))}
          </ul>
        </BlocoDeDetalhes>

        <p className="flex items-center gap-2 text-sm text-fg-secondary">
          <Info className="h-4 w-4 shrink-0 text-info" aria-hidden="true" />
          Um lançamento pode ter vários marcadores ao mesmo tempo.
        </p>
      </ModalDeDetalhes>

      {/* Análise do marcador */}
      <ModalDeDetalhes
        aberto={isInsightsModalOpen}
        onFechar={() => setIsInsightsModalOpen(false)}
        titulo={isLoadingInsights ? "Carregando..." : insightsData?.tag_name || "Análise do marcador"}
        descricao={
          isLoadingInsights
            ? "Analisando os lançamentos do marcador."
            : `Entradas e saídas dos últimos ${insightsMonths} meses.`
        }
        icone={BarChart3}
        tamanho="lg"
        selo={
          insightsData && !isLoadingInsights ? (
            <Badge variant="secondary" className="gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: insightsData.color }}
              />
              {insightsMonths} meses
            </Badge>
          ) : undefined
        }
        acoes={
          <Button variant="outline" onClick={() => setIsInsightsModalOpen(false)}>
            Fechar análise
          </Button>
        }
      >
        {isLoadingInsights ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">Analisando os dados do marcador.</p>
          </div>
        ) : (
          insightsData && (
            <div className="space-y-6">
              {/* Monitor de foco: o mês contra a média */}
              <BlocoDeDetalhes titulo="Monitor de foco do marcador">
                <div
                  className={cn(
                    "space-y-4 rounded-r-xl border border-border border-l-[3px] bg-card p-4",
                    situacao?.listra ?? "border-l-border-strong"
                  )}
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div className="space-y-1">
                      <p className="label text-muted-foreground">Gasto líquido do mês</p>
                      <p className="value-l text-foreground">
                        {formatarMoeda(insightsData.focus_monitor.current_month)}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="label text-muted-foreground">Média ({insightsMonths} meses)</p>
                        <p className="value-m text-fg-secondary">
                          {formatarMoeda(insightsData.focus_monitor.average_month)}
                        </p>
                      </div>
                      {situacao && <situacao.Icone className={cn("h-5 w-5", situacao.texto)} aria-hidden="true" />}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-elevated">
                      <div
                        className={cn(
                          "h-full w-full origin-left rounded-full transition-transform duration-base ease-az-out",
                          situacao?.barra ?? "bg-fg-secondary"
                        )}
                        style={{ transform: `scaleX(${Math.min(100, percentualDoMes ?? 0) / 100})` }}
                      />
                    </div>
                    <span
                      className={cn(
                        "font-mono text-xs tabular-nums",
                        situacao?.texto ?? "text-muted-foreground"
                      )}
                    >
                      {percentualDoMes === null ? SEM_HISTORICO : `${Math.round(percentualDoMes)}%`}
                    </span>
                  </div>
                </div>
              </BlocoDeDetalhes>

              {/* Histórico */}
              <BlocoDeDetalhes titulo="Histórico de movimentação · por mês">
                <div className="space-y-4 rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      Últimos {insightsMonths} meses
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      <div
                        className="inline-flex items-center rounded-lg bg-muted p-1"
                        role="group"
                        aria-label="Período da análise"
                      >
                        {[3, 6, 12].map((m) => (
                          <button
                            key={m}
                            type="button"
                            aria-pressed={insightsMonths === m}
                            aria-label={`${m} meses`}
                            onClick={() => selectedInsightsTag && void handleOpenInsights(selectedInsightsTag, m)}
                            disabled={isLoadingInsights}
                            className={cn(
                              "cursor-pointer rounded-sm border border-transparent px-3 py-1 font-mono text-xs transition-colors duration-fast ease-az-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45",
                              insightsMonths === m
                                ? "border-border/60 bg-card text-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {m}m
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1.5">
                          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-inflow" />
                          <span className="label text-muted-foreground">Entradas</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-outflow" />
                          <span className="label text-muted-foreground">Saídas</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="h-[240px] w-full">
                    {isInsightsModalOpen && insightsData && (
                      <GraficoAreaEntradasSaidas
                        dados={insightsData.history_chart}
                        height={240}
                        ariaLabel={`Entradas e saídas do marcador ${insightsData.tag_name ?? ""} por mês, nos últimos ${insightsMonths} meses`}
                      />
                    )}
                  </div>
                </div>
              </BlocoDeDetalhes>
            </div>
          )
        )}
      </ModalDeDetalhes>
    </div>
  )
}
