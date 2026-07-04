# 8. APIs (rotas REST)

Convenções:
- Prefixo versionado: **`/api/v1`**. Gateway roteia `/api/v1/auth/*` (próprio), `/api/v1/platform/*` (Plataforma), `/api/v1/commercial/*` (Comercial).
- Todas as rotas (exceto públicas) exigem `Authorization: Bearer` e escopo de empresa.
- Paginação: `?page&limit&sort&order&search` + filtros específicos.
- Respostas: envelope `{ data, meta }`; erros `{ error: { code, message, details } }`.
- Operações críticas (POST de pedido, refund) aceitam `Idempotency-Key`.
- "Perm." abaixo indica a permissão exigida (— = pública/autenticado sem RBAC).

## 8.1 Auth (Gateway)

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| POST | `/api/v1/auth/login` | Autentica, emite tokens | — (pública) |
| POST | `/api/v1/auth/refresh` | Rotaciona refresh, novo access | — (cookie) |
| POST | `/api/v1/auth/logout` | Revoga sessão atual | autenticado |
| POST | `/api/v1/auth/logout-all` | Revoga todas as sessões | autenticado |
| POST | `/api/v1/auth/forgot-password` | Solicita reset | — |
| POST | `/api/v1/auth/reset-password` | Redefine com token | — |
| POST | `/api/v1/auth/accept-invite` | Aceita convite, define senha | — |
| GET | `/api/v1/auth/me` | Perfil + permissões do usuário | autenticado |
| GET | `/api/v1/auth/sessions` | Lista sessões do usuário | autenticado |
| DELETE | `/api/v1/auth/sessions/:id` | Revoga uma sessão | autenticado |
| POST | `/api/v1/auth/mfa/enable` | Ativa MFA (TOTP) | autenticado |
| POST | `/api/v1/auth/mfa/verify` | Verifica código MFA | autenticado |

## 8.2 Empresas (Plataforma)

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET | `/platform/companies` | Lista empresas (admin) | `company:manage_all` |
| POST | `/platform/companies` | Cria empresa | `company:manage_all` |
| GET | `/platform/companies/:id` | Detalhe | `company:manage_all` / própria `company:read` |
| PATCH | `/platform/companies/:id` | Atualiza | `company:update` |
| POST | `/platform/companies/:id/suspend` | Suspende | `company:manage_all` |
| POST | `/platform/companies/:id/activate` | Ativa | `company:manage_all` |
| POST | `/platform/companies/:id/impersonate` | Acessa como (auditado) | `company:impersonate` |
| GET | `/platform/companies/me` | Empresa logada | `company:read` |
| PATCH | `/platform/companies/me` | Atualiza própria | `company:update` |
| GET/POST/PATCH/DELETE | `/platform/companies/me/addresses[/:id]` | Endereços | `company:update` |

## 8.3 Usuários

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET | `/platform/users` | Lista | `user:read` |
| POST | `/platform/users` | Cria/convida | `user:create` |
| GET | `/platform/users/:id` | Detalhe | `user:read` |
| PATCH | `/platform/users/:id` | Atualiza | `user:update` |
| DELETE | `/platform/users/:id` | Remove (soft) | `user:delete` |
| POST | `/platform/users/:id/roles` | Atribui roles | `user:update` |
| POST | `/platform/users/:id/reset-password` | Reset admin | `user:reset_password` |
| POST | `/platform/users/:id/revoke-sessions` | Revoga sessões | `user:manage_sessions` |
| POST | `/platform/users/:id/block` \| `/unblock` | Bloqueia/desbloqueia | `user:update` |

## 8.4 Perfis & Permissões

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET | `/platform/roles` | Lista roles | `role:read` |
| POST | `/platform/roles` | Cria role | `role:create` |
| GET | `/platform/roles/:id` | Detalhe | `role:read` |
| PATCH | `/platform/roles/:id` | Atualiza | `role:update` |
| DELETE | `/platform/roles/:id` | Remove | `role:delete` |
| POST | `/platform/roles/:id/clone` | Clona | `role:create` |
| GET | `/platform/permissions` | Catálogo | `permission:read` |

## 8.5 Clientes

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET | `/platform/customers` | Lista | `customer:read` |
| POST | `/platform/customers` | Cria | `customer:create` |
| GET | `/platform/customers/:id` | Detalhe | `customer:read` |
| PATCH | `/platform/customers/:id` | Atualiza | `customer:update` |
| DELETE | `/platform/customers/:id` | Remove (soft) | `customer:delete` |
| GET | `/platform/customers/:id/orders` | Pedidos do cliente | `customer:read` |
| GET/POST/PATCH/DELETE | `/platform/customers/:id/addresses[/:aid]` | Endereços | `customer:update` |
| GET | `/platform/customers/export` | Exporta | `customer:export` |

