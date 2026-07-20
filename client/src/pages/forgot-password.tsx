import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertTriangle, ArrowRight } from "lucide-react";

export default function ForgotPassword() {
  const { t } = useI18n();

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md p-8 text-center">
        <div className="space-y-6">
          <div className="mx-auto h-16 w-16 rounded-full bg-amber-500/10 flex items-center justify-center">
            <AlertTriangle className="h-8 w-8 text-amber-500" />
          </div>

          <h1 className="text-2xl font-bold" data-testid="text-forgot-title">
            {t("forgot.title")}
          </h1>

          <p className="text-muted-foreground leading-relaxed text-base" data-testid="text-forgot-message">
            {t("forgot.message")}
          </p>

          <Link href="/register">
            <Button className="mt-4" data-testid="button-create-account">
              {t("forgot.back")}
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
