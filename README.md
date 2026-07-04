# DK Admin — Plataforma E-commerce SaaS Multi-Tenant

Plataforma de e-commerce **multiempresa (multi-tenant)**, escalável e preparada para produção, construída como **microsserviços**. Sem módulo de faturamento nesta fase — o foco é a arquitetura completa.

> Documentação de arquitetura detalhada em [`docs/`](./docs/README.md).

## Stack

| Camada | Tecnologias |
|--------|-------------|
| Backend | Bun · TypeScript · ElysiaJS · Drizzle ORM · SQLite (portável para MySQL) |
| Frontend | React 19 · React Router · TailwindCSS · shadcn-style UI · TanStack Query · React Hook Form · Zod |
| Segurança | JWT + Refresh rotativo (detecção de reuso) · Argon2id · RBAC · Zod · Rate limit · Helmet · CORS · Auditoria · Idempotência |

## Arquitetura (microsserviços)

```
Frontend (5173)  →  API Gateway (4000)  →  Platform API (4001)   → platform.sqlite
                       (auth, proxy,     ↘  Commercial API (4002) → commercial.sqlite
                        rate limit,          (CNPJ, licença,
                        RBAC, logs)           assentos, plano, features)
                     gateway.sqlite
```

- **Gateway** — autenticação (login/refresh/logout), validação de token, proxy, rate limit, RBAC grosso, headers de segurança, logs. Emite tokens de serviço internos para os microsserviços.
- **Platform API** — todo o domínio (empresas, usuários, RBAC, catálogo, estoque, pedidos, clientes, cupons, fretes, configurações, arquivos, auditoria). Isolamento por `companyId` em toda query.
- **Commercial API** — elegibilidade: validação de CNPJ, licença, assentos (nº usuários), status da empresa, plano e recursos liberados.

Cada serviço tem **banco próprio**. Pacotes compartilhados em `packages/` (`contracts`, `auth`, `db-core`, `config`, `errors`, `logger`, `service-kit`).

## Pré-requisitos

- [Bun](https://bun.sh) ≥ 1.3
- Node 20+ (usado apenas pelo `drizzle-kit` para gerar migrations)

## Setup

```bash
# 1. copie o arquivo de ambiente
cp .env.example .env

# 2. instale dependências, aplique migrations e popule os bancos
bun install
bun run db:migrate
bun run db:seed
```

> As migrations SQL já estão versionadas em `apps/*/drizzle`. Se alterar um schema, rode `bun run db:generate` antes de `db:migrate`.

## Executando

```bash
# sobe os 4 serviços juntos (commercial, platform, gateway, web)
bun run dev
```

Ou individualmente:

```bash
bun run dev:commercial   # :4002
bun run dev:platform     # :4001
bun run dev:gateway      # :4000
bun run dev:web          # :5173
```

Acesse **http://localhost:5173**.

## Credenciais de demonstração

| Perfil | E-mail | Senha |
|--------|--------|-------|
| Company Admin (empresa demo) | `admin@demo.com` | `Admin@123` |
| Platform Admin (super) | `super@platform.com` | `Super@123` |

Dados semeados: empresa "Loja Demo", 1 cliente, 1 produto (SKU `DEMO-001`) com estoque, depósito padrão, plano Pro com licença ativa.

## Estrutura

```
apps/
  gateway/        # API Gateway (Elysia)
  platform-api/   # API Plataforma (Elysia + Drizzle)
  commercial-api/ # API Comercial (Elysia + Drizzle)
  web/            # Frontend React 19 (Vite)
packages/
  contracts/      # Schemas Zod + permissões + roles compartilhados
  auth/           # JWT, Argon2, HMAC, RBAC, UUID v7
  db-core/        # Colunas base portáveis (Drizzle)
  service-kit/    # Plugins Elysia (erro, auth interna, RBAC)
  config/ errors/ logger/
docs/             # Documentação de arquitetura (9 seções)
```

## Segurança implementada

- **Autenticação:** JWT de acesso (curto) + refresh token opaco em cookie `httpOnly` com **rotação e detecção de reuso** (revoga a família em caso de roubo).
- **Senhas:** Argon2id (via `Bun.password`).
- **RBAC:** permissões `resource:action`, roles de sistema e customizadas, checagem grossa no gateway + fina nos serviços. Invalidação por `tokenVersion`.
- **Multi-tenant:** todo repositório filtra `company_id`; nenhuma empresa acessa dados de outra.
- **Comunicação interna:** microsserviços só aceitam tokens de serviço assinados pelo gateway; endpoints `/internal/*` são bloqueados externamente.
- **Idempotência:** header `Idempotency-Key` em operações críticas (ex.: criação de pedido).
- **Uploads:** validação de MIME por *magic bytes*, limite de tamanho, nomes randômicos, storage isolado por empresa.
- **Rate limit, Helmet-like headers, CORS configurável, auditoria append-only.**

## Portabilidade SQLite → MySQL

Nenhum recurso exclusivo do SQLite: UUID v7 em `TEXT`/`CHAR(36)`, timestamps em epoch-ms (inteiro), dinheiro em centavos (inteiro), booleanos `0/1`, JSON validado na aplicação. Trocar de banco afeta apenas a camada de infraestrutura (`db/client.ts` + dialeto do Drizzle).

## Notas de produção (próximos passos)

- Trocar HS256 por RS256 (par de chaves) para rotação de chaves de JWT.
- Redis para sessões, rate limit e cache de elegibilidade.
- Fila real (BullMQ/Kafka) substituindo o outbox in-process.
- Object storage (S3/R2) + antivírus para uploads.
- Habilitar verificação HMAC de corpo nos serviços internos (assinador já disponível em `@dk/auth`).