## 8.6 Catálogo — Produtos / Categorias / Marcas

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET | `/platform/products` | Lista | `product:read` |
| POST | `/platform/products` | Cria | `product:create` |
| GET | `/platform/products/:id` | Detalhe | `product:read` |
| PATCH | `/platform/products/:id` | Atualiza | `product:update` |
| DELETE | `/platform/products/:id` | Remove (soft) | `product:delete` |
| POST | `/platform/products/:id/duplicate` | Duplica | `product:create` |
| GET/POST/PATCH/DELETE | `/platform/products/:id/variants[/:vid]` | Variantes | `product:update` |
| POST/DELETE | `/platform/products/:id/images[/:imgId]` | Imagens | `product:update` |
| POST | `/platform/products/import` | Importa CSV | `product:import` |
| GET | `/platform/products/export` | Exporta | `product:export` |
| GET/POST/PATCH/DELETE | `/platform/categories[/:id]` | Categorias | `category:*` |
| PATCH | `/platform/categories/reorder` | Reordena | `category:update` |
| GET/POST/PATCH/DELETE | `/platform/brands[/:id]` | Marcas | `brand:*` |

## 8.7 Estoque

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET/POST/PATCH | `/platform/warehouses[/:id]` | Depósitos | `warehouse:*` |
| GET | `/platform/inventory` | Saldos | `inventory:read` |
| POST | `/platform/inventory/adjust` | Ajuste (in/out) | `inventory:adjust` |
| GET | `/platform/inventory/movements` | Movimentações | `inventory:read` |

## 8.8 Pedidos

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET | `/platform/orders` | Lista | `order:read` |
| POST | `/platform/orders` | Cria (Idempotency-Key) | `order:create` |
| GET | `/platform/orders/:id` | Detalhe | `order:read` |
| PATCH | `/platform/orders/:id` | Atualiza | `order:update` |
| POST | `/platform/orders/:id/status` | Muda status | `order:change_status` |
| POST | `/platform/orders/:id/cancel` | Cancela | `order:cancel` |
| POST | `/platform/orders/:id/refund` | Estorna (Idempotency-Key) | `order:refund` |
| POST | `/platform/orders/:id/coupon` | Aplica cupom | `order:update` |
| POST | `/platform/orders/:id/shipping/calculate` | Calcula frete | `order:update` |
| POST | `/platform/orders/:id/shipments` | Gera envio | `order:update` |
| GET | `/platform/orders/export` | Exporta | `order:export` |

## 8.9 Cupons

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET/POST/PATCH/DELETE | `/platform/coupons[/:id]` | CRUD cupons | `coupon:*` |
| POST | `/platform/coupons/validate` | Valida código | `coupon:read` |

## 8.10 Fretes & Transportadoras

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET/POST/PATCH/DELETE | `/platform/carriers[/:id]` | Transportadoras | `carrier:*` |
| GET/POST/PATCH/DELETE | `/platform/shipping-methods[/:id]` | Métodos | `shipping:*` |
| GET/POST/PATCH/DELETE | `/platform/shipping-methods/:id/zones[/:zid]` | Zonas | `shipping:update` |

## 8.11 Configurações & Integrações & Arquivos

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET | `/platform/settings` | Lê configurações | `settings:read` |
| PATCH | `/platform/settings` | Atualiza | `settings:update` |
| POST | `/platform/settings/email/test` | Testa SMTP | `settings:update` |
| GET/POST/PATCH/DELETE | `/platform/integrations[/:id]` | Integrações | `integration:*` |
| POST | `/platform/integrations/:id/test` | Testa conexão | `integration:update` |
| GET/POST/DELETE | `/platform/api-keys[/:id]` | API Keys | `integration:*` |
| GET/POST/DELETE | `/platform/webhooks[/:id]` | Webhooks | `integration:*` |
| POST | `/platform/files` | Upload | `file:upload` |
| GET | `/platform/files` | Lista | `file:read` |
| DELETE | `/platform/files/:id` | Remove | `file:delete` |

## 8.12 Relatórios, Auditoria, Logs, Notificações

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET | `/platform/reports/sales` | Vendas | `report:read` |
| GET | `/platform/reports/inventory` | Estoque | `report:read` |
| GET | `/platform/reports/customers` | Clientes | `report:read` |
| GET | `/platform/reports/coupons` | Cupons | `report:read` |
| GET | `/platform/audit-logs` | Auditoria | `audit:read` |
| GET | `/platform/logs` | Logs técnicos | `logs:read` |
| GET | `/platform/notifications` | Notificações | autenticado |
| PATCH | `/platform/notifications/:id/read` | Marca lida | autenticado |
| PATCH | `/platform/notifications/read-all` | Marca todas | autenticado |
| GET | `/platform/dashboard` | KPIs/agregações | `dashboard:read` |

## 8.13 API Comercial

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| POST | `/commercial/cnpj/validate` | Valida CNPJ | interno/`company:manage_all` |
| GET | `/commercial/companies/:id/status` | Status da empresa | interno |
| GET | `/commercial/companies/:id/license` | Licença | `license:read` |
| POST | `/commercial/companies/:id/license` | Cria/atualiza licença | `license:manage` |
| GET | `/commercial/companies/:id/eligibility` | Elegibilidade (seats/features) | interno |
| GET/POST/PATCH | `/commercial/plans[/:id]` | Planos | `plan:manage` |
| GET | `/commercial/features` | Catálogo de features | `plan:read` |
| POST | `/commercial/companies/:id/features` | Override de feature | `license:manage` |

## 8.14 Utilitárias / Health

| Método | Endpoint | Descrição | Perm. |
|--------|----------|-----------|-------|
| GET | `/health` (cada serviço) | Liveness | — |
| GET | `/ready` | Readiness (DB/deps) | — |
| GET | `/api/v1/version` | Versão/build | — |
