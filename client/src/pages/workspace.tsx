import { useState, useRef, useCallback, useEffect } from "react";
import { useI18n, type Locale, LOCALES } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { DiffViewer } from "@/components/diff-viewer";
import {
  Upload,
  FileText,
  CheckCircle2,
  Download,
  RefreshCw,
  Loader2,
  Link as LinkIcon,
  ClipboardPaste,
  Sparkles,
  AlertCircle,
  UserPlus,
  CircleCheck,
  CircleAlert,
  CircleX,
  TrendingUp,
  Target,
  Lightbulb,
} from "lucide-react";
import { Link } from "wouter";

type DocStatus = "empty" | "uploaded" | "analyzed" | "accepted";

interface AnalysisResult {
  resume: {
    revised_text: string;
    changes: Array<{ type: string; section?: string; before: string; after: string; reason: string }>;
    ats_keywords_added: string[];
    missing_keywords: string[];
  };
  cover_letter: {
    revised_text: string;
    changes: Array<{ type: string; before: string; after: string; reason: string }>;
  };
}

interface FitScoreResult {
  score: number;
  explanation: string;
  strengths: string[];
  gaps: string[];
  improvements: string[];
}

function FitScoreBadge({ score }: { score: number }) {
  const Icon = score >= 80 ? CircleCheck : score >= 60 ? CircleAlert : CircleX;
  const colorClass = score >= 80
    ? "text-green-600 dark:text-green-400"
    : score >= 60
      ? "text-yellow-600 dark:text-yellow-400"
      : "text-red-600 dark:text-red-400";

  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${colorClass}`} data-testid="badge-fit-score">
      <Icon className="h-3 w-3" />
      {score}/100
    </span>
  );
}

const PROGRESS_STEPS = [
  "workspace.progress.fetching",
  "workspace.progress.extracting",
  "workspace.progress.analyzing",
  "workspace.progress.resume",
  "workspace.progress.cover",
];

function StatusBadge({ status, t }: { status: DocStatus; t: (key: string) => string }) {
  const config: Record<DocStatus, { variant: "outline" | "secondary" | "default" | "destructive"; icon: typeof FileText }> = {
    empty: { variant: "outline", icon: FileText },
    uploaded: { variant: "secondary", icon: Upload },
    analyzed: { variant: "default", icon: Sparkles },
    accepted: { variant: "default", icon: CheckCircle2 },
  };
  const c = config[status];
  return (
    <Badge variant={c.variant} className={status === "accepted" ? "bg-green-600 text-white border-green-700" : ""}>
      <c.icon className="h-3 w-3 mr-1" />
      {t(`workspace.status.${status}`)}
    </Badge>
  );
}

export default function Workspace() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();

  const resumeInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [resumeStatus, setResumeStatus] = useState<DocStatus>("empty");

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverText, setCoverText] = useState("");
  const [coverStatus, setCoverStatus] = useState<DocStatus>("empty");

  const [jobUrl, setJobUrl] = useState("");
  const [jobText, setJobText] = useState("");
  const [showPaste, setShowPaste] = useState(false);

  const [outputLanguage, setOutputLanguage] = useState<Locale>(locale);
  const [analyzing, setAnalyzing] = useState(false);
  const [progressStep, setProgressStep] = useState(0);
  const [progressPercent, setProgressPercent] = useState(0);

  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [activeTab, setActiveTab] = useState("resume");

  const [resumeAccepted, setResumeAccepted] = useState(false);
  const [coverAccepted, setCoverAccepted] = useState(false);

  const [resumeDocId, setResumeDocId] = useState<string | null>(null);
  const [coverDocId, setCoverDocId] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState("");
  const [requestId, setRequestId] = useState("");

  const [resumeFileName, setResumeFileName] = useState("");
  const [coverFileName, setCoverFileName] = useState("");

  const [fitScore, setFitScore] = useState<FitScoreResult | null>(null);
  const [fitLoading, setFitLoading] = useState(false);
  const [fitError, setFitError] = useState("");
  const [resolvedJobText, setResolvedJobText] = useState("");

  const { data: savedDocs, isLoading: docsLoading } = useQuery<
    Record<string, { id: string; originalName: string | null; originalText: string | null }>
  >({
    queryKey: ["/api/documents/me"],
    enabled: !!user,
  });

  const [docsHydratedForUser, setDocsHydratedForUser] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      if (docsHydratedForUser !== null) {
        setResumeText("");
        setResumeDocId(null);
        setResumeStatus("empty");
        setResumeFileName("");
        setResumeFile(null);
        setResumeAccepted(false);
        setCoverText("");
        setCoverDocId(null);
        setCoverStatus("empty");
        setCoverFileName("");
        setCoverFile(null);
        setCoverAccepted(false);
        setAnalysis(null);
        setFitScore(null);
        setDocsHydratedForUser(null);
      }
      return;
    }

    if (!savedDocs || docsHydratedForUser === user.id) return;

    setResumeText("");
    setResumeDocId(null);
    setResumeStatus("empty");
    setResumeFileName("");
    setResumeFile(null);
    setResumeAccepted(false);
    setCoverText("");
    setCoverDocId(null);
    setCoverStatus("empty");
    setCoverFileName("");
    setCoverFile(null);
    setCoverAccepted(false);
    setAnalysis(null);
    setFitScore(null);

    const resume = savedDocs["resume"];
    if (resume && resume.originalText && resume.originalText.trim().length > 0) {
      setResumeText(resume.originalText);
      setResumeDocId(resume.id);
      setResumeStatus("uploaded");
      setResumeFileName(resume.originalName || "");
    }

    const cover = savedDocs["cover"];
    if (cover && cover.originalText && cover.originalText.trim().length > 0) {
      setCoverText(cover.originalText);
      setCoverDocId(cover.id);
      setCoverStatus("uploaded");
      setCoverFileName(cover.originalName || "");
    }

    setDocsHydratedForUser(user.id);
  }, [savedDocs, user, docsHydratedForUser]);

  const handleFileUpload = useCallback(async (
    file: File,
    type: "resume" | "cover"
  ) => {
    if (!file.name.toLowerCase().endsWith(".docx")) {
      toast({ title: t("workspace.docx.only"), variant: "destructive" });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: t("workspace.file.too.large"), variant: "destructive" });
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", type);

    try {
      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || t("error.generic"));
      }
      const data = await res.json();

      if (type === "resume") {
        setResumeFile(file);
        setResumeText(data.text);
        setResumeStatus("uploaded");
        setResumeDocId(data.documentId);
        setResumeFileName(file.name);
        setAnalysis(null);
        setResumeAccepted(false);
      } else {
        setCoverFile(file);
        setCoverText(data.text);
        setCoverStatus("uploaded");
        setCoverDocId(data.documentId);
        setCoverFileName(file.name);
        setAnalysis(null);
        setCoverAccepted(false);
      }
    } catch (err: any) {
      toast({ title: t("error.generic"), description: err.message, variant: "destructive" });
    }
  }, [t, toast]);

  const handleGenerateCover = useCallback(async () => {
    setCoverText("");
    setCoverStatus("uploaded");
    setCoverDocId(null);
  }, []);

  const fetchFitScore = useCallback(async (rText: string, jText: string, lang: string) => {
    setFitLoading(true);
    setFitError("");
    setFitScore(null);
    try {
      const res = await apiRequest("POST", "/api/fit-score", {
        resumeText: rText,
        jobText: jText,
        outputLanguage: lang,
      });
      const data = await res.json();
      if (data.error) {
        setFitError(data.error);
      } else {
        setFitScore(data.result);
      }
    } catch (err: any) {
      setFitError(err.message || "Fit score failed");
    } finally {
      setFitLoading(false);
    }
  }, []);

  const handleAnalyze = useCallback(async () => {
    if (!resumeText) {
      toast({ title: t("workspace.error.no.resume"), variant: "destructive" });
      return;
    }
    if (!jobUrl && !jobText) {
      toast({ title: t("workspace.error.no.job"), variant: "destructive" });
      return;
    }

    setAnalyzing(true);
    setErrorMsg("");
    setRequestId("");
    setProgressStep(0);
    setProgressPercent(0);
    setFitScore(null);
    setFitError("");

    try {
      const body = {
        resumeDocumentId: resumeDocId,
        coverDocumentId: coverDocId,
        resumeText,
        coverText,
        jobUrl: jobUrl || undefined,
        jobText: jobText || undefined,
        outputLanguage,
      };

      const interval = setInterval(() => {
        setProgressStep((s) => {
          const next = Math.min(s + 1, PROGRESS_STEPS.length - 1);
          return next;
        });
        setProgressPercent((p) => Math.min(p + 18, 90));
      }, 3000);

      const res = await apiRequest("POST", "/api/analyze", body);
      clearInterval(interval);

      const data = await res.json();
      setProgressPercent(100);

      if (data.error) {
        setErrorMsg(data.error);
        setRequestId(data.requestId || "");
        if (data.fallbackToPaste) {
          setShowPaste(true);
        }
      } else {
        setAnalysis(data.result);
        setResumeStatus("analyzed");
        if (coverText || data.result.cover_letter?.revised_text) {
          setCoverStatus("analyzed");
        }
        const fitJobText = data.resolvedJobText || jobText || "";
        if (data.resolvedJobText) {
          setResolvedJobText(data.resolvedJobText);
        }
        if (resumeText && fitJobText) {
          fetchFitScore(resumeText, fitJobText, outputLanguage);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || t("error.generic"));
    } finally {
      setAnalyzing(false);
    }
  }, [resumeText, coverText, jobUrl, jobText, outputLanguage, resumeDocId, coverDocId, t, toast, fetchFitScore]);

  const handleAccept = useCallback(async (type: "resume" | "cover") => {
    if (!analysis) return;

    const text = type === "resume" ? analysis.resume.revised_text : analysis.cover_letter.revised_text;
    const docId = type === "resume" ? resumeDocId : coverDocId;

    try {
      const res = await apiRequest("POST", "/api/documents/accept", {
        documentId: docId,
        acceptedText: text,
        kind: type,
      });
      const data = await res.json();

      if (type === "resume") {
        setResumeAccepted(true);
        setResumeStatus("accepted");
        if (data.documentId) setResumeDocId(data.documentId);
      } else {
        setCoverAccepted(true);
        setCoverStatus("accepted");
        if (data.documentId) setCoverDocId(data.documentId);
      }
    } catch (err: any) {
      toast({ title: t("error.generic"), description: err.message, variant: "destructive" });
    }
  }, [analysis, resumeDocId, coverDocId, t, toast]);

  const handleDownload = useCallback(async (docId: string, format: "docx") => {
    try {
      const res = await fetch(`/api/documents/${docId}/download?format=${format}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error(t("error.generic"));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `document.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast({ title: t("error.generic"), description: err.message, variant: "destructive" });
    }
  }, [t, toast]);

  return (
    <div className="w-full px-4 sm:px-6 py-6 space-y-6">
      <Card className="p-4 sm:p-5">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" />
                {t("workspace.resume")}
              </Label>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  ref={resumeInputRef}
                  type="file"
                  accept=".docx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file, "resume");
                  }}
                  data-testid="input-resume-file"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => resumeInputRef.current?.click()}
                  data-testid="button-upload-resume"
                >
                  <Upload className="h-3.5 w-3.5 mr-1.5" />
                  {t("workspace.upload.resume")}
                </Button>
                <StatusBadge status={resumeStatus} t={t} />
                {(resumeFile || resumeFileName) && (
                  <span className="text-xs text-muted-foreground truncate max-w-[120px]" data-testid="text-resume-filename">
                    {resumeFile?.name || resumeFileName}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" />
                {t("workspace.cover")}
              </Label>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  ref={coverInputRef}
                  type="file"
                  accept=".docx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file, "cover");
                  }}
                  data-testid="input-cover-file"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => coverInputRef.current?.click()}
                  data-testid="button-upload-cover"
                >
                  <Upload className="h-3.5 w-3.5 mr-1.5" />
                  {t("workspace.upload.cover")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleGenerateCover}
                  data-testid="button-generate-cover"
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                  {t("workspace.generate.cover")}
                </Button>
                <StatusBadge status={coverStatus} t={t} />
                {(coverFile || coverFileName) && (
                  <span className="text-xs text-muted-foreground truncate max-w-[120px]" data-testid="text-cover-filename">
                    {coverFile?.name || coverFileName}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-3 items-end">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <LinkIcon className="h-3.5 w-3.5" />
                {t("workspace.job.url")}
              </Label>
              <Input
                type="url"
                placeholder={t("workspace.job.url.placeholder")}
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                className="h-8 text-sm"
                data-testid="input-job-url"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">{t("workspace.output.language")}</Label>
              <Select value={outputLanguage} onValueChange={(v) => setOutputLanguage(v as Locale)}>
                <SelectTrigger className="h-8 w-[130px] text-sm" data-testid="select-output-language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LOCALES.map((l) => (
                    <SelectItem key={l.code} value={l.code}>
                      {l.flag} {l.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              size="sm"
              className="self-end"
              disabled={analyzing || resumeStatus === "empty"}
              onClick={handleAnalyze}
              data-testid="button-analyze"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  {t("workspace.analyzing")}
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                  {t("workspace.analyze")}
                </>
              )}
            </Button>
          </div>
        </div>

        {!showPaste && (
          <button
            className="text-xs text-primary hover:underline flex items-center gap-1 mt-3"
            onClick={() => setShowPaste(true)}
            data-testid="button-toggle-paste"
          >
            <ClipboardPaste className="h-3 w-3" />
            {t("workspace.job.paste")}
          </button>
        )}

        {showPaste && (
          <div className="mt-3">
            <Textarea
              placeholder={t("workspace.job.paste.placeholder")}
              value={jobText}
              onChange={(e) => setJobText(e.target.value)}
              className="min-h-[80px] resize-none text-sm"
              data-testid="textarea-job-paste"
            />
          </div>
        )}

        {analyzing && (
          <div className="space-y-2 mt-4">
            <Progress value={progressPercent} className="h-2" data-testid="progress-analysis" />
            <p className="text-xs text-muted-foreground text-center animate-pulse">
              {t(PROGRESS_STEPS[progressStep])}
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 p-3 rounded-md bg-destructive/10 text-sm mt-4">
            <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-destructive">{errorMsg}</p>
              {requestId && (
                <button
                  className="text-xs text-muted-foreground hover:underline"
                  onClick={() => {
                    navigator.clipboard.writeText(requestId);
                    toast({ title: t("toast.copied") });
                  }}
                  data-testid="button-copy-debug-id"
                >
                  {t("error.copy.id")}: {requestId.slice(0, 8)}...
                </button>
              )}
            </div>
          </div>
        )}
      </Card>

      {analysis && (
        <div className="space-y-4">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <TabsList>
                <TabsTrigger value="resume" data-testid="tab-resume">
                  {t("workspace.tab.resume")}
                </TabsTrigger>
                <TabsTrigger value="cover" data-testid="tab-cover">
                  {t("workspace.tab.cover")}
                </TabsTrigger>
                <TabsTrigger value="fit" data-testid="tab-fit" className="gap-1.5">
                  {t("workspace.tab.fit")}
                  {fitLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                  {fitScore && <FitScoreBadge score={fitScore.score} />}
                </TabsTrigger>
              </TabsList>

              <div className="flex flex-wrap gap-2">
                {activeTab === "resume" && !resumeAccepted && (
                  <Button size="sm" onClick={() => handleAccept("resume")} data-testid="button-accept-resume">
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                    {t("workspace.accept")}
                  </Button>
                )}
                {activeTab === "cover" && !coverAccepted && analysis.cover_letter?.revised_text && (
                  <Button size="sm" onClick={() => handleAccept("cover")} data-testid="button-accept-cover">
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                    {t("workspace.accept")}
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={handleAnalyze} disabled={analyzing} data-testid="button-rerun">
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                  {t("workspace.rerun")}
                </Button>
                {activeTab === "resume" && resumeAccepted && resumeDocId && (
                  <Button size="sm" variant="outline" onClick={() => handleDownload(resumeDocId, "docx")} data-testid="button-download-resume-result">
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    {t("workspace.download.docx")}
                  </Button>
                )}
                {activeTab === "cover" && coverAccepted && coverDocId && (
                  <Button size="sm" variant="outline" onClick={() => handleDownload(coverDocId, "docx")} data-testid="button-download-cover-result">
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    {t("workspace.download.docx")}
                  </Button>
                )}
              </div>
            </div>

            <TabsContent value="resume" className="mt-4">
              <DiffViewer
                before={resumeText}
                after={analysis.resume.revised_text}
                changes={analysis.resume.changes}
                atsKeywordsAdded={analysis.resume.ats_keywords_added}
                missingKeywords={analysis.resume.missing_keywords}
              />
            </TabsContent>

            <TabsContent value="cover" className="mt-4">
              {analysis.cover_letter?.revised_text ? (
                <DiffViewer
                  before={coverText || t("workspace.no.template.provided")}
                  after={analysis.cover_letter.revised_text}
                  changes={analysis.cover_letter.changes}
                />
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">{t("workspace.no.cover.template")}</p>
                </div>
              )}
            </TabsContent>

            <TabsContent value="fit" className="mt-4">
              {fitLoading && (
                <Card className="p-8">
                  <div className="flex flex-col items-center gap-3 text-muted-foreground">
                    <Loader2 className="h-8 w-8 animate-spin" />
                    <p className="text-sm">{t("workspace.fit.loading")}</p>
                  </div>
                </Card>
              )}

              {fitError && !fitLoading && (
                <Card className="p-6">
                  <div className="flex items-center gap-3">
                    <AlertCircle className="h-5 w-5 text-destructive shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm text-destructive">{t("workspace.fit.error")}</p>
                      <p className="text-xs text-muted-foreground mt-1">{fitError}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const jt = resolvedJobText || jobText || "";
                        if (resumeText && jt) fetchFitScore(resumeText, jt, outputLanguage);
                      }}
                      data-testid="button-retry-fit"
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                      {t("workspace.fit.retry")}
                    </Button>
                  </div>
                </Card>
              )}

              {fitScore && !fitLoading && (
                <div className="space-y-4">
                  <Card className="p-6">
                    <div className="flex items-center gap-3 mb-3">
                      {fitScore.score >= 80 ? (
                        <CircleCheck className="h-8 w-8 text-green-600 dark:text-green-400" />
                      ) : fitScore.score >= 60 ? (
                        <CircleAlert className="h-8 w-8 text-yellow-600 dark:text-yellow-400" />
                      ) : (
                        <CircleX className="h-8 w-8 text-red-600 dark:text-red-400" />
                      )}
                      <div>
                        <p className="text-2xl font-bold" data-testid="text-fit-score-value">
                          {t("workspace.fit.title")}: {fitScore.score}/100
                        </p>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed" data-testid="text-fit-explanation">
                      {fitScore.explanation}
                    </p>
                  </Card>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card className="p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <TrendingUp className="h-4 w-4 text-green-600 dark:text-green-400" />
                        <h3 className="text-sm font-semibold">{t("workspace.fit.strengths")}</h3>
                      </div>
                      <ul className="space-y-1.5" data-testid="list-fit-strengths">
                        {fitScore.strengths.map((s, i) => (
                          <li key={i} className="text-xs text-muted-foreground flex gap-1.5">
                            <span className="text-green-600 dark:text-green-400 shrink-0">+</span>
                            {s}
                          </li>
                        ))}
                      </ul>
                    </Card>

                    <Card className="p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Target className="h-4 w-4 text-red-600 dark:text-red-400" />
                        <h3 className="text-sm font-semibold">{t("workspace.fit.gaps")}</h3>
                      </div>
                      <ul className="space-y-1.5" data-testid="list-fit-gaps">
                        {fitScore.gaps.map((g, i) => (
                          <li key={i} className="text-xs text-muted-foreground flex gap-1.5">
                            <span className="text-red-600 dark:text-red-400 shrink-0">-</span>
                            {g}
                          </li>
                        ))}
                      </ul>
                    </Card>

                    <Card className="p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Lightbulb className="h-4 w-4 text-yellow-600 dark:text-yellow-400" />
                        <h3 className="text-sm font-semibold">{t("workspace.fit.improvements")}</h3>
                      </div>
                      <ul className="space-y-1.5" data-testid="list-fit-improvements">
                        {fitScore.improvements.map((imp, i) => (
                          <li key={i} className="text-xs text-muted-foreground flex gap-1.5">
                            <span className="text-yellow-600 dark:text-yellow-400 shrink-0">*</span>
                            {imp}
                          </li>
                        ))}
                      </ul>
                    </Card>
                  </div>
                </div>
              )}

              {!fitScore && !fitLoading && !fitError && (
                <Card className="p-8">
                  <div className="text-center text-muted-foreground">
                    <Target className="h-8 w-8 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">{t("workspace.fit.loading")}</p>
                  </div>
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </div>
      )}

      {!analysis && !analyzing && resumeStatus === "empty" && (
        <div className="text-center py-16 text-muted-foreground">
          <Sparkles className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">{t("workspace.enter.job")}</p>
        </div>
      )}

      {!user && (analysis || resumeStatus !== "empty") && (
        <Card className="p-4 border-primary/20 bg-primary/5">
          <div className="flex items-center gap-3">
            <UserPlus className="h-5 w-5 text-primary shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">{t("workspace.save.prompt")}</p>
            </div>
            <Link href="/register">
              <Button size="sm" data-testid="button-save-prompt">
                {t("nav.register")}
              </Button>
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
