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
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
          >
            Skip to main content
          </a>
          <Sidebar />
          <div className="lg:pl-64">
            <div className="mx-auto max-w-[1400px] px-4 pb-28 sm:px-6 lg:pb-10">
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
