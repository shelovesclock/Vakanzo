import { Link, useLocation } from "wouter";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { LanguageSwitcher } from "./language-switcher";
import { ThemeToggle } from "./theme-toggle";
import { Button } from "@/components/ui/button";
import { FileText, LogOut, User } from "lucide-react";

export function Navbar() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const [location] = useLocation();

  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 px-4 h-14">
        <Link href="/" data-testid="link-home">
          <div className="flex items-center gap-2 cursor-pointer">
            <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center">
              <FileText className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-semibold text-base hidden sm:inline">{t("app.title")}</span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 flex-wrap">
          {user && (
            <Link href="/app">
              <Button
                variant={location === "/app" ? "secondary" : "ghost"}
                size="sm"
                data-testid="link-workspace"
              >
                {t("nav.workspace")}
              </Button>
            </Link>
          )}

          <LanguageSwitcher />
          <ThemeToggle />

          {user ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={logout}
              data-testid="button-logout"
            >
              <LogOut className="h-4 w-4 mr-1.5" />
              {t("nav.logout")}
            </Button>
          ) : (
            <>
              {location !== "/login" && (
                <Link href="/login">
                  <Button variant="ghost" size="sm" data-testid="link-login">
                    {t("nav.login")}
                  </Button>
                </Link>
              )}
              {location !== "/register" && (
                <Link href="/register">
                  <Button size="sm" data-testid="link-register">
                    {t("nav.register")}
                  </Button>
                </Link>
              )}
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
