"use client"

import { useState, useEffect, useRef, type ReactNode } from "react"
import { useSearchParams } from "next/navigation"
import {
  Download,
  Upload,
  FileText,
  Table as TableIcon,
  HelpCircle,
  Info,
  ClipboardPaste,
  FileUp,
  History,
  Landmark,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { usePlan } from "@/hooks/use-plan"
import { AvisoDeLimite } from "@/components/planos/aviso-de-limite"
import { RecursoBloqueado } from "@/components/planos/recurso-bloqueado"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { Zimi } from "@/components/brand/zimi"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

import { AssistenteDePlanilha } from "@/components/importacao/AssistenteDePlanilha"
import { ColarExtratoDialog } from "@/components/importacao/ColarExtratoDialog"
import { HistoricoDeImportacoes } from "@/components/importacao/HistoricoDeImportacoes"
import { ImportDialog } from "@/components/transactions/import-dialog"
import { TransactionFilters, FilterState } from "@/components/transactions/transaction-filters"
import { startOfMonth, endOfMonth } from "date-fns"
import { importExportService } from "@/services/import-export"
import { toast } from "sonner"
import { ModalDeDetalhes } from "@/components/ui/modal-de-detalhes"

type Formato = "PDF" | "XLS"

const LIMITE_BYTES_ARQUIVO = 5 * 1024 * 1024

interface GuiaBanco {
  nome: string
  formatos: string
  passos: [string, string, string]
}

const GUIAS_POR_BANCO: GuiaBanco[] = [
  {
    nome: "Nubank",
    formatos: "OFX e CSV",
    passos: [
      "Abra a Conta ou Cartão no app do Nubank.",
      "Toque em Pedir extrato (ou no ícone de exportar na fatura).",
      "Escolha o mês e selecione OFX ou CSV para receber no e-mail.",
    ],
  },
  {
    nome: "Itaú",
    formatos: "OFX",
    passos: [
      "Acesse o Itaú no navegador (Internet Banking).",
      "Entre em Conta Corrente > Extrato e defina o período.",
      "Clique em Salvar em outros formatos e escolha OFX.",
    ],
  },
  {
    nome: "Inter",
    formatos: "OFX e CSV",
    passos: [
      "Entre no Internet Banking ou app do Banco Inter.",
      "Acesse Conta Digital > Extrato por período.",
      "Clique em Exportar e selecione OFX ou CSV.",
    ],
  },
  {
    nome: "Bradesco",
    formatos: "OFX e XLS",
    passos: [
      "Acesse o Bradesco Internet Banking no computador.",
      "Vá em Saldos e Extratos > Extrato (Últimos Lançamentos ou Por Período).",
      "No rodapé do extrato, clique em Exportar para Money (OFX) ou Excel.",
    ],
  },
  {
    nome: "Santander",
    formatos: "OFX e XLS",
    passos: [
      "Entre no Internet Banking do Santander.",
      "Abra Conta Corrente > Extrato e selecione as datas.",
      "Use a opção Exportar e escolha OFX ou Excel.",
    ],
  },
  {
    nome: "C6 Bank",
    formatos: "CSV",
    passos: [
      "No app do C6 Bank, abra Ver extrato na tela inicial.",
      "Toque em Exportar extrato no canto superior.",
      "Escolha o período e baixe o arquivo CSV (ou copie as linhas para colar aqui).",
    ],
  },
  {
    nome: "Mercado Pago",
    formatos: "CSV e XLSX",
    passos: [
      "Acesse Mercado Pago no navegador > Atividade.",
      "Clique em Relatórios / Baixar extrato de conta.",
      "Gere o relatório do período em CSV ou Excel (XLSX).",
    ],
  },
]

// Ícone de um card: contorno neutro, sem cor de destaque (o ouro fica no botão)
function IconeDoCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border-strong text-fg-secondary [&_svg]:h-5 [&_svg]:w-5">
      {children}
    </div>
  )
}

