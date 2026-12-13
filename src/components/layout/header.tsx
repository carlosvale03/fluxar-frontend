"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  CaretDown,
  CircleNotch,
  CrownSimple,
  GearSix,
  Layout,
  ListPlus,
  MagnifyingGlass,
  Plus,
  SignOut,
  SquaresFour,
  UserCircle,
} from "@phosphor-icons/react"

import { ThemeToggle } from "@/components/theme-toggle"
import { CentralPendencias } from "@/components/layout/central-pendencias"
import { Logo } from "@/components/layout/logo"
import { Zimi } from "@/components/brand/zimi"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  NAVEGACAO_ADMIN,
  NAVEGACAO_MAIS,
  NAVEGACAO_PRINCIPAL,
  itemAtivo,
  semCasca,
  type ItemDeNavegacao,
} from "@/components/layout/navegacao"
import { useAuth } from "@/hooks/use-auth"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { getAbsoluteUrl, cn } from "@/lib/utils"

type Usuario = NonNullable<ReturnType<typeof useAuth>["user"]>

function AvatarDoUsuario({ user, tamanho = "h-8 w-8" }: { user: Usuario; tamanho?: string }) {
  return (
    <Avatar className={cn(tamanho, "border border-gold/60")}>
      <AvatarImage src={getAbsoluteUrl(user.avatar_url) || ""} alt="" />
      <AvatarFallback className="bg-elevated font-mono text-xs font-semibold text-foreground">
        {user.name.charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  )
}

interface ItemDoMegaMenuProps extends Omit<React.ComponentPropsWithoutRef<typeof Link>, "href"> {
  item: ItemDeNavegacao
  ativo: boolean
}

const ItemDoMegaMenu = React.forwardRef<HTMLAnchorElement, ItemDoMegaMenuProps>(
  ({ item, ativo, className, ...props }, ref) => {
    const Icone = item.icone
    return (
      <Link
        ref={ref}
        href={item.href}
        aria-current={ativo ? "page" : undefined}
        className={cn(
          "group flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors duration-fast",
          ativo
            ? "bg-elevated text-foreground ring-1 ring-gold/30"
            : "text-fg-secondary hover:bg-elevated/70 hover:text-foreground",
          className
        )}
        {...props}
      >
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors duration-fast",
            ativo
              ? "border-gold/35 bg-gold/10 text-gold-line"
              : "border-border/60 bg-elevated/70 text-fg-secondary group-hover:border-border-strong group-hover:text-foreground"
          )}
        >
          <Icone size={17} weight={ativo ? "duotone" : "regular"} aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5 text-sm font-medium leading-tight text-foreground">
            <span className="truncate">{item.nome}</span>
            {ativo && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold-line" />}
          </span>
          <span className="truncate text-xs text-muted-foreground">{item.apoio}</span>
        </span>
      </Link>
    )
  }
)
ItemDoMegaMenu.displayName = "ItemDoMegaMenu"

interface TileMobileProps extends Omit<React.ComponentPropsWithoutRef<typeof Link>, "href"> {
  item: ItemDeNavegacao
  ativo: boolean
}

const TileMobile = React.forwardRef<HTMLAnchorElement, TileMobileProps>(({ item, ativo, className, ...props }, ref) => {
  const Icone = item.icone
  return (
    <Link
      ref={ref}
      href={item.href}
      aria-current={ativo ? "page" : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 transition-colors duration-fast",
        ativo
          ? "border-gold/40 bg-elevated text-foreground"
          : "border-border-subtle bg-canvas text-fg-secondary hover:bg-elevated hover:text-foreground",
        className
      )}
      {...props}
    >
      <Icone size={18} weight="duotone" className={cn("shrink-0", ativo ? "text-gold-line" : "text-fg-secondary")} aria-hidden="true" />
      <span className="truncate text-xs font-medium text-foreground">{item.nome}</span>
    </Link>
  )
})
TileMobile.displayName = "TileMobile"

