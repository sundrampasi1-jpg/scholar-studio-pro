# JK Academy: AI video generation and scoped fixes

## Goals
- Add an admin-only generator for course, subject and topic, with language, teacher voice, 10–60 minute duration, and locked intro/outro speech.
- Save each generated lesson as unpublished so students cannot see it before admin approval.
- Make the Report Problem send action persistently accessible above mobile navigation.
- Investigate the AI PDF open issue without editing protected code; stop and report if the viewer itself must change.

## Approach
- Reuse the configured Gemini credentials and existing lesson/storage workflow; add no new paid provider.
- Verify the existing Gemini setup can produce the requested voice/video output before exposing a Generate action. Do not claim or save a video if the existing services cannot create it.
- Keep generated work separate from the existing AI PDF generator and retain manual publishing/approval.
- Restructure only the report dialog footer in the lesson page, keeping its existing report submission and backend flow.
- Do not modify `src/lib/video-to-pdf.functions.ts`, AI PDF generation, `src/components/PdfViewer.tsx`, authentication, unrelated screens, or existing data.

## Verification
- Run any existing tests; if none exist, verify report visibility and submission affordance in the running preview.
- Inspect current build/runtime diagnostics after changes and fix only errors in changed scope.
- Do not publish.

## Technical details
- Keep Gemini calls server-side and require the existing authenticated admin check.
- Reuse existing lesson storage and unpublished lesson state when the supported generation format permits; add database changes only if required for a durable generation/approval flow and report any required setup before applying it.