export default function ImportExportPage() {
  const searchParams = useSearchParams()
  const [activeTab, setActiveTab] = useState("import")

  useEffect(() => {
    const tab = searchParams.get("tab")
    if (tab === "export" || tab === "import" || tab === "history") {
      setActiveTab(tab)
    }
  }, [searchParams])

  // Import state: o OFX segue no diálogo antigo; a planilha abre o
  // assistente da importação completa (IMPCOMP-43)
  const { podeUsar, limiteAtingido } = usePlan()
  const limiteImportacoesAtingido = limiteAtingido("limite_importacoes_mes")
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isAssistenteOpen, setIsAssistenteOpen] = useState(false)
  const [isColarOpen, setIsColarOpen] = useState(false)
  const [arquivoInicialOfx, setArquivoInicialOfx] = useState<File | null>(null)
  const [arquivoInicialPlanilha, setArquivoInicialPlanilha] = useState<File | null>(null)
  const [arrastandoArquivo, setArrastandoArquivo] = useState(false)
  const inputUnificadoRef = useRef<HTMLInputElement>(null)

  const processarArquivoUnificado = (arquivo: File | null | undefined) => {
    if (!arquivo) return
    const extensao = arquivo.name.split(".").pop()?.toLowerCase() ?? ""

    if (!["ofx", "csv", "xlsx"].includes(extensao)) {
      toast.error("Formato não suportado. Envie um arquivo .ofx, .csv ou .xlsx.")
      return
    }

    if (arquivo.size > LIMITE_BYTES_ARQUIVO) {
      toast.error("O arquivo passa do limite de 5 MB.")
      return
    }

    if (extensao === "ofx") {
      if (podeUsar("importacao_ofx") === false) {
        toast.error("A importação de extrato OFX faz parte de um plano superior.")
        return
      }
      setArquivoInicialOfx(arquivo)
      setIsImportDialogOpen(true)
      return
    }

    if (podeUsar("importacao_planilha") === false) {
      toast.error("A importação de planilhas faz parte de um plano superior.")
      return
    }
    if (limiteImportacoesAtingido) {
      toast.error("Você atingiu o limite mensal de importações de arquivo do seu plano.")
      return
    }
    setArquivoInicialPlanilha(arquivo)
    setIsAssistenteOpen(true)
  }

  // Additional Actions state
  const [isGuideOpen, setIsGuideOpen] = useState(false)
  const [guideActiveTab, setGuideActiveTab] = useState("ofx")

  // Export state: o formato em andamento mostra o carregamento no próprio botão
  const [exportando, setExportando] = useState<Formato | null>(null)
  const [filters, setFilters] = useState<FilterState>({
    startDate: startOfMonth(new Date()),
    endDate: endOfMonth(new Date()),
    type: "ALL",
    categoryIds: [],
    accountId: "ALL",
    tagIds: [],
    classIds: []
  })

  // PERM-19 e PERM-26: cada importação e exportação segue a trava dela no
  // acesso do /auth/me; com a trava fechada, o botão dá lugar ao aviso

  const handleExport = async (format: Formato) => {
    try {
      setExportando(format)
      const blob = format === 'PDF'
        ? await importExportService.exportTransactionsPDF(filters)
        : await importExportService.exportTransactionsXLS(filters)

      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `lancamentos_${new Date().getTime()}.${format.toLowerCase() === 'xls' ? 'xlsx' : 'pdf'}`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)

      toast.success(`Exportação ${format} iniciada.`)
    } catch {
      toast.error("Não foi possível exportar. Confira se há lançamentos no período escolhido e tente de novo.")
    } finally {
      setExportando(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-8 md:px-6">

      <ImportDialog
        open={isImportDialogOpen}
        onOpenChange={(aberto) => {
          setIsImportDialogOpen(aberto)
          if (!aberto) setArquivoInicialOfx(null)
        }}
        type="OFX"
        arquivoInicial={arquivoInicialOfx}
      />

      <AssistenteDePlanilha
        open={isAssistenteOpen}
        onOpenChange={(aberto) => {
          setIsAssistenteOpen(aberto)
          if (!aberto) setArquivoInicialPlanilha(null)
        }}
        arquivoInicial={arquivoInicialPlanilha}
      />

      <ColarExtratoDialog open={isColarOpen} onOpenChange={setIsColarOpen} />

      {/* Modal para Guia de Formatos */}
      <ModalDeDetalhes
        aberto={isGuideOpen}
        onFechar={() => setIsGuideOpen(false)}
        titulo="Guia de formatos suportados"
        icone={HelpCircle}
        tamanho="md"
        acoes={
          <Button type="button" variant="outline" onClick={() => setIsGuideOpen(false)}>
            Fechar
          </Button>
        }
      >
          <Tabs value={guideActiveTab} onValueChange={setGuideActiveTab}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="ofx">Padrão OFX</TabsTrigger>
              <TabsTrigger value="spreadsheet">Planilhas (CSV/XLSX)</TabsTrigger>
              <TabsTrigger value="banks">Como baixar no seu banco</TabsTrigger>
            </TabsList>

            <TabsContent value="ofx" className="space-y-4 pt-4">
              <h3 className="display-s">O que é OFX?</h3>
              <p className="text-sm leading-relaxed text-fg-secondary">
                O formato <strong>Open Financial Exchange (.ofx)</strong> é o padrão universal para extratos bancários.
                Ao exportar o extrato do seu banco tradicional ou digital, procure pela opção &ldquo;Exportar para OFX&rdquo; ou &ldquo;Money&rdquo;.
              </p>
              <div className="space-y-2 rounded-md border border-border p-3">
                <p className="label text-muted-foreground">Vantagens</p>
                <ul className="list-inside list-disc space-y-1 text-sm text-fg-secondary">
                  <li>Importação automática sem mapeamento manual</li>
                  <li>Inclusão de IDs únicos (evita lançamentos duplicados)</li>
                  <li>Compatível com 99% dos bancos brasileiros</li>
                </ul>
              </div>
            </TabsContent>

            <TabsContent value="spreadsheet" className="space-y-4 pt-4">
              <h3 className="display-s">Planilhas personalizadas</h3>
              <p className="text-sm leading-relaxed text-fg-secondary">
                Se você usa controle manual em Excel ou Google Sheets, pode importar seus dados via <strong>CSV ou XLSX</strong>.
              </p>
              <div className="space-y-2 rounded-md border border-border p-3">
                <p className="label text-muted-foreground">Estrutura mínima sugerida</p>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left">
                      <th className="label py-1 font-normal text-muted-foreground">Data</th>
                      <th className="label py-1 font-normal text-muted-foreground">Descrição</th>
                      <th className="label py-1 text-right font-normal text-muted-foreground">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="text-fg-secondary">
                    <tr>
                      <td className="py-2 font-mono">01/02/2026</td>
                      <td className="py-2">Mercado Central</td>
                      <td className="py-2 text-right font-mono tabular-nums">150.50</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                As abas, as colunas e as contas são reconhecidas automaticamente, inclusive na exportação do Mobills. Antes de gravar, você revisa tudo: ajusta as colunas, vincula ou cria as contas com o saldo atual e corrige ou exclui linhas.
              </p>
            </TabsContent>

            <TabsContent value="banks" className="space-y-3 pt-4">
              <div className="flex items-center gap-2 text-sm text-fg-secondary">
                <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />
                <p>Passo a passo para exportar seu extrato nos principais bancos:</p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {GUIAS_POR_BANCO.map((banco) => (
                  <div key={banco.nome} className="space-y-2 rounded-md border border-border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-fg">{banco.nome}</span>
                      <Badge variant="outline" className="text-[11px] font-normal">
                        {banco.formatos}
                      </Badge>
                    </div>
                    <ol className="list-inside list-decimal space-y-1 text-xs leading-relaxed text-fg-secondary">
                      {banco.passos.map((passo) => (
                        <li key={passo}>{passo}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            </TabsContent>
          </Tabs>
      </ModalDeDetalhes>

      <CabecalhoDePagina
        titulo="Central de dados"
        apoio="Importe extratos, exporte relatórios e gerencie lotes importados"
        acoes={
          <Button variant="ghost" onClick={() => setIsGuideOpen(true)}>
            <HelpCircle aria-hidden="true" />
            Ver guia de formatos
          </Button>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="import" className="gap-2 px-4">
            <Upload className="h-4 w-4" aria-hidden="true" /> Importar
          </TabsTrigger>
          <TabsTrigger value="export" className="gap-2 px-4">
            <Download className="h-4 w-4" aria-hidden="true" /> Exportar
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-2 px-4">
            <History className="h-4 w-4" aria-hidden="true" /> Histórico
          </TabsTrigger>
        </TabsList>

        <TabsContent value="import" className="space-y-6">
          <div className="flex items-center gap-3.5 rounded-lg border border-border-subtle bg-surface px-4 py-3">
            <Zimi estado="analisando" tamanho={44} interativo />
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-fg">Importe em menos de 1 minuto</p>
              <p className="text-xs text-fg-secondary">
                Arraste seu arquivo OFX, CSV ou XLSX, ou cole as linhas direto do extrato do seu banco.
              </p>
            </div>
          </div>

          {/* Zona unificada de upload (detecta OFX vs planilha automaticamente) */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Soltar arquivo OFX, CSV ou XLSX para importar"
            onClick={() => inputUnificadoRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault()
                inputUnificadoRef.current?.click()
              }
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setArrastandoArquivo(true)
            }}
            onDragLeave={() => setArrastandoArquivo(false)}
            onDrop={(e) => {
              e.preventDefault()
              setArrastandoArquivo(false)
              processarArquivoUnificado(e.dataTransfer.files?.[0])
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-8 text-center transition-colors",
              arrastandoArquivo
                ? "border-primary bg-primary/5"
                : "border-border-strong bg-surface hover:border-primary/60 hover:bg-muted/30"
            )}
          >
            <input
              ref={inputUnificadoRef}
              type="file"
              accept=".ofx,.csv,.xlsx"
              className="hidden"
              onChange={(e) => {
                processarArquivoUnificado(e.target.files?.[0])
                e.target.value = ""
              }}
            />
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border-strong bg-background text-fg-secondary">
              <FileUp className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-fg">
                Arraste seu extrato (.ofx, .csv ou .xlsx) ou clique para escolher
              </p>
              <p className="text-xs text-muted-foreground">
                Identificamos o formato automaticamente e abrimos a revisão antes de salvar (até 5 MB).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="p-5">
                <div className="flex items-center justify-between">
                  <IconeDoCard>
                    <FileText aria-hidden="true" />
                  </IconeDoCard>
                  <Badge variant="destino">Recomendado</Badge>
                </div>
                <CardTitle role="heading" aria-level={2} className="pt-3">Arquivos OFX</CardTitle>
                <CardDescription>
                  Ideal para extratos bancários padronizados.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-0">
                <RecursoBloqueado chave="importacao_ofx" compacto>
                  <Button className="w-full" onClick={() => setIsImportDialogOpen(true)}>
                    Importar extrato OFX
                  </Button>
                </RecursoBloqueado>
              </CardContent>
            </Card>

            {/* Card de planilhas: só CSV e XLSX (IMPORT-03) */}
            <Card>
              <CardHeader className="p-5">
                <IconeDoCard>
                  <TableIcon aria-hidden="true" />
                </IconeDoCard>
                <CardTitle role="heading" aria-level={2} className="pt-3">Planilhas (CSV/XLSX)</CardTitle>
                <CardDescription>
                  Abas, colunas e contas reconhecidas automaticamente.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 p-5 pt-0">
                <AvisoDeLimite chave="limite_importacoes_mes" rotulo="importações de arquivo neste mês" />
                <RecursoBloqueado chave="importacao_planilha" compacto>
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={limiteImportacoesAtingido}
                    onClick={() => setIsAssistenteOpen(true)}
                  >
                    Importar planilha
                  </Button>
                </RecursoBloqueado>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="p-5">
                <IconeDoCard>
                  <ClipboardPaste aria-hidden="true" />
                </IconeDoCard>
                <CardTitle role="heading" aria-level={2} className="pt-3">Colar extrato ou fatura</CardTitle>
                <CardDescription>
                  Copie as linhas do app ou PDF do banco e cole sem baixar arquivos.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-0">
                <RecursoBloqueado chave="importacao_planilha" compacto>
                  <Button variant="outline" className="w-full" onClick={() => setIsColarOpen(true)}>
                    Colar linhas
                  </Button>
                </RecursoBloqueado>
              </CardContent>
            </Card>
          </div>

          <Alert variant="info">
            <Info className="h-4 w-4" aria-hidden="true" />
            <div>
              <AlertTitle>Dica de importação</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  Arquivos OFX são processados automaticamente sem necessidade de mapeamento manual. Se não souber onde baixar o arquivo, veja o passo a passo por banco.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setGuideActiveTab("banks")
                    setIsGuideOpen(true)
                  }}
                  className="font-medium underline underline-offset-4 hover:text-fg"
                >
                  Como baixar no seu banco
                </button>
              </AlertDescription>
            </div>
          </Alert>
        </TabsContent>

        <TabsContent value="export">
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <CardTitle role="heading" aria-level={2}>Exportar dados</CardTitle>
                  <CardDescription>Filtre os lançamentos que vão para o arquivo.</CardDescription>
                </div>
                <TransactionFilters
                  currentFilters={filters}
                  onApplyFilters={setFilters}
                />
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 p-5 pt-0 md:grid-cols-2">
                <div className="space-y-4 rounded-md border border-border p-5">
                  <div className="flex items-center justify-between">
                    <IconeDoCard>
                      <FileText aria-hidden="true" />
                    </IconeDoCard>
                    <span className="label text-muted-foreground">Documento</span>
                  </div>
                  <div>
                    <h3 className="display-s">Relatório em PDF</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Ideal para impressão e conferência visual.</p>
                  </div>
                  <RecursoBloqueado chave="exportacao_pdf" compacto>
                    <Button
                      className="w-full"
                      onClick={() => handleExport('PDF')}
                      disabled={exportando !== null}
                      loading={exportando === 'PDF'}
                    >
                      Gerar PDF
                    </Button>
                  </RecursoBloqueado>
                </div>

                <div className="space-y-4 rounded-md border border-border p-5">
                  <div className="flex items-center justify-between">
                    <IconeDoCard>
                      <TableIcon aria-hidden="true" />
                    </IconeDoCard>
                    <span className="label text-muted-foreground">Planilha</span>
                  </div>
                  <div>
                    <h3 className="display-s">Dados em Excel (XLS)</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Ideal para análise profunda e manipulação.</p>
                  </div>
                  <RecursoBloqueado chave="exportacao_xlsx" compacto>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => handleExport('XLS')}
                      disabled={exportando !== null}
                      loading={exportando === 'XLS'}
                    >
                      Gerar XLS
                    </Button>
                  </RecursoBloqueado>
                </div>
              </CardContent>
            </Card>

            <Alert variant="info">
              <Info className="h-4 w-4" aria-hidden="true" />
              <div>
                <AlertTitle>Dica de filtros</AlertTitle>
                <AlertDescription>
                  A exportação respeita exatamente os filtros aplicados. Você pode exportar só as entradas de uma categoria ou só os gastos de um cartão, por exemplo.
                </AlertDescription>
              </div>
            </Alert>
          </div>
        </TabsContent>

        <TabsContent value="history">
          {activeTab === "history" && <HistoricoDeImportacoes />}
        </TabsContent>
      </Tabs>
    </div>
  )
}
