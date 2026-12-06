import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Circle,
  Copy,
  PlayCircle,
  FileText,
  Lock,
  ShieldCheck,
  X,
  BadgeCheck,
  Smartphone,
} from "lucide-react";
import { StudentShell } from "@/components/StudentShell";
import { EmptyState, ErrorState, LoadingState } from "@/components/DataStates";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useBranding } from "@/lib/branding";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { fetchCourseProgress } from "@/lib/queries";
import { uploadMedia } from "@/lib/upload";
import { submitManualUpiPayment } from "@/lib/manual-payments.functions";

export const Route = createFileRoute("/_authenticated/courses/$courseId")({
  head: () => ({
    meta: [
      { title: "Course — JK Academy" },
      { name: "description", content: "Course content, lessons and progress." },
      { property: "og:title", content: "Course — JK Academy" },
      { property: "og:description", content: "Course content, lessons and progress." },
    ],
  }),
  component: CourseDetail,
});

type CheckoutState = "closed" | "open" | "submitted" | "unconfigured";

/** Renders the UPI ID as a QR code on screen so students can scan it with any UPI app. */
function UpiQr({ upiId, payeeName, amount, note }: { upiId: string; payeeName: string; amount: number; note: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    (async () => {
      try {
        const QR = await import("qrcode");
        const uri =
          `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}` +
          `&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
        await QR.toCanvas(canvasRef.current, uri, { width: 224, margin: 1 });
        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setReady(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [upiId, payeeName, amount, note]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="rounded-2xl bg-white p-3 shadow-[0_2px_16px_rgba(0,0,0,0.08)] ring-1 ring-black/5">
        <canvas ref={canvasRef} aria-label="UPI payment QR code" />
      </div>
      {!ready && <p className="text-xs text-muted-foreground">Generating secure QR code…</p>}
    </div>
  );
}

function CourseDetail() {
  const { courseId } = Route.useParams();
  const { user } = useAuth();
  const { instituteName, upiId } = useBranding();
  const queryClient = useQueryClient();
  const [checkoutState, setCheckoutState] = useState<CheckoutState>("closed");
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const course = useQuery({
    queryKey: ["course", courseId],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses").select("*").eq("id", courseId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const structure = useQuery({
    queryKey: ["course-structure", courseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subjects")
        .select(
          "id, name, position, chapters(id, name, position, lessons(id, title, position, is_published, video_url, pdf_url, duration_minutes))",
        )
        .eq("course_id", courseId)
        .order("position");
      if (error) throw error;
      return data;
    },
    retry: 2,
    refetchOnReconnect: true,
    refetchOnWindowFocus: true,
  });

  const enrollment = useQuery({
    queryKey: ["enrollment", courseId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("*, batches(end_date, name)")
        .eq("user_id", user!.id)
        .eq("course_id", courseId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    retry: 2,
    refetchOnReconnect: true,
    refetchOnWindowFocus: true,
  });

  const progress = useQuery({
    queryKey: ["progress", courseId, user?.id],
    enabled: !!user && !!enrollment.data,
    queryFn: () => fetchCourseProgress(user!.id, courseId),
  });

  const completedIds = useQuery({
    queryKey: ["completed-lessons", courseId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("lesson_progress")
        .select("lesson_id, completed")
        .eq("user_id", user!.id)
        .eq("course_id", courseId);
      return (data ?? []).filter((r) => r.completed).map((r) => r.lesson_id);
    },
  });

  const enrol = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("enrollments")
        .insert({ user_id: user!.id, course_id: courseId });
      if (error) throw error;
      await supabase.from("notifications").insert({
        user_id: user!.id,
        title: `Enrolled in ${course.data?.title}`,
        body: "You now have access to all lessons in this course.",
        type: "enrollment",
      });
    },
    onSuccess: () => {
      toast.success("You're enrolled!");
      queryClient.invalidateQueries({ queryKey: ["enrollment", courseId] });
      queryClient.invalidateQueries({ queryKey: ["enrollments"] });
      queryClient.invalidateQueries({ queryKey: ["my-course-ids"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const submitPayment = useServerFn(submitManualUpiPayment);

  function copyUpi() {
    if (!upiId) return;
    navigator.clipboard
      .writeText(upiId)
      .then(() => toast.success("UPI ID copied"))
      .catch(() => toast.error("Could not copy. Please note it down: " + upiId));
  }

  async function submitProof() {
    if (!upiId) return;
    if (!screenshot) {
      toast.error("Please upload your payment screenshot first.");
      return;
    }
    setSubmitting(true);
    try {
      const url = await uploadMedia(screenshot, `payment-screenshots/${user!.id}`);
      await submitPayment({ data: { courseId, screenshotUrl: url, upiId } });
      setCheckoutState("submitted");
      setScreenshot(null);
      toast.success("Payment submitted — we'll verify it shortly.");
      queryClient.invalidateQueries({ queryKey: ["my-payments"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (course.isLoading) {
    return (
      <StudentShell>
        <LoadingState />
      </StudentShell>
    );
  }
  if (course.error) {
    return (
      <StudentShell>
        <ErrorState error={course.error} onRetry={() => course.refetch()} />
      </StudentShell>
    );
  }
  if (!course.data) {
    return (
      <StudentShell>
        <EmptyState title="Course not found" />
      </StudentShell>
    );
  }

  const c = course.data;
  const isFree = c.is_free || Number(c.price) === 0;
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const batchEndDate = enrollment.data?.batches?.end_date;
  const isExpired = (!!enrollment.data?.expires_at && new Date(enrollment.data.expires_at) <= now) || (!!batchEndDate && batchEndDate < today);
  const isEnrolled = !!enrollment.data && enrollment.data.status === "active" && !isExpired && (isFree || (!!enrollment.data.expires_at && new Date(enrollment.data.expires_at) > now));
  const price = Number(c.price);

  return (
    <StudentShell title={c.title} subtitle={c.description ?? undefined}>
      <div className="grid gap-6 lg:grid-cols-3">
        {isExpired && <div className="lg:col-span-3 rounded-xl border-2 border-red-700 bg-red-50 px-4 py-3 text-sm font-extrabold text-red-800">BATCH EXPIRED · COURSE CONTENT ACCESS BLOCKED</div>}
        <div className="lg:col-span-2">
          {enrollment.isLoading || structure.isLoading ? (
            <LoadingState />
          ) : structure.error || enrollment.error ? (
            <ErrorState
              error={structure.error ?? enrollment.error}
              onRetry={() => {
                void Promise.all([structure.refetch(), enrollment.refetch()]);
              }}
            />
          ) : isExpired ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-800">Your batch has expired. Lessons, notes, tests and class materials are locked.</div>
          ) : (structure.data ?? []).length === 0 ? (
            <EmptyState title="Content coming soon" description="No subjects have been added yet." />
          ) : (
            <Accordion type="multiple" className="surface-card divide-y overflow-hidden rounded-2xl border px-4">
              {(structure.data ?? []).map((subject) => (
                <AccordionItem key={subject.id} value={subject.id} className="border-b-0">
                  <AccordionTrigger className="py-4 text-left font-bold text-[#263D33] hover:no-underline">
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D9E5D8] text-lg">📚</span>
                      <span className="min-w-0"><span className="block">{subject.name}</span><span className="mt-0.5 block text-xs font-medium text-muted-foreground">{(subject.chapters ?? []).length} topics</span></span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4">
                    {(subject.chapters ?? []).length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#D7C49A] bg-[#F5F3EE] p-4 text-sm text-[#73776E]">Topics are not added yet.</div>
                    ) : (
                      <div className="space-y-3">
                        {[...(subject.chapters ?? [])].sort((a, b) => a.position - b.position).map((topic, topicIndex) => {
                          const lessons = [...(topic.lessons ?? [])].filter((lesson) => lesson.is_published).sort((a, b) => a.position - b.position);
                          return (
                            <section key={topic.id} className="overflow-hidden rounded-xl border border-[#E7D6A9] bg-white">
                              <div className="flex items-start gap-3 bg-[#F5F3EE] px-3 py-3">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E7D6A9] text-xs font-extrabold text-[#263D33]">{topicIndex + 1}</span>
                                <div className="min-w-0 flex-1"><h3 className="font-bold text-[#263D33]">{topic.name}</h3><p className="mt-0.5 text-xs text-[#73776E]">{lessons.length ? lessons.length + " lessons" : "Lessons will appear here"}</p></div>
                              </div>
                              <div className="space-y-2 p-3">
                                {lessons.length === 0 ? (
                                  <div className="rounded-lg border border-dashed border-[#D8D8D8] bg-[#FAFAF8] px-3 py-3 text-sm text-[#73776E]"><p className="font-semibold">Video is not uploaded yet</p><p className="mt-1 text-xs">PDF is not uploaded yet</p></div>
                                ) : lessons.map((lesson, lessonIndex) => {
                                  const done = completedIds.data?.includes(lesson.id);
                                  return (
                                    <Link key={lesson.id} to="/lesson/$lessonId" params={{ lessonId: lesson.id }} className="block rounded-xl border border-[#E5E7EB] bg-white p-3 transition-colors hover:border-[#BB8428] hover:bg-[#FFFCF5]">
                                      <div className="flex items-center gap-2"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F3EE] text-xs font-bold text-[#8A642D]">{String(lessonIndex + 1).padStart(2, "0")}</span><span className="min-w-0 flex-1 text-sm font-semibold text-[#263D33]">{lesson.title}</span>{done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <PlayCircle className="h-4 w-4 shrink-0 text-[#BB8428]" />}</div>
                                      <div className="ml-9 mt-2 flex flex-wrap gap-2">
                                        {lesson.video_url ? <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF3EA] px-2.5 py-1 text-[11px] font-semibold text-[#28623B]"><PlayCircle className="h-3 w-3" /> Video available</span> : <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800"><PlayCircle className="h-3 w-3" /> Video is not uploaded yet</span>}
                                        {lesson.pdf_url ? <span className="inline-flex items-center gap-1 rounded-full bg-[#FCEFEA] px-2.5 py-1 text-[11px] font-semibold text-[#9A442B]"><FileText className="h-3 w-3" /> Lesson PDF available</span> : <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-600"><FileText className="h-3 w-3" /> PDF is not uploaded yet</span>}
                                      </div>
                                      <p className="ml-9 mt-2 text-[11px] font-semibold text-[#8A642D]">Open lesson, video &amp; its PDF <span aria-hidden="true">→</span></p>
                                    </Link>
                                  );
                                })}
                              </div>
                            </section>
                          );
                        })}
                      </div>
                    )}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </div>

        <aside className="space-y-4">
          {isEnrolled ? (
            <div className="surface-card p-4">
              <p className="text-sm font-medium">Your progress</p>
              {isExpired && <div className="mt-2 inline-flex rounded-lg bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white">BATCH EXPIRED</div>}
              {enrollment.data?.expires_at && <div className="mt-2 inline-flex rounded-lg border-2 border-[#263238] bg-white px-3 py-1.5 text-xs font-extrabold text-black">BATCH EXPIRY: {new Date(enrollment.data.expires_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</div>}
              <Progress value={progress.data?.percent ?? 0} className="mt-3" />
              <p className="mt-2 text-xs text-muted-foreground">
                {progress.data?.completed ?? 0} of {progress.data?.total ?? 0} lessons completed
              </p>
              {progress.data?.lastLessonId && (
                <Button asChild className="mt-4 w-full">
                  <Link to="/lesson/$lessonId" params={{ lessonId: progress.data.lastLessonId }}>
                    Continue learning
                  </Link>
                </Button>
              )}
            </div>
          ) : checkoutState === "open" && upiId ? (
            <div className="overflow-hidden rounded-2xl border shadow-lg">
              {/* Branded header — trustworthy, bank-grade look */}
              <div className="relative bg-gradient-to-br from-[#174EA6] via-[#1A73E8] to-[#0F9D58] px-4 py-4 text-white">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold leading-tight">Secure UPI Payment</p>
                      <p className="text-[11px] text-white/80 leading-tight">256-bit encrypted checkout</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Close payment panel"
                    className="h-7 w-7 text-white hover:bg-white/15 hover:text-white"
                    onClick={() => setCheckoutState("closed")}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <div className="mt-4 flex items-end justify-between">
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-white/75">Amount payable</p>
                    <p className="text-2xl font-bold">₹{price.toFixed(0)}</p>
                  </div>
                  <p className="max-w-[55%] truncate text-right text-xs text-white/85">{c.title}</p>
                </div>
              </div>

              <div className="space-y-4 bg-card p-4">
                {/* Step 1 — scan */}
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                      1
                    </span>
                    <p className="text-sm font-semibold">Scan &amp; pay with any UPI app</p>
                  </div>
                  <div className="flex flex-col items-center gap-3 rounded-xl border bg-muted/30 p-4">
                    <UpiQr upiId={upiId} payeeName={instituteName} amount={price} note={c.title} />
                    <div className="flex items-center gap-3 text-muted-foreground">
                      <Smartphone className="h-4 w-4" />
                      <p className="text-[11px]">Google Pay · PhonePe · Paytm · BHIM</p>
                    </div>
                  </div>
                </div>

                {/* Divider */}
                <div className="flex items-center gap-2">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-[11px] font-medium uppercase text-muted-foreground">or pay manually</span>
                  <div className="h-px flex-1 bg-border" />
                </div>

                {/* UPI ID copy */}
                <div className="flex items-center gap-2 rounded-xl border bg-muted/30 p-2.5">
                  <span className="min-w-0 flex-1 truncate px-1 font-mono text-sm font-semibold">{upiId}</span>
                  <Button variant="outline" size="sm" onClick={copyUpi}>
                    <Copy className="mr-1 h-3.5 w-3.5" /> Copy
                  </Button>
                </div>

                {/* Step 2 — proof */}
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                      2
                    </span>
                    <p className="text-sm font-semibold">Upload payment screenshot</p>
                  </div>
                  <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border bg-muted/20 p-4 text-center transition-colors hover:border-primary/50 hover:bg-muted/40">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setScreenshot(e.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                    <FileText className="h-5 w-5 text-muted-foreground" />
                    <span className="text-xs font-medium text-foreground">
                      {screenshot ? screenshot.name : "Tap to upload screenshot"}
                    </span>
                    {!screenshot && <span className="text-[11px] text-muted-foreground">PNG or JPG</span>}
                  </label>
                </div>

                <Button className="h-11 w-full text-sm font-semibold" onClick={submitProof} disabled={submitting || !screenshot}>
                  <ShieldCheck className="mr-2 h-4 w-4" />
                  {submitting ? "Submitting…" : "I have paid — submit proof"}
                </Button>

                <div className="flex items-start gap-2 rounded-lg bg-muted/30 p-2.5">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    After you submit, the institute verifies your payment and unlocks the course automatically.
                    You'll get a notification once approved.
                  </p>
                </div>
              </div>
            </div>
          ) : checkoutState === "submitted" ? (
            <div className="surface-card space-y-2 p-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
              <p className="font-semibold">Payment submitted</p>
              <p className="text-sm text-muted-foreground">
                We're checking your payment screenshot. Once approved, this course unlocks automatically and
                you'll get a notification.
              </p>
              <Link to="/payments" className="inline-block text-sm font-medium text-primary underline">
                View my payments
              </Link>
            </div>
          ) : (
            <div className="surface-card p-4">
              <p className="text-2xl font-semibold text-primary">{isFree ? "Free" : `₹${price.toFixed(0)}`}</p>
              {isFree ? (
                <Button
                  className="mt-4 w-full"
                  onClick={() => enrol.mutate()}
                  disabled={enrol.isPending}
                >
                  Enrol for free
                </Button>
              ) : checkoutState === "unconfigured" ? (
                <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
                  <p className="font-semibold">Online payment is being set up</p>
                  <p className="mt-1 text-muted-foreground">
                    The institute hasn't added its UPI ID yet. Please try again later or contact us at
                    95695 51576.
                  </p>
                  <Link to="/payments" className="mt-2 inline-block font-medium text-primary">
                    View my payments
                  </Link>
                </div>
              ) : (
                <>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-success" />
                    Secure UPI checkout
                  </div>
                  <Button
                    className="mt-4 w-full"
                    onClick={() => setCheckoutState(upiId ? "open" : "unconfigured")}
                  >
                    Buy Now
                  </Button>
                </>
              )}
            </div>
          )}

          <div className="surface-card p-4 text-sm">
            <p className="font-medium">Need help?</p>
            <p className="mt-1 text-muted-foreground">
              Ask a doubt or contact the institute directly.
            </p>
            <div className="mt-3 flex gap-2">
              <Button asChild size="sm" variant="outline">
                <Link to="/doubts">Ask a doubt</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/help">Contact</Link>
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </StudentShell>
  );
         }
