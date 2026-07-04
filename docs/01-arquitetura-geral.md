# 1. Arquitetura Geral

## 1.1 Visão geral

A plataforma é um **SaaS multiempresa (multi-tenant)** de e-commerce, construída como um conjunto de **microsserviços** independentes, cada um com seu próprio banco de dados. O cliente (frontend React) **nunca** fala diretamente com os serviços de domínio: todo tráfego passa pelo **API Gateway**, que centraliza autenticação, autorização, rate limit, logs e proxy.

```
                        ┌──────────────────────────────┐
                        │        Frontend (React 19)     │
                        │  Admin Panel / Painel Empresa  │
                        └───────────────┬────────────────┘
                                        │ HTTPS (JWT no header)
                                        ▼
                        ┌──────────────────────────────┐
                        │          API GATEWAY           │
                        │  Auth · Proxy · RateLimit ·    │
                        │  Logs · Token · Permissões     │
                        │  (banco: sessions/tokens/logs) │
                        └───────┬───────────────┬────────┘
                                │               │
          service-to-service (JWT interno + HMAC)
                                │               │
              ┌─────────────────▼──┐      ┌─────▼─────────────────┐
              │   API PLATAFORMA    │      │    API COMERCIAL       │
              │  Empresas, Usuários,│◄────►│  CNPJ, Licença,        │
              │  Catálogo, Pedidos, │ valida│ Nº usuários, Plano,   │
              │  Estoque, etc.      │licença│ Empresa ativa,        │
              │  (banco próprio)    │      │  Recursos liberados    │
              └─────────────────────┘      │  (banco próprio)       │
                                           └────────────────────────┘
```

### Por que esta divisão

- **Separação de responsabilidades:** o Gateway trata de *transporte e segurança*; a Plataforma trata de *domínio de e-commerce*; a Comercial trata de *elegibilidade/licenciamento* (a base do futuro faturamento, hoje só validação).
- **Escalabilidade independente:** o serviço de catálogo/pedidos escala diferente do de licenciamento.
- **Blast radius reduzido:** falha ou deploy de um serviço não derruba os demais.
- **Preparado para o futuro módulo financeiro:** a API Comercial já isola tudo que vira cobrança depois.

## 1.2 Responsabilidades de cada API

### API Gateway (BFF + Edge de segurança)
- Terminação de autenticação: valida **access token (JWT)**, resolve `userId`, `companyId`, `roles`, `permissions`.
- **Proxy reverso** para os serviços internos (roteamento por prefixo: `/platform/*`, `/commercial/*`).
- **Rate limit** (global, por IP, por usuário, por empresa e por rota crítica).
- **Autorização de borda:** checagem grossa de permissão (RBAC) antes de encaminhar; a checagem fina fica no serviço.
- **Logs e correlação:** gera `X-Request-Id`/`traceId`, registra latência, status, ator.
- **Helmet, CORS, CSRF** (para fluxos com cookie), sanitização de headers.
- **Emissão/rotação/revogação de tokens** (login, refresh, logout, logout-all).
- **Cache de sessão** e blacklist de tokens revogados.
- **Não contém regra de negócio de domínio.**

### API Plataforma (core do e-commerce)
Responsável por todo o domínio: Empresas, Usuários, Perfis/Permissões, Configurações, Catálogo, Produtos, Categorias, Marcas, Variações, Estoque, Pedidos, Clientes, Cupons, Fretes, Transportadoras, Relatórios, Integrações, Arquivos, Auditoria.
- Aplica **isolamento por `companyId`** em toda query (via camada de repositório).
- Aplica **checagem fina de permissão** por recurso/ação.
- Publica eventos de domínio (pedido criado, estoque baixo, etc.) — inicialmente via fila interna/outbox.
- **Consulta a API Comercial** para validar elegibilidade em operações sensíveis (criar usuário → checar limite de usuários; ativar empresa → checar licença).

### API Comercial (licenciamento/elegibilidade)
Fonte de verdade sobre *o que a empresa pode fazer*:
- Validação de **CNPJ** (formato + dígitos + situação, com cache).
- **Licença** ativa/expirada da empresa.
- **Quantidade de usuários permitidos** por plano.
- **Empresa ativa/suspensa/bloqueada**.
- **Plano** contratado e **recursos liberados** (feature flags por empresa).
- Expõe endpoints internos consumidos pela Plataforma e pelo Gateway (ex.: bloquear login de empresa suspensa).
- **Não faz cobrança** nesta fase — apenas registra e valida.

## 1.3 Comunicação entre serviços

- **Cliente → Gateway:** REST/JSON sobre HTTPS. Access token no header `Authorization: Bearer`. Refresh token em **cookie httpOnly + Secure + SameSite** (mitiga XSS/CSRF).
- **Gateway → Serviços internos:** REST interno em rede privada. Cada request carrega:
  - `Authorization: Bearer <service-jwt>` (JWT curto assinado pelo Gateway, com `sub`, `companyId`, `roles`, `permissions`, `traceId`).
  - `X-Company-Id`, `X-User-Id`, `X-Request-Id` (redundância para auditoria).
  - Assinatura **HMAC** do corpo (`X-Signature`) com segredo compartilhado por par de serviços — garante que só o Gateway chama os internos.
