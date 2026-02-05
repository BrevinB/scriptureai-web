# CLAUDE.md - ScriptureAI Web

## Project Overview

ScriptureAI Web is an AI-powered Bible study companion built with Next.js 14. It provides chat, devotionals, prayer journaling, verse studies, and learning journeys. The web app syncs with a companion iOS app via Apple CloudKit and uses RevenueCat for cross-platform subscription management.

## Tech Stack

- **Framework:** Next.js 14 (App Router) with React 18 and TypeScript 5
- **Styling:** Tailwind CSS 3.4 with CSS variables (HSL), class-based dark mode
- **UI Components:** shadcn/ui (new-york style) with Radix UI primitives, Lucide icons
- **State Management:** Zustand 5 (with persist middleware)
- **Data Fetching:** TanStack React Query 5
- **AI:** OpenAI SDK (chat streaming)
- **Backend Services:** Apple CloudKit (REST API), RevenueCat (subscriptions)
- **Auth:** Apple Sign In (JWT-based)
- **Validation:** Zod 4
- **PWA:** next-pwa with service worker caching
- **Deployment:** AWS Amplify

## Commands

```bash
npm run dev      # Start dev server at http://localhost:3000
npm run build    # Production build
npm run start    # Start production server
npm run lint     # Run ESLint (next/core-web-vitals + next/typescript)
./dev.sh         # Start dev server + Cloudflare tunnel (for iOS testing)
```

There is no test framework configured. No unit/integration test commands exist.

## Project Structure

```
src/
├── app/                      # Next.js App Router
│   ├── (auth)/signin/        # Sign-in page
│   ├── (main)/               # Protected routes (auth guard in layout)
│   │   ├── chat/[id]/        # Chat conversations
│   │   ├── devotionals/[id]/ # Devotionals
│   │   ├── journeys/         # Learning journeys (WIP - hidden in UI)
│   │   ├── prayer/[id]/      # Prayer requests
│   │   ├── study/            # Bible study tools
│   │   ├── verse/            # Verse of the day
│   │   └── settings/         # User settings
│   ├── api/                  # API routes (server-side)
│   │   ├── auth/apple/       # Apple Sign In callback
│   │   ├── chat/             # create, stream, title
│   │   ├── devotional/       # generate
│   │   ├── prayer/           # scriptures
│   │   └── study/            # context, original-language, related-verses, word
│   ├── layout.tsx            # Root layout
│   └── page.tsx              # Home (redirects to /chat)
├── components/
│   ├── ui/                   # shadcn/ui components (do not edit directly)
│   ├── chat/                 # Chat-specific components
│   ├── devotional/           # Devotional-specific components
│   ├── prayer/               # Prayer-specific components
│   ├── subscription/         # Paywall UI
│   └── providers.tsx         # React Query + theme providers
├── hooks/                    # Custom React hooks (useChat, usePrayer, etc.)
├── lib/
│   ├── api-client.ts         # Authenticated fetch wrapper
│   ├── query-client.ts       # React Query configuration
│   ├── utils.ts              # cn() utility (clsx + tailwind-merge)
│   ├── cloudkit/             # CloudKit REST client + query functions
│   ├── revenuecat/           # RevenueCat client integration
│   └── server/               # Server-only utilities
│       ├── api-protection.ts # Route auth/subscription guards
│       ├── auth.ts           # JWT verification
│       ├── rate-limiter.ts   # IP-based rate limiting
│       ├── validation.ts     # Zod schemas for all API inputs
│       ├── usage-limits.ts   # Free tier enforcement
│       ├── error-handler.ts  # Standardized API error responses
│       └── audit-logger.ts   # Security event logging
├── stores/                   # Zustand stores
│   ├── authStore.ts          # Auth state (Apple Sign In, CloudKit tokens)
│   ├── subscriptionStore.ts  # Subscription state, feature flags, free tier limits
│   └── settingsStore.ts      # Theme, Bible translation, denomination prefs
├── types/
│   └── models.ts             # All TypeScript interfaces (mirrors iOS SwiftData)
└── middleware.ts              # CSP headers, rate limiting for API routes
```

## Key Architecture Patterns

