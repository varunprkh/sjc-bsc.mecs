import { Outlet } from 'react-router-dom';
import ThemeToggle from '@/components/ThemeToggle';
import { APP_CONFIG } from '@/config/app.config';

export default function PublicLayout() {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="/" className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground">
              ◈
            </span>
            <span>
              <span className="block font-heading text-xl font-semibold tracking-tight">{APP_CONFIG.name}</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Visual intelligence lab</span>
            </span>
          </a>
          <div className="flex items-center gap-3">
            <a href="#methodology" className="hidden text-sm font-semibold text-muted-foreground transition hover:text-foreground sm:inline">Methodology</a>
            <a href="#challenge" className="hidden text-sm font-semibold text-muted-foreground transition hover:text-foreground sm:inline">Try a challenge</a>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <Outlet />
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>VISUALIQ · An experimental visual reasoning benchmark</span>
          <span>Reproducible tasks. Verifiable answers. Transparent results.</span>
        </div>
      </footer>
    </div>
  );
}