- **Plataforma ↔ Comercial:** REST interno síncrono para validações (com **cache** e *circuit breaker* com fallback seguro — em caso de indisponibilidade, nega operações sensíveis, permite leitura).
- **Eventos assíncronos (evolução):** padrão **Outbox** gravado no banco do serviço + worker que publica em fila (BullMQ/Redis ou fila leve). Nesta fase pode ser um event bus interno em processo; a interface já é desenhada para trocar por fila.
- **Idempotência:** operações críticas aceitam header `Idempotency-Key`; o serviço persiste a chave + resultado e retorna o mesmo resultado em retries.

## 1.4 Autenticação

- **Access Token (JWT):** curta duração (~15 min). Contém `sub` (userId), `companyId`, `roles`, `permissions` (ou um hash + versão para invalidação), `sessionId`, `iat`, `exp`. Assinado com **RS256** (par de chaves; permite rotação sem compartilhar segredo) ou HS256 no início.
- **Refresh Token:** longa duração (~7-30 dias), **opaco** (random 256-bit), armazenado **hasheado** no banco do Gateway, atrelado a `sessionId`, dispositivo e IP. Entregue em cookie httpOnly.
- **Rotação de Refresh Token:** a cada refresh, o token antigo é invalidado e um novo é emitido (*rotating refresh tokens*). **Detecção de reuso:** se um refresh já usado for reapresentado, revoga toda a família de tokens da sessão (possível roubo).
- **Revogação:** logout invalida o refresh; blacklist de access tokens (por `jti`) em cache até expirarem. `tokenVersion` por usuário força invalidação global (troca de senha, mudança de permissões).
- **Senhas:** hash com **Argon2id** (memory-hard), com parâmetros calibrados. Nunca armazenar senha em claro nem em logs.
- **MFA (preparado):** estrutura para TOTP opcional por usuário (fase futura, mas o schema já contempla `mfa_secret`, `mfa_enabled`).

## 1.5 Autorização (RBAC)

Detalhado em [Permissões](./07-permissoes.md). Resumo:
- Modelo **RBAC com permissões por recurso e ação** (`resource:action`, ex.: `product:create`, `order:refund`).
- **Roles** agrupam permissões; usuários recebem uma ou mais roles **dentro de uma empresa**.
- **Escopos:** `platform` (super admin do SaaS, cross-tenant) vs `company` (dentro de uma empresa).
- Dupla checagem: **grossa no Gateway** (a role tem alguma permissão para a rota?) e **fina no serviço** (a ação sobre *este recurso* desta empresa é permitida?).
- Toda query de dados aplica filtro `company_id = :currentCompanyId` — **tenant isolation** independente de RBAC.

## 1.6 Fluxo de login

```
1. Frontend → POST /api/v1/auth/login  { email, password, (mfaCode?) }
2. Gateway valida payload (Zod) e rate limit por IP/email.
3. Gateway → Plataforma: busca usuário por email (+ company).
4. Verifica Argon2(password). Se falhar → incrementa tentativa, log de auditoria, resposta genérica.
5. Gateway → Comercial: empresa ativa? licença válida? Se não → 403 (empresa suspensa).
6. (Se MFA habilitado) valida TOTP.
7. Gateway cria sessão: gera sessionId, access token (JWT ~15min) e refresh token (opaco, hasheado no banco).
8. Refresh vai em cookie httpOnly+Secure+SameSite=Strict; access token no corpo da resposta.
9. Log de auditoria (login OK, IP, device). Retorna { accessToken, user, company, permissions }.
```

## 1.7 Fluxo de requisição autenticada

```
1. Frontend → GET /api/v1/platform/products  (Authorization: Bearer <access>)
2. Gateway: Helmet/CORS → rate limit → valida JWT (assinatura, exp, blacklist, tokenVersion).
3. Gateway resolve contexto: userId, companyId, roles, permissions, traceId.
4. Autorização grossa: rota /products [GET] exige product:read? A role possui? Se não → 403.
5. Gateway → Plataforma (proxy): injeta service-JWT + X-Company-Id + X-Request-Id + HMAC.
6. Plataforma valida service-JWT/HMAC, monta TenantContext(companyId, userId, permissions).
7. Middleware de autorização fina: product:read confirmado.
8. Repositório executa query SEMPRE com WHERE company_id = :companyId (soft delete: deleted_at IS NULL).
9. Resposta JSON validada por schema de saída. Gateway loga latência/status e devolve ao cliente.
```

### Refresh (token expirado)
```
1. Access expira → Frontend recebe 401 → chama POST /api/v1/auth/refresh (cookie enviado automaticamente).
2. Gateway valida refresh (hash no banco, não revogado, não reusado, sessão ativa).
3. Rotaciona: invalida refresh atual, emite novo access + novo refresh. Detecta reuso → revoga família.
4. Retorna novo access token; frontend refaz a requisição original.
```
