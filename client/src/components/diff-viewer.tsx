import { useMemo } from "react";
import { useI18n } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";

interface DiffViewerProps {
  before: string;
  after: string;
  changes?: Array<{
    type: string;
    section?: string;
    before: string;
    after: string;
    reason: string;
  }>;
  atsKeywordsAdded?: string[];
  missingKeywords?: string[];
}

interface WordSegment {
  text: string;
  changed: boolean;
}

interface LineResult {
  segments: WordSegment[];
  hasChanges: boolean;
}

function wordLevelDiff(beforeLine: string, afterLine: string): WordSegment[] {
  const beforeWords = beforeLine.split(/(\s+)/);
  const afterWords = afterLine.split(/(\s+)/);

  const m = beforeWords.length;
  const n = afterWords.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (beforeWords[i - 1] === afterWords[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const inLCS = new Set<number>();
  let i = m, j = n;
  while (i > 0 && j > 0) {
    if (beforeWords[i - 1] === afterWords[j - 1]) {
      inLCS.add(j - 1);
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }

  const segments: WordSegment[] = [];
  let currentChanged: boolean | null = null;
  let currentText = "";

  for (let idx = 0; idx < afterWords.length; idx++) {
    const word = afterWords[idx];
    const isWhitespace = /^\s+$/.test(word);
    const changed = !inLCS.has(idx) && !isWhitespace && word.length > 0;

    if (changed === currentChanged || isWhitespace) {
      currentText += word;
    } else {
      if (currentText) {
        segments.push({ text: currentText, changed: currentChanged ?? false });
      }
      currentText = word;
      currentChanged = changed;
    }
  }
  if (currentText) {
    segments.push({ text: currentText, changed: currentChanged ?? false });
  }

  return segments;
}

function computeLineLCS(a: string[], b: string[]): boolean[] {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1].trim() === b[j - 1].trim()) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const afterInLCS = Array(n).fill(false);
  const matchedBeforeIdx: (number | null)[] = Array(n).fill(null);
  let i = m, j = n;
  while (i > 0 && j > 0) {
    if (a[i - 1].trim() === b[j - 1].trim()) {
      afterInLCS[j - 1] = true;
      matchedBeforeIdx[j - 1] = i - 1;
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  return afterInLCS;
}

function highlightChanges(before: string, after: string): LineResult[] {
  const beforeLines = before.split("\n");
  const afterLines = after.split("\n");

  const afterInLCS = computeLineLCS(beforeLines, afterLines);

  const results: LineResult[] = [];
  let beforeIdx = 0;

  for (let aIdx = 0; aIdx < afterLines.length; aIdx++) {
    const line = afterLines[aIdx];

    if (afterInLCS[aIdx]) {
      results.push({
        segments: [{ text: line, changed: false }],
        hasChanges: false,
      });
      while (beforeIdx < beforeLines.length && beforeLines[beforeIdx].trim() !== line.trim()) {
        beforeIdx++;
      }
      beforeIdx++;
    } else if (line.trim() === "") {
      results.push({
        segments: [{ text: line, changed: false }],
        hasChanges: false,
      });
    } else {
      let bestMatch = "";
      let bestScore = 0;
      const afterWords = new Set(line.toLowerCase().split(/\s+/).filter(w => w.length > 0));

      for (let bIdx = Math.max(0, beforeIdx - 5); bIdx < Math.min(beforeLines.length, beforeIdx + 10); bIdx++) {
        const bLine = beforeLines[bIdx];
        if (bLine.trim() === "") continue;
        const bWords = bLine.toLowerCase().split(/\s+/).filter(w => w.length > 0);
        let common = 0;
        for (const w of bWords) {
          if (afterWords.has(w)) common++;
        }
        const score = common / Math.max(afterWords.size, bWords.length, 1);
        if (score > bestScore && score > 0.3) {
          bestScore = score;
          bestMatch = bLine;
        }
      }

      if (bestMatch) {
        const segments = wordLevelDiff(bestMatch, line);
        results.push({
          segments,
          hasChanges: segments.some(s => s.changed),
        });
      } else {
        results.push({
          segments: [{ text: line, changed: true }],
          hasChanges: true,
        });
      }
    }
  }

  return results;
}

export function DiffViewer({ before, after, changes, atsKeywordsAdded, missingKeywords }: DiffViewerProps) {
  const { t } = useI18n();

  const highlightedLines = useMemo(() => highlightChanges(before, after), [before, after]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 border rounded-md overflow-hidden">
        <div className="border-r border-border">
          <div className="bg-muted/50 px-4 py-2 border-b">
            <h4 className="text-sm font-medium text-muted-foreground">{t("workspace.before")}</h4>
          </div>
          <div className="p-4 max-h-[70vh] overflow-y-auto bg-card">
            <pre className="text-sm whitespace-pre-wrap font-sans leading-relaxed" data-testid="text-diff-before">{before}</pre>
          </div>
        </div>
        <div>
          <div className="bg-muted/50 px-4 py-2 border-b">
            <h4 className="text-sm font-medium text-muted-foreground">{t("workspace.after")}</h4>
          </div>
          <div className="p-4 max-h-[70vh] overflow-y-auto bg-card">
            <pre className="text-sm whitespace-pre-wrap font-sans leading-relaxed" data-testid="text-diff-after">
              {highlightedLines.map((line, i) => (
                <span key={i}>
                  {line.segments.map((seg, j) => (
                    <span
                      key={j}
                      className={seg.changed ? "bg-green-500/25 dark:bg-green-500/20 rounded-sm px-0.5 -mx-0.5" : ""}
                    >
                      {seg.text}
                    </span>
                  ))}
                  {i < highlightedLines.length - 1 ? "\n" : ""}
                </span>
              ))}
            </pre>
          </div>
        </div>
      </div>

      {(atsKeywordsAdded?.length || missingKeywords?.length) ? (
        <div className="flex flex-wrap gap-4">
          {atsKeywordsAdded && atsKeywordsAdded.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-green-700 dark:text-green-400">{t("workspace.keywords.added")}:</span>
              {atsKeywordsAdded.map((kw, i) => (
                <Badge key={i} variant="outline" className="text-xs bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20">
                  {kw}
                </Badge>
              ))}
            </div>
          )}
          {missingKeywords && missingKeywords.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">{t("workspace.keywords.missing")}:</span>
              {missingKeywords.map((kw, i) => (
                <Badge key={i} variant="outline" className="text-xs bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20">
                  {kw}
                </Badge>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {changes && changes.length > 0 && (
        <div className="rounded-md border bg-card p-4">
          <h4 className="text-sm font-medium mb-3">{t("workspace.changes")}</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {changes.map((change, i) => (
              <div key={i} className="text-sm border-l-2 border-primary pl-3 py-1">
                <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                  <Badge variant="secondary" className="text-xs">
                    {change.type}
                  </Badge>
                  {change.section && (
                    <span className="text-muted-foreground text-xs">{change.section}</span>
                  )}
                </div>
                <p className="text-muted-foreground text-xs">{change.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
