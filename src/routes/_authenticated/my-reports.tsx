import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { StudentShell } from "@/components/StudentShell";
import { LoadingState, ErrorState, EmptyState } from "@/components/DataStates";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import { replyLessonReportAi } from "@/lib/ai-chat.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useEffect, useRef, useState } from "react";
import { FileText, Clock, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/my-reports")({
  head: () => ({
    meta: [
      { title: "My Reports — JK Academy" },
      { name: "description", content: "Review your lesson problem reports and saved replies." },
      { property: "og:title", content: "My Reports — JK Academy" },
      { property: "og:description", content: "Review lesson problem reports and saved replies." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MyReportsPage,
});

function MyReportsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const askReportAi = useServerFn(replyLessonReportAi);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const attemptedAutoReplies = useRef(new Set<string>());
  const isGenericReply = (value: string | null) => {
    const reply = (value ?? "").trim().toLowerCase();
    return /[\u0900-\u097F]/.test(reply)
      || /^(hello[!.]?\\s*)?thank you for reaching out/.test(reply)
      || reply.includes("your report has been received")
      || reply.includes("thank you for contacting jk academy");
  };
  async function retryAi(reportId: string) {
    if (retryingId) return;
    setRetryingId(reportId);
    try {
      const result = await askReportAi({ data: { reportId } });
      if (!result.ok) {
        const message = ("error" in result && result.error) || "The AI service did not return a solution. Please try again.";
        setRetryError(message);
        toast.error(message);
      } else {
        setRetryError(null);
        toast.success("Solution generated");
        await queryClient.invalidateQueries({ queryKey: ["my-lesson-reports", user?.id] });
      }
    } catch (error) { const message = error instanceof Error ? error.message : "AI reply could not be generated."; setRetryError(message); toast.error(message); }
    finally { setRetryingId(null); }
  }

  const reports = useQuery({
    queryKey: ["my-lesson-reports", user?.id],
    enabled: !!user,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lesson_reports")
        .select("id, lesson_id, reason, details, status, created_at, ai_reply, ai_replied_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      const rows = data ?? [];
      const lessonIds = [...new Set(rows.map((row) => row.lesson_id).filter(Boolean))];
      if (!lessonIds.length) return rows.map((row) => ({ ...row, lesson_title: null }));
      const { data: lessons, error: lessonError } = await supabase
        .from("lessons")
        .select("id, title")
        .in("id", lessonIds);
      // Lesson titles are supplementary: a title lookup/RLS hiccup must not hide saved reports.
      if (lessonError) console.error("My reports: lesson title lookup failed", lessonError);
      const titles = new Map((lessons ?? []).map((lesson) => [lesson.id, lesson.title]));
      return rows.map((row) => ({ ...row, lesson_title: titles.get(row.lesson_id) ?? null }));
    },
  });

  useEffect(() => {
    if (!reports.data || retryingId) return;
    const pending = reports.data.find((report) =>
      (!report.ai_reply || isGenericReply(report.ai_reply)) &&
      !attemptedAutoReplies.current.has(report.id)
    );
    if (!pending) return;
    attemptedAutoReplies.current.add(pending.id);
    void retryAi(pending.id);
  }, [reports.data, retryingId]);

  const dateText = (value: string) =>
    new Date(value).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  return (
    <StudentShell>
      <div className="mx-auto w-full max-w-3xl min-w-0 space-y-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gold/15 text-gold-deep">
            <FileText className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold">My Reports</h1>
            <p className="text-sm text-muted-foreground">
              Your lesson problem reports and replies
            </p>
          </div>
        </div>

        {reports.isLoading && <LoadingState />}

        {reports.error && (
          <ErrorState
            error={reports.error}
            onRetry={() => void reports.refetch()}
          />
        )}

        {!reports.isLoading && !reports.error && reports.data?.length === 0 && (
          <EmptyState
            title="No reports yet"
            description="Your lesson problem reports will appear here."
          />
        )}

        <div className="space-y-4">
          {reports.data?.map((report) => {
            return (
              <article
                key={report.id}
                className="min-w-0 overflow-hidden rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm dark:bg-amber-950/10"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-gold-deep">
                      Reported lesson
                    </p>
                    <h2 className="mt-1 break-words text-base font-extrabold">
                      {report.lesson_title || "Lesson"}
                    </h2>
                  </div>

                  <span className="shrink-0 rounded-full bg-gold/15 px-3 py-1 text-xs font-bold text-gold-deep">
                    {report.status || "Open"}
                  </span>
                </div>

                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 dark:bg-rose-950/20">
                  <p className="text-xs font-bold text-muted-foreground">
                    PROBLEM
                  </p>
                  <p className="mt-1 break-words text-sm font-semibold">
                    {report.reason}
                  </p>

                  {report.details && (
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                      {report.details}
                    </p>
                  )}
                </div>

                <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  Submitted: {dateText(report.created_at)}
                </p>

                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:bg-emerald-950/20">
                  <p className="text-sm font-extrabold text-emerald-800 dark:text-emerald-200">
                    Solution
                  </p>

                  {report.ai_reply && !isGenericReply(report.ai_reply) ? (
                    <>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">
                        {report.ai_reply}
                      </p>
                      {report.ai_replied_at && (
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          Replied: {dateText(report.ai_replied_at)}
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <p className="text-sm text-muted-foreground">
                        {retryingId === report.id ? "Solution is being prepared…" : retryError || "Solution is not available yet."}
                      </p>
                      {retryingId !== report.id && (
                        <Button size="sm" variant="outline" disabled={!!retryingId} onClick={() => void retryAi(report.id)}>Generate solution</Button>
                      )}
                    </div>
                  )}
                </div>

                {report.status === "resolved" && (
                  <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-success">
                    <CheckCircle2 className="h-4 w-4" />
                    Report resolved
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </StudentShell>
  );
}
