# 2. Estrutura de Pastas

Organização **monorepo** (um único repositório, workspaces do Bun) — facilita compartilhar tipos, contratos e utilitários entre serviços mantendo cada serviço deployável de forma independente.

```
dk.admin-panel/
├── apps/
│   ├── gateway/            # API Gateway (ElysiaJS)
│   ├── platform-api/       # API Plataforma (ElysiaJS)
│   ├── commercial-api/     # API Comercial (ElysiaJS)
│   └── web/                # Frontend React 19
├── packages/
│   ├── contracts/          # Schemas Zod + tipos compartilhados (DTOs, eventos)
│   ├── auth/               # JWT, Argon2, RBAC helpers (compartilhado backend)
│   ├── db-core/            # Utilitários Drizzle: base columns, tenant helpers, soft delete
│   ├── config/             # Carregamento/validação de env (Zod), constantes
│   ├── logger/             # Logger estruturado + correlação (traceId)
│   └── errors/             # Erros de domínio tipados + mapeamento HTTP
├── docs/                   # Esta documentação
├── docker/                 # Dockerfiles + docker-compose (dev)
├── package.json            # Workspaces
├── bunfig.toml
└── tsconfig.base.json
```

## 2.1 Backend — arquitetura por serviço (Clean Architecture + DDD)

Cada serviço segue as mesmas 4 camadas. As dependências apontam **de fora para dentro** (domínio não conhece infraestrutura).

```
apps/platform-api/
├── src/
│   ├── main.ts                     # Bootstrap Elysia, plugins globais, versionamento
│   ├── app.ts                      # Composição de módulos/rotas
│   │
│   ├── shared/                     # Infra transversal do serviço
│   │   ├── http/                   # Plugins Elysia: auth, tenant, error-handler, idempotency
│   │   ├── middlewares/            # authGuard, rbacGuard, tenantContext, requestLogger
│   │   ├── db/
│   │   │   ├── client.ts           # Instância Drizzle (SQLite hoje / MySQL amanhã)
│   │   │   ├── schema/             # Definições Drizzle por tabela
│   │   │   └── migrations/         # Migrations geradas
│   │   ├── security/               # sanitize, rate-limit local, upload validation
│   │   └── events/                 # Outbox, publisher, handlers
│   │
│   └── modules/                    # UM diretório por bounded context (DDD)
│       ├── companies/
│       │   ├── domain/             # Entidades, value objects, regras puras, interfaces de repo
│       │   │   ├── company.entity.ts
│       │   │   ├── company.repository.ts   # interface (porta)
│       │   │   └── company.errors.ts
│       │   ├── application/         # Casos de uso (orquestração), DTOs
│       │   │   ├── create-company.usecase.ts
│       │   │   └── ...
│       │   ├── infrastructure/      # Implementações (adapters)
│       │   │   ├── company.drizzle-repository.ts
│       │   │   └── company.commercial-gateway.ts   # chama API Comercial
│       │   └── interface/           # Camada HTTP
│       │       ├── company.routes.ts
│       │       ├── company.controller.ts
│       │       └── company.schema.ts   # Zod entrada/saída
│       ├── users/
│       ├── roles/            (perfis + permissões)
│       ├── catalog/          (produtos, categorias, marcas, variações)
│       ├── inventory/        (estoque)
│       ├── orders/
│       ├── customers/
│       ├── coupons/
│       ├── shipping/         (fretes + transportadoras)
│       ├── settings/
│       ├── integrations/
│       ├── files/
│       ├── reports/
│       └── audit/
├── drizzle.config.ts
├── package.json
└── tsconfig.json
```

**Regras de camada:**
- `domain/` — TypeScript puro, sem Elysia, sem Drizzle. Regras de negócio e portas (interfaces).
- `application/` — casos de uso; dependem só de portas do domínio (injeção de dependência).
- `infrastructure/` — adapters concretos (Drizzle, HTTP client, storage).
- `interface/` — rotas Elysia, validação Zod, mapeia HTTP ↔ caso de uso.

Isso garante que trocar **SQLite→MySQL** mexe só em `infrastructure/` e `db/client.ts`; trocar HTTP framework mexe só em `interface/`.

### Gateway (estrutura enxuta)
```
apps/gateway/src/
├── main.ts
├── plugins/            # helmet, cors, csrf, rate-limit, logger
├── auth/               # login, refresh, logout, token service, session store
├── security/           # jwt verify, blacklist, hmac signer
├── proxy/              # roteamento e forward para platform/commercial
├── rbac/               # checagem grossa de permissões por rota
└── db/                 # sessions, refresh_tokens, revoked_tokens, request_logs
```

### Commercial API (mesmas 4 camadas, escopo menor)
```
apps/commercial-api/src/modules/
├── licenses/
├── plans/
├── features/           # recursos liberados por empresa (feature flags)
├── cnpj-validation/
└── company-status/
```

## 2.2 Frontend — organização por *feature*

```
apps/web/src/
├── main.tsx
├── router.tsx                    # React Router (rotas + guards)
├── app/
│   ├── providers/               # QueryClient, Auth, Theme, Tenant
│   └── layouts/                 # AppShell, AuthLayout, DashboardLayout
├── shared/
│   ├── ui/                      # shadcn/ui components
│   ├── components/              # DataTable, PageHeader, FormField, ConfirmDialog...
│   ├── hooks/                   # useAuth, usePermissions, useDebounce...
│   ├── lib/                     # apiClient (fetch + refresh interceptor), utils
│   └── guards/                  # ProtectedRoute, PermissionGate
├── features/                    # UMA pasta por domínio (espelha o backend)
│   ├── auth/
│   │   ├── api/                 # hooks TanStack Query (useLogin, useRefresh)
│   │   ├── components/
│   │   ├── schemas/             # Zod (React Hook Form resolvers)
│   │   └── pages/               # LoginPage, ...
│   ├── dashboard/
│   ├── companies/
│   ├── users/
│   ├── roles/
│   ├── products/
│   ├── categories/
│   ├── brands/
│   ├── inventory/
│   ├── orders/
│   ├── customers/
│   ├── coupons/
│   ├── shipping/
│   ├── settings/
│   ├── integrations/
│   ├── files/
│   ├── reports/
│   └── audit/
└── styles/
```

**Padrão por feature:** `api/` (queries/mutations), `components/`, `schemas/` (Zod), `pages/`. Os schemas Zod de entrada podem ser importados de `packages/contracts` para manter **um único contrato** entre back e front.