// AZ-21 (PRODUCT.md §4, D-12): cinco destinos na barra em cápsula de instrumento,
// o restante agrupado em 2 colunas no mega-menu "Mais". No celular, 4 destinos curtos + "Mais".
export function Header() {
  const { user, logout, isLoading } = useAuth()
  const { abrirRegistro, abrirLote, abrirPaleta } = useRegistroGlobal()
  const pathname = usePathname()

  if (semCasca(pathname)) return null

  const ativoPrincipal = itemAtivo(pathname, NAVEGACAO_PRINCIPAL)
  const ativoMais = itemAtivo(pathname, NAVEGACAO_MAIS)
  const ativoAdmin = itemAtivo(pathname, NAVEGACAO_ADMIN)
  const ehAdmin = user?.role === "ADMIN"

  const grupoOperacao = NAVEGACAO_MAIS.filter((item) => item.grupo === "operacao")
  const grupoPlanejamento = NAVEGACAO_MAIS.filter((item) => item.grupo === "planejamento")

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border-subtle bg-background/90 backdrop-blur-md">
        <div className="container mx-auto flex h-16 items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Azimute, página inicial" className="flex items-center gap-2">
              <Logo tamanho={26} />
            </Link>
          </div>

          {user && (
            <nav
              aria-label="Navegação principal"
              className="hidden items-center gap-1 rounded-2xl border border-border/70 bg-surface/80 p-1 shadow-xs md:flex"
            >
              {NAVEGACAO_PRINCIPAL.map((item) => {
                const Icone = item.icone
                const ativo = ativoPrincipal === item.href
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.apoio}
                    aria-current={ativo ? "page" : undefined}
                    className={cn(
                      "relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-sm font-medium transition-colors duration-fast lg:px-3",
                      ativo
                        ? "bg-elevated text-foreground ring-1 ring-gold/30"
                        : "text-fg-secondary hover:bg-elevated/60 hover:text-foreground"
                    )}
                  >
                    <Icone
                      size={16}
                      weight={ativo ? "duotone" : "regular"}
                      className={cn("shrink-0", ativo ? "text-gold-line" : "text-fg-muted")}
                      aria-hidden="true"
                    />
                    <span>{item.nome}</span>
                  </Link>
                )
              })}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      "relative inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-sm font-medium transition-colors duration-fast lg:px-3",
                      ativoMais
                        ? "bg-elevated text-foreground ring-1 ring-gold/30"
                        : "text-fg-secondary hover:bg-elevated/60 hover:text-foreground"
                    )}
                  >
                    <SquaresFour
                      size={16}
                      weight={ativoMais ? "duotone" : "regular"}
                      className={cn("shrink-0", ativoMais ? "text-gold-line" : "text-fg-muted")}
                      aria-hidden="true"
                    />
                    <span>Mais</span>
                    {ativoMais && (
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gold-line" />
                    )}
                    <CaretDown size={12} weight="bold" className="text-fg-muted" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="center"
                  sideOffset={10}
                  className="w-[560px] rounded-2xl border border-border-strong/80 bg-surface/95 p-4 shadow-xl backdrop-blur-md"
                >
                  <div className="grid grid-cols-2 gap-4 sm:divide-x sm:divide-border-subtle/70">
                    <div>
                      <p className="label px-2.5 pb-2 text-[11px] font-medium tracking-wider text-fg-muted">Operação</p>
                      <div className="space-y-1">
                        {grupoOperacao.map((item) => (
                          <DropdownMenuItem key={item.href} asChild className="p-0 focus:bg-transparent">
                            <ItemDoMegaMenu item={item} ativo={ativoMais === item.href} />
                          </DropdownMenuItem>
                        ))}
                      </div>
                    </div>
                    <div className="sm:pl-4">
                      <p className="label px-2.5 pb-2 text-[11px] font-medium tracking-wider text-fg-muted">Planejamento</p>
                      <div className="space-y-1">
                        {grupoPlanejamento.map((item) => (
                          <DropdownMenuItem key={item.href} asChild className="p-0 focus:bg-transparent">
                            <ItemDoMegaMenu item={item} ativo={ativoMais === item.href} />
                          </DropdownMenuItem>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-border-subtle/70 pt-2.5">
                    <button
                      type="button"
                      onClick={abrirPaleta}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-fg-secondary transition-colors hover:bg-elevated/70 hover:text-foreground"
                    >
                      <span className="flex items-center gap-2">
                        <MagnifyingGlass size={14} aria-hidden="true" />
                        <span>Buscar qualquer tela ou ação</span>
                      </span>
                      <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                        Ctrl K
                      </kbd>
                    </button>
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
            </nav>
          )}

          <div className="flex items-center justify-end gap-2">
            {user && (
              <div className="hidden items-center md:flex">
                <Button
                  size="sm"
                  onClick={() => abrirRegistro()}
                  className="h-9 rounded-r-none"
                  title="Novo lançamento (atalho N)"
                >
                  <Plus size={15} weight="bold" aria-hidden="true" />
                  <span>Registrar</span>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="sm"
                      aria-label="Mais opções de registro"
                      className="h-9 rounded-l-none border-l border-gold-ink/20 px-2"
                    >
                      <CaretDown size={13} weight="bold" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onClick={() => abrirRegistro()} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <Plus size={15} weight="bold" aria-hidden="true" /> Registrar avulso
                      </span>
                      <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">N</kbd>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => abrirLote()} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <ListPlus size={15} weight="duotone" aria-hidden="true" /> Lançar em lote
                      </span>
                      <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">L</kbd>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
            {user && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={abrirPaleta}
                aria-label="Abrir busca rápida e comandos (Ctrl+K)"
                title="Buscar telas, cartões ou ações (Ctrl+K)"
                className="hidden h-9 gap-2 border-border-subtle px-3 text-xs text-fg-secondary lg:inline-flex"
              >
                <MagnifyingGlass size={14} aria-hidden="true" />
                <span>Buscar</span>
                <kbd className="rounded border border-border px-1 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                  Ctrl K
                </kbd>
              </Button>
            )}
            {user && <span aria-hidden="true" className="hidden h-5 w-px bg-border-subtle md:block" />}
            <CentralPendencias />
            <ThemeToggle />

            {isLoading ? (
              <CircleNotch size={20} className="animate-spin text-muted-foreground" aria-label="Carregando" />
            ) : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-9 w-9 rounded-full p-0" aria-label="Menu da conta">
                    <AvatarDoUsuario user={user} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-64 rounded-xl" align="end">
                  <DropdownMenuLabel className="flex items-center gap-3 font-normal">
                    <AvatarDoUsuario user={user} tamanho="h-9 w-9" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-semibold">{user.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {ehAdmin && (
                    <DropdownMenuItem asChild>
                      <Link href="/admin/dashboard" className="flex items-center gap-2">
                        <Layout size={16} weight="duotone" aria-hidden="true" /> Painel Admin
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem asChild>
                    <Link href="/perfil" className="flex items-center gap-2">
                      <UserCircle size={16} weight="duotone" aria-hidden="true" /> Meu Perfil
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/planos" className="flex items-center gap-2">
                      <CrownSimple size={16} weight="duotone" className="text-gold-line" aria-hidden="true" /> Planos
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/configuracoes" className="flex items-center gap-2">
                      <GearSix size={16} weight="duotone" aria-hidden="true" /> Configurações
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={logout} className="flex items-center gap-2 text-outflow focus:text-outflow">
                    <SignOut size={16} weight="duotone" aria-hidden="true" /> Sair da Conta
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button asChild size="sm">
                <Link href="/auth/login">Entrar</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {user && (
        <div className="fixed bottom-20 right-4 z-30 md:hidden">
          <Button
            size="default"
            onClick={() => abrirRegistro()}
            aria-label="Registrar lançamento"
            className="h-11 rounded-full px-4 shadow-lg"
          >
            <Plus size={17} weight="bold" aria-hidden="true" />
            <span>Registrar</span>
          </Button>
        </div>
      )}

      {user && (
        <nav
          aria-label="Navegação principal"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border-subtle bg-surface/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
        >
          {NAVEGACAO_PRINCIPAL.slice(0, 4).map((item) => {
            const Icone = item.icone
            const ativo = ativoPrincipal === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.nome}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors duration-fast",
                  ativo ? "text-foreground" : "text-fg-muted"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-11 items-center justify-center rounded-full transition-colors duration-fast",
                    ativo ? "bg-gold/15 text-gold-line" : "text-fg-muted"
                  )}
                >
                  <Icone size={20} weight={ativo ? "duotone" : "regular"} aria-hidden="true" />
                </span>
                <span className={cn("whitespace-nowrap text-[11px] leading-none", ativo ? "font-semibold text-foreground" : "font-medium")}>
                  {item.nomeCurto ?? item.nome}
                </span>
              </Link>
            )
          })}

          <Sheet>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Mais módulos e conta"
                className={cn(
                  "flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors duration-fast",
                  ativoMais || ativoPrincipal === NAVEGACAO_PRINCIPAL[4]?.href ? "text-foreground" : "text-fg-muted"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-11 items-center justify-center rounded-full transition-colors duration-fast",
                    ativoMais || ativoPrincipal === NAVEGACAO_PRINCIPAL[4]?.href ? "bg-gold/15 text-gold-line" : "text-fg-muted"
                  )}
                >
                  <SquaresFour
                    size={20}
                    weight={ativoMais || ativoPrincipal === NAVEGACAO_PRINCIPAL[4]?.href ? "duotone" : "regular"}
                    aria-hidden="true"
                  />
                </span>
                <span
                  className={cn(
                    "whitespace-nowrap text-[11px] leading-none",
                    ativoMais || ativoPrincipal === NAVEGACAO_PRINCIPAL[4]?.href ? "font-semibold text-foreground" : "font-medium"
                  )}
                >
                  Mais
                </span>
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl border-border-strong bg-surface p-0">
              <SheetHeader className="border-b border-border-subtle px-4 py-3 text-left">
                <div className="flex items-center gap-3">
                  <Zimi estado="no-rumo" tamanho={40} ignorarPreferencia />
                  <div>
                    <SheetTitle className="text-base">Carta de navegação</SheetTitle>
                    <SheetDescription className="text-xs">Escolha um módulo ou ajuste sua conta.</SheetDescription>
                  </div>
                </div>
              </SheetHeader>
              <div className="space-y-4 p-3.5">
                <div className="grid grid-cols-2 gap-2">
                  {[NAVEGACAO_PRINCIPAL[4], ...NAVEGACAO_MAIS].map((item) => (
                    <SheetClose key={item.href} asChild>
                      <TileMobile item={item} ativo={ativoMais === item.href || ativoPrincipal === item.href} />
                    </SheetClose>
                  ))}
                </div>

                {ehAdmin && (
                  <div className="space-y-2 border-t border-border-subtle pt-3">
                    <p className="label px-1 text-muted-foreground">Administração</p>
                    <div className="grid grid-cols-2 gap-2">
                      {NAVEGACAO_ADMIN.map((item) => (
                        <SheetClose key={item.href} asChild>
                          <TileMobile item={item} ativo={ativoAdmin === item.href} />
                        </SheetClose>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 border-t border-border-subtle pt-3">
                  <SheetClose asChild>
                    <TileMobile
                      item={{ nome: "Meu Perfil", apoio: "Dados e foto", href: "/perfil", icone: UserCircle }}
                      ativo={pathname === "/perfil"}
                    />
                  </SheetClose>
                  <SheetClose asChild>
                    <TileMobile
                      item={{ nome: "Planos", apoio: "O que cada plano libera", href: "/planos", icone: CrownSimple, destaque: true }}
                      ativo={pathname === "/planos"}
                    />
                  </SheetClose>
                  <SheetClose asChild>
                    <TileMobile
                      item={{ nome: "Configurações", apoio: "Tema e segurança", href: "/configuracoes", icone: GearSix }}
                      ativo={pathname === "/configuracoes"}
                      className="col-span-2"
                    />
                  </SheetClose>
                </div>

                <div className="border-t border-border-subtle pt-3">
                  <Button variant="destructive" className="w-full" onClick={logout}>
                    <SignOut size={16} weight="duotone" aria-hidden="true" /> Sair da Conta
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </nav>
      )}
    </>
  )
}
