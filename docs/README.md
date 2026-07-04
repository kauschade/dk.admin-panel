# Plataforma E-commerce SaaS Multi-Tenant — Documentação Técnica

Documento de arquitetura da plataforma. Nesta fase **não há** módulo de faturamento/cobrança/assinatura. O foco é a **arquitetura completa**, preparada para produção, escalável e segura.

## Stack

**Backend:** Bun · TypeScript · ElysiaJS · Drizzle ORM · SQLite (migrável para MySQL)
**Frontend:** React 19 · React Router · TailwindCSS · shadcn/ui · TanStack Query · React Hook Form · Zod

## Princípios de projeto

- **Multi-Tenant por `companyId`** — isolamento total de dados por empresa em toda consulta.
- **Microsserviços** — Gateway, API Plataforma e API Comercial, cada um com banco próprio.
- **Segurança desde o início** — JWT + Refresh Token com rotação, RBAC, Argon2, auditoria, rate limit.
- **Portabilidade de banco** — nada exclusivo de SQLite; modelagem pensada para MySQL.
- **Clean Architecture + DDD** — domínios isolados, dependências apontando para dentro, SOLID.

## Índice

| # | Documento | Conteúdo |
|---|-----------|----------|
| 1 | [Arquitetura Geral](./01-arquitetura-geral.md) | Visão geral, responsabilidades, comunicação, auth, fluxos de login e requisição |
| 2 | [Estrutura de Pastas](./02-estrutura-de-pastas.md) | Organização de cada serviço e do frontend |
| 3 | [Banco de Dados](./03-banco-de-dados.md) | Todas as entidades: finalidade, campos, relacionamentos |
| 4 | [Módulos](./04-modulos.md) | Todos os módulos da plataforma detalhados |
| 5 | [Telas](./05-telas.md) | Cada tela: objetivo, componentes, campos, ações, permissões |
| 6 | [Fluxos](./06-fluxos.md) | Todos os fluxos de negócio ponta a ponta |
| 7 | [Permissões (RBAC)](./07-permissoes.md) | Perfis, permissões e como funcionam |
| 8 | [APIs](./08-apis.md) | Todas as rotas REST: método, endpoint, descrição, permissões |
| 9 | [Melhorias Futuras](./09-melhorias-futuras.md) | Roadmap de funcionalidades para versões futuras |

## Convenções

- **IDs:** UUID v7 (ordenável por tempo, portável entre SQLite/MySQL) armazenado como `TEXT`/`CHAR(36)`.
- **Timestamps:** `created_at`, `updated_at`, `deleted_at` (soft delete) em UTC, tipo inteiro (epoch ms) para portabilidade.
- **Tenant:** toda tabela de negócio carrega `company_id` indexado.
- **Versionamento de API:** prefixo `/api/v1`.
- **Nomenclatura:** `snake_case` no banco, `camelCase` no código, `kebab-case` em rotas de arquivo.
