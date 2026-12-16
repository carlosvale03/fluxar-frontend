"use client"

import { useId, useState } from "react"
import { ChevronDown, Info } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { EXPLICACOES_DOS_MODELOS, explicacaoDaParte, type FonteDoModelo } from "@/lib/explicacoes-dos-modelos"
import { cn } from "@/lib/utils"

function Fonte({ fonte }: { fonte: FonteDoModelo }) {
  return (
    <p className="text-[13px] text-muted-foreground">
      Fonte: {fonte.autores}, <em>{fonte.obra}</em> ({fonte.ano})
    </p>
  )
}

// SALARIO-57: "Como funciona" na escolha do modelo abre o que o modelo e cada
// parte significam, com a obra de origem
export function ComoFunciona({ codigo, className }: { codigo: string; className?: string }) {
  const [aberto, setAberto] = useState(false)
  const id = useId()
  const explicacao = EXPLICACOES_DOS_MODELOS[codigo]
  if (!explicacao) return null

  return (
    <div className={className}>
      <Button
        type="button"
        variant="ghost"
        className="-ml-3 h-10 rounded-md px-3 text-sm"
        aria-expanded={aberto}
        aria-controls={id}
        onClick={() => setAberto((atual) => !atual)}
      >
        Como funciona
        <ChevronDown aria-hidden className={cn("motion-safe:transition-transform motion-safe:duration-base", aberto && "rotate-180")} />
      </Button>
      <div id={id} hidden={!aberto} className="mt-1 space-y-2 border-l-2 border-border pl-3 text-sm">
        <p>{explicacao.descricao}</p>
        {explicacao.partes.length > 0 && (
          <ul className="space-y-1.5">
            {explicacao.partes.map((parte) => (
              <li key={parte.nome}>
                <span className="font-medium">
                  {parte.nome}
                  {parte.percentual ? ` (${parte.percentual}%)` : ""}:
                </span>{" "}
                <span className="text-muted-foreground">{parte.significado}</span>
              </li>
            ))}
          </ul>
        )}
        {explicacao.fonte && <Fonte fonte={explicacao.fonte} />}
      </div>
    </div>
  )
}

// SALARIO-57: ao lado de uma parte com o nome de uma parte conhecida, o botão
// abre o que ela significa e a obra de origem
export function SobreAParte({
  nome,
  codigoDoModelo,
  className,
}: {
  nome: string
  codigoDoModelo?: string | null
  className?: string
}) {
  const explicacao = explicacaoDaParte(nome, codigoDoModelo)
  if (!explicacao) return null
  const { parte, modelo } = explicacao

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn("h-10 w-10 shrink-0 rounded-md text-muted-foreground hover:text-foreground", className)}
          aria-label={`O que é ${nome.trim()}`}
          title={`O que é ${nome.trim()}`}
        >
          <Info aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={`Sobre ${parte.nome}`} className="w-80 max-w-[calc(100vw-2rem)] space-y-2 rounded-md text-sm">
        <p className="font-medium">{parte.nome}</p>
        <p className="text-muted-foreground">{parte.significado}</p>
        <p className="text-[13px] text-muted-foreground">
          {parte.percentual
            ? `Pote do modelo ${modelo.nome}, com ${parte.percentual}% do salário.`
            : `Pote do modelo ${modelo.nome}.`}
        </p>
        {modelo.fonte && <Fonte fonte={modelo.fonte} />}
      </PopoverContent>
    </Popover>
  )
}

// Acima disto, o texto fica em 3 linhas com "Saber mais"
const LIMITE_DO_TEXTO = 110

// Fluxo da Partilha, etapa 1: a explicação do pote visível no bloco dele, em
// até 3 linhas, com "Saber mais" quando o texto é longo. A mesma do "Como
// funciona" do modelo (SALARIO-57)
export function ExplicacaoDoPote({ nome, codigoDoModelo }: { nome: string; codigoDoModelo?: string | null }) {
  const [inteira, setInteira] = useState(false)
  const id = useId()
  const explicacao = explicacaoDaParte(nome, codigoDoModelo)
  if (!explicacao) {
    return <p className="text-[14px] leading-[21px] text-fg-secondary">Pote criado por você.</p>
  }
  const { parte, modelo } = explicacao
  const longa = parte.significado.length > LIMITE_DO_TEXTO

  return (
    <div className="space-y-1">
      <p id={id} className={cn("text-[14px] leading-[21px] text-fg-secondary", longa && !inteira && "line-clamp-3")}>
        {parte.significado}
      </p>
      {inteira && modelo.fonte && <Fonte fonte={modelo.fonte} />}
      {longa && (
        <button
          type="button"
          aria-expanded={inteira}
          aria-controls={id}
          aria-label={`${inteira ? "Mostrar menos" : "Saber mais"} sobre ${nome.trim()}`}
          onClick={() => setInteira((atual) => !atual)}
          className="-ml-1 inline-flex min-h-10 items-center rounded-md px-1 text-[14px] font-medium text-fg underline underline-offset-4 hover:text-fg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {inteira ? "Mostrar menos" : "Saber mais"}
        </button>
      )}
    </div>
  )
}

// Fluxo da Partilha, etapa 3: a linha curta da explicação, ao lado do botão
// que abre o texto inteiro
export function LinhaDaExplicacao({ nome, codigoDoModelo }: { nome: string; codigoDoModelo?: string | null }) {
  const explicacao = explicacaoDaParte(nome, codigoDoModelo)
  if (!explicacao) return null
  return (
    <div className="flex min-w-0 items-center gap-1">
      <SobreAParte nome={nome} codigoDoModelo={codigoDoModelo} className="-ml-2.5" />
      <p className="min-w-0 truncate text-[14px] text-fg-secondary">{explicacao.parte.significado}</p>
    </div>
  )
}
