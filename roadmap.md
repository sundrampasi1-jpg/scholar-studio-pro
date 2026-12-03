# JK Academy — current request

## Scope
- [ ] Add an admin AI video generator using only already-configured Gemini/API credentials; do not add a paid provider.
- [ ] Keep generated content unpublished in its selected lesson until admin approval.
- [x] Make Report Problem submission action consistently visible and usable above student bottom navigation.
- [ ] Resolve the AI PDF open failure only if possible without changing the protected PDF viewer or PDF generation code; otherwise report the blocker.
- [x] Fix current typecheck/build blockers (typecheck and production build pass); do not publish.

## Protection
- Do not modify `src/lib/video-to-pdf.functions.ts`, AI PDF generation logic, or `src/components/PdfViewer.tsx`.
- Leave login, database, courses, and unrelated features unchanged.

## Blockers
- The AI PDF loading/error UI is emitted by the protected PDF viewer; its fix may require permission to change that file.
- AI video generator (Slides + Teacher Voice) is on hold: existing Gemini key cannot reliably produce 10–60 min synchronized narrated video files within free-tier limits without a rendering pipeline; awaiting user decision.
