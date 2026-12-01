# Site for Russian equestrian

## Public API configuration

`NEXT_PUBLIC_API_BASE_URL` must be an absolute backend API URL, including the
`/api` prefix (for example, `https://api.aleksandrova-dacha.ru/api`). Browser
Public GET requests are sent directly to this URL;
the Next.js application does not proxy API traffic.

`NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY` identifies the public site tenant and is
embedded at build time because the callback form runs in the browser. It is a
non-secret identity hint sent as `X-Equestrian-Service-Key`. If it is missing,
the header is omitted and backend returns a CORS-readable `401`; there is no
hidden environment-specific fallback. The callback request is anonymous:
the browser does not send CMS cookies, `Authorization`, or CMS-only API calls.

For local development use an absolute URL as well:

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:8001/api
NEXT_PUBLIC_CALLBACK_API_BASE_URL=http://localhost:8091/api
NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY=default-equestrian
```

## Callback API (RF)

`NEXT_PUBLIC_CALLBACK_API_BASE_URL` is a **separate absolute HTTP(S) URL** of
callback-service public listener, normally including `/api` (added if omitted).
Relative URLs, credentials in URLs, query and fragment are rejected. Empty or
invalid configuration fails safely in the form, preserving input; there is no
fallback to the main API, Next.js proxy, SSR or server action.

The form sends anonymous `POST /api/callback_requests` directly with
`credentials: omit`, `cache: no-store`, no Authorization/Cookie, no redirects,
and a 10-second timeout. This is a Public Write exception using only the public
`X-Equestrian-Service-Key` selector. Missing/invalid selector returns `401`,
invalid input `422`, accepted request `201`; the form retains input on errors.
Do not provide private peer/notify keys to the site.

Next.js embeds public configuration at **build time**. Dockerfile and local
Compose pass the callback URL as build argument and runtime environment; rebuild
the image after changing it (runtime environment alone cannot change the browser
bundle). No `SITE_API_PROXY_TARGET` or callback rewrite is needed.

### GitHub Actions production builds

Configure the **GitHub repository Actions Variable**
`NEXT_PUBLIC_CALLBACK_API_BASE_URL` with the agreed public RF callback API URL
(or an environment Variable if the job is explicitly bound to that environment).
The current workflow has no environment binding, so use the repository Variable.
This is a public URL embedded in browser assets, **not** a private key or Secret.
The workflow validates it immediately after checkout, uses it for the native build,
and passes `${{ vars.NEXT_PUBLIC_CALLBACK_API_BASE_URL }}` as a Docker build arg.
Docker also checks the same resolver contract before installing dependencies.
Missing/invalid values stop production CI/image builds without printing the value.
Existing main API and public selector GitHub Secrets are unchanged.

`.env.example` only documents local setup; it is **not** the production config
source. Set the GitHub Variable before running CI, then build and deploy a **new
image** after every URL change. Setting only runtime env cannot update existing
browser bundles. Local `npm run dev`, autonomous tests and the form still fail
safely with no callback URL; they do not require production credentials.
Never put private peer/notify keys in Variables passed to `NEXT_PUBLIC_*` or build
args. No real production URL has been supplied or configured by this fix.

Leave the callback URL empty for local development, and do not enable production
intake, until INF/QG verifies RF public listener, tenant
selector provisioning, CORS POST/OPTIONS (Content-Type and selector header),
public TLS/ingress/privacy controls and paired notify flow. Example loopback URL
above is for synthetic local checks only, not a production endpoint. Never enable
real-user intake solely because unit/browser synthetic tests pass.

## Observability

Public consumer использует `@sentry/nextjs` для client/server/edge ошибок.
Sentry выключен по умолчанию; browser-конфигурация встраивается при сборке.
Переменные, sanitization, тестирование и rollback описаны в
[`docs/operations/observability.md`](../../docs/operations/observability.md).

## Structure
```text
/
│
├── about
│   ├── contacts
│   ├── zoo
│   ├── history
│   ├── team
│   └── gallery
│
├── horse_riding
│   ├── adults
│   └── children
│
├── horse_walking
│
├── photosession
│   ├── examples
│   └── preparing
│
├── service
│   ├── rental
│   └── breeding
│
└── blog
```
