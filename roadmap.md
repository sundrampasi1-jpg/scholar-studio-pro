# JK Academy — current request

## Scope
- [ ] Add an admin AI video generator using only already-configured Gemini/API credentials; do not add a paid provider.
- [ ] Keep generated content unpublished in its selected lesson until admin approval.
- [ ] Make Report Problem submission action consistently visible and usable above student bottom navigation.
- [ ] Resolve the AI PDF open failure only if possible without changing the protected PDF viewer or PDF generation code; otherwise report the blocker.
- [ ] Verify available tests and current preview/build diagnostics; do not publish.

## Protection
- Do not modify `src/lib/video-to-pdf.functions.ts`, AI PDF generation logic, or `src/components/PdfViewer.tsx`.
- Leave login, database, courses, and unrelated features unchanged.

## Blockers
- The AI PDF loading/error UI is emitted by the protected PDF viewer; its fix may require permission to change that file.
- The user is choosing whether the generator should produce narrated slide/diagram lessons or AI-generated video clips.
