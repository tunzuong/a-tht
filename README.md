# Bạn đồng hành học đường

Single-deployment Next.js app that contains both the frontend UI and backend API routes.

## Scripts

```bash
npm install
npm run dev
npm run build
npm run start
```

## API routes

- `GET /api/health`
- `GET /api/roles`
- `POST /api/chat`
- `GET /api/sessions/:sessionId/messages`

## Required environment variables

Create `.env.local` for local development or set the same variables in Vercel:

- `GEMINI_API_KEY` or `GEMINI_API_KEY_1`
- `GEMINI_API_KEY_2` (optional fallback key)
- `GEMINI_MODEL` (optional, default `gemini-2.5-flash`)
- `GEMINI_THINKING_BUDGET` (optional, default `0`)
- `HELP_NOW_CONTACT_TEXT` (optional custom emergency guidance)
- `NEXT_PUBLIC_API_BASE_URL` (optional; leave empty for same-domain API)

## Safety filter

```bash
npm run test:safety
```

The safety layer distinguishes informational discussion from distress and high-risk suicide, self-harm, violence, or overdose signals. High-risk messages bypass the AI model and return a fixed help-now response. The UI displays click-to-call contacts for 111, 113, 114, and 115.

See `SAFETY_FILTER_VI.md` for the Vietnamese rule specification and test matrix.

## Notes

- The frontend includes a responsive, animated student-support chat interface with grouped quick prompts, status colors, a mascot, distinct message bubbles, emergency contact actions, and reduced-motion support.
- Session storage is still in-memory, so history is not durable across cold starts or new server instances.