### Authentication Flow
1. Apple Sign In SDK -> `/api/auth/apple/callback` -> JWT created
2. JWT + CloudKit tokens stored in localStorage via Zustand persist
3. All API calls include auth headers via `api-client.ts`
4. Server routes validate JWT in `protectRoute()` before processing

### API Route Protection Pipeline
Every API route follows: `protectRoute()` -> auth check -> subscription check -> usage limit check -> Zod validation -> handler logic -> standardized error response

### State Management
- **Zustand stores** for client state (auth, subscription, settings) with localStorage persistence
- **React Query** for server state (chats, devotionals, prayers, verses) with 30s stale time

### CloudKit Integration
- Uses REST API (`lib/cloudkit/rest-client.ts`), not the CloudKit JS SDK, to avoid CORS/421 errors
- Private database for user data, public database for shared content
- Query functions organized by domain in `lib/cloudkit/queries/`

### Cross-Platform Sync
- CloudKit container: `iCloud.co.brevinb.ScriptureAI`
- TypeScript types in `types/models.ts` mirror iOS SwiftData models
- CloudKit user IDs (prefixed with `_`) are the canonical user identifier
- RevenueCat handles subscription parity between iOS and web

### Free Tier Limits
Defined in `subscriptionStore.ts`: 7 saved chats, 20 messages per chat, 7 devotionals. Enforced both client-side (UI gating) and server-side (`usage-limits.ts`).

## Path Aliases

`@/*` maps to `./src/*` (configured in `tsconfig.json`). Always use `@/` imports.

## Environment Variables

Copy `.env.example` to `.env.local`. Required variables:

| Variable | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_CLOUDKIT_API_TOKEN` | Client | CloudKit API access |
| `NEXT_PUBLIC_CLOUDKIT_CONTAINER` | Client | iCloud container ID |
| `NEXT_PUBLIC_CLOUDKIT_ENVIRONMENT` | Client | development / production |
| `NEXT_PUBLIC_APPLE_CLIENT_ID` | Client | Apple Sign In service ID |
| `APPLE_KEY_ID` | Server | Apple auth key ID |
| `APPLE_TEAM_ID` | Server | Apple developer team |
| `APPLE_CLIENT_SECRET` | Server | Apple auth secret |
| `OPENAI_API_KEY` | Server | OpenAI API key |
| `REVENUECAT_API_KEY` | Server | RevenueCat API key |
| `REVENUECAT_PROJECT_ID` | Server | RevenueCat project ID |
| `NEXT_PUBLIC_APP_URL` | Client | Base URL (http://localhost:3000) |

`NEXT_PUBLIC_` prefixed vars are exposed to the browser. Server-only vars are injected at build time via `amplify.yml`.

## Coding Conventions

- **Components:** Functional components with TypeScript. Feature components in named folders (`chat/`, `prayer/`). Shared UI in `components/ui/` (shadcn/ui - avoid editing these directly; use `npx shadcn-ui add` to add new ones).
- **Hooks:** One custom hook per domain (`useChat`, `usePrayer`, etc.) encapsulating React Query queries and mutations.
- **API Routes:** Each route in its own folder with `route.ts`. Always use `protectRoute()`, validate with Zod schemas from `validation.ts`, and return responses via `error-handler.ts`.
- **Styling:** Tailwind utility classes. Use CSS variables from `globals.css` for theme colors (`bg-background`, `text-foreground`, etc.). Dark mode via `class` strategy.
- **Imports:** Use `@/` path alias. Group: external deps, then `@/lib`, then `@/components`, then `@/hooks`, then `@/stores`, then `@/types`.
- **Types:** All shared interfaces in `types/models.ts`. API input types inferred from Zod schemas in `validation.ts`.
- **Error handling:** API routes use `handleApiError()` for consistent JSON responses. Client uses custom error classes (`AuthError`, `SubscriptionError`, `LimitError`).

## Security

- CSP headers and security headers set in `middleware.ts`
- Rate limiting per IP on all `/api/*` routes
- JWT auth validation on protected routes
- Zod validation on all API request bodies
- Audit logging for security events
- Permissions-Policy disables camera, microphone, geolocation, payment
