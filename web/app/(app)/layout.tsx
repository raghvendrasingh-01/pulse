import { DemoStoreProvider } from "@/components/providers/demo-store";
import { AuthProvider } from "@/components/providers/auth-provider";
import { Sidebar } from "@/components/app/sidebar";
import { Topbar } from "@/components/app/topbar";
import { MobileNav } from "@/components/app/mobile-nav";
import { CommandBar } from "@/components/app/command-bar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <DemoStoreProvider>
        <div className="min-h-screen bg-bg">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:border focus:border-brand focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink"
          >
            Skip to main content
          </a>
          <Sidebar />
          <div className="lg:pl-[272px]">
            <div className="relative mx-auto max-w-[1440px] px-4 pb-28 sm:px-6 lg:pb-10">
              <div
                className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_75%_-10%,rgba(255,90,31,0.06),transparent_45%)]"
                aria-hidden="true"
              />
              <Topbar />
              <main id="main-content">{children}</main>
            </div>
          </div>
          <MobileNav />
          <CommandBar />
        </div>
      </DemoStoreProvider>
    </AuthProvider>
  );
}
