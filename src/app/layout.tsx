import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Outfit } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/providers/theme-provider";
import { AuthProvider } from "@/contexts/auth-context";
import { RegistroGlobalProvider } from "@/contexts/registro-global-context";
import { Avisos } from "@/components/layout/avisos";
import { MovimentoProvider } from "@/providers/movimento-provider";
import { FocoNaTrocaDeRota } from "@/components/layout/foco-na-troca-de-rota";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";

// Títulos e destaques (Outfit), corpo (Inter) e números/instrumento (JetBrains Mono)
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Azimute", template: "%s · Azimute" },
  description: "Rumo exato para o seu dinheiro.",
  applicationName: "Azimute",
};

import { ServerWakeupOverlay } from "@/components/ui/server-wakeup-overlay";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // As variáveis das fontes ficam no <html> para o --font-sans do @theme (definido no :root) enxergá-las
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${outfit.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body
        className="antialiased min-h-screen flex flex-col bg-background text-foreground"
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <MovimentoProvider>
          <AuthProvider>
            <RegistroGlobalProvider>
              {/* AZ-21.7: primeiro item do teclado */}
              <a
                href="#conteudo"
                className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-toast focus:rounded-md focus:bg-gold focus:px-4 focus:py-2 focus:text-gold-ink"
              >
                Pular para o conteúdo
              </a>
              <Header />
              {/* max-md:pb-20: espaço para o menu inferior do celular */}
              <main id="conteudo" tabIndex={-1} className="flex-1 outline-none max-md:pb-20">
                {children}
              </main>
              <FocoNaTrocaDeRota />
              <Footer />
              <ServerWakeupOverlay />
              <Avisos />
            </RegistroGlobalProvider>
          </AuthProvider>
          </MovimentoProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
