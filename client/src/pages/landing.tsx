import { useState, useRef } from "react";
import { useLocation } from "wouter";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FileText, Upload, Sparkles, Shield, ArrowRight, CheckCircle2, Zap, Target } from "lucide-react";

export default function Landing() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [jobUrl, setJobUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.endsWith(".docx")) {
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleGetStarted = () => {
    setLocation("/app");
  };

  return (
    <div className="min-h-screen">
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/10" />
        <div className="relative max-w-5xl mx-auto px-4 pt-16 pb-20 sm:pt-24 sm:pb-28">
          <div className="text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border bg-card text-sm text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              {t("app.tagline")}
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight max-w-3xl mx-auto" data-testid="text-hero-title">
              {t("landing.hero.title")}
            </h1>

            <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed" data-testid="text-hero-subtitle">
              {t("landing.hero.subtitle")}
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button size="lg" onClick={handleGetStarted} data-testid="button-get-started">
                {t("landing.cta")}
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>

            <div className="flex items-center justify-center gap-2 pt-4">
              <Shield className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground" data-testid="text-privacy">
                {t("app.privacy")}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-4 pb-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
          <Card className="p-6 space-y-3">
            <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center">
              <Upload className="h-5 w-5 text-primary" />
            </div>
            <h3 className="font-semibold">{t("landing.feature.upload.title")}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t("landing.feature.upload.desc")}
            </p>
          </Card>
          <Card className="p-6 space-y-3">
            <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center">
              <Target className="h-5 w-5 text-primary" />
            </div>
            <h3 className="font-semibold">{t("landing.feature.paste.title")}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t("landing.feature.paste.desc")}
            </p>
          </Card>
          <Card className="p-6 space-y-3">
            <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center">
              <Zap className="h-5 w-5 text-primary" />
            </div>
            <h3 className="font-semibold">{t("landing.feature.ai.title")}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t("landing.feature.ai.desc")}
            </p>
          </Card>
        </div>

        <Card className="p-8 max-w-2xl mx-auto">
          <div className="text-center space-y-4">
            <h2 className="text-xl font-semibold" data-testid="text-upload-title">
              {t("landing.upload.title")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("landing.upload.subtitle")}
            </p>
            <Button size="lg" onClick={handleGetStarted} className="mt-4" data-testid="button-start-now">
              {t("landing.cta")}
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </div>
        </Card>
      </section>

      <footer className="border-t py-8">
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-md bg-primary flex items-center justify-center">
              <FileText className="h-3 w-3 text-primary-foreground" />
            </div>
            <span className="text-sm font-medium">{t("app.title")}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Shield className="h-3 w-3" />
            {t("app.privacy")}
          </div>
          <p className="text-xs text-muted-foreground italic">{t("app.tagline")}</p>
        </div>
      </footer>
    </div>
  );
}
