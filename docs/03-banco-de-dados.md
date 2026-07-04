# 3. Banco de Dados

Modelagem preparada para **SQLite hoje → MySQL amanhã**. Regras adotadas:

- **IDs:** UUID v7 em coluna `TEXT` (SQLite) / `CHAR(36)` (MySQL). Nunca `AUTOINCREMENT`/`ROWID`.
- **Timestamps:** inteiros epoch-ms (`created_at`, `updated_at`, `deleted_at`) — sem depender de `DATETIME('now')` do SQLite.
- **Booleanos:** inteiros `0/1` (portável).
- **Dinheiro:** inteiro em centavos (`INTEGER`) — nunca `FLOAT`/`REAL`.
- **JSON:** coluna `TEXT` validada na aplicação (evita `JSON` nativo divergente entre bancos).
- **Soft delete:** `deleted_at NULL` = ativo. Todo repositório filtra `deleted_at IS NULL`.
- **Tenant:** toda tabela de negócio tem `company_id` (FK) **indexado**; índices compostos começam por `company_id`.
- **Chaves estrangeiras:** declaradas explicitamente (habilitar `PRAGMA foreign_keys=ON` no SQLite).
- **Colunas base** (via `db-core`): `id`, `created_at`, `updated_at`, `deleted_at` e, quando aplicável, `company_id`, `created_by`, `updated_by`.

Os bancos são **separados por serviço**:
- **Gateway DB:** sessões, tokens, logs de request.
- **Commercial DB:** planos, licenças, features, status de empresa.
- **Platform DB:** todo o resto.

---

## 3.1 Banco do Gateway

### `sessions`
- **Finalidade:** representar uma sessão de login (dispositivo).
- **Campos:** `id`, `user_id`, `company_id`, `ip`, `user_agent`, `device_label`, `last_used_at`, `expires_at`, `revoked_at`, `created_at`.
- **Relacionamentos:** 1 sessão → N refresh_tokens (histórico de rotação).

### `refresh_tokens`
- **Finalidade:** refresh tokens rotativos com detecção de reuso.
- **Campos:** `id`, `session_id`, `token_hash`, `family_id`, `used_at`, `revoked_at`, `expires_at`, `created_at`.
- **Relacionamentos:** N→1 `sessions`. `family_id` agrupa a cadeia de rotação.

### `revoked_tokens` (blacklist de access)
- **Finalidade:** invalidar access tokens antes do `exp`.
- **Campos:** `jti`, `user_id`, `reason`, `expires_at`, `created_at`.

### `request_logs`
- **Finalidade:** auditoria de tráfego / observabilidade no edge.
- **Campos:** `id`, `trace_id`, `method`, `path`, `status`, `user_id`, `company_id`, `ip`, `latency_ms`, `created_at`.

### `rate_limit_buckets` (se não usar Redis)
- **Finalidade:** contagem de requisições por chave.
- **Campos:** `key`, `count`, `window_start`, `expires_at`.

---

## 3.2 Banco da API Comercial

### `plans`
- **Finalidade:** planos disponíveis (sem cobrança agora, só limites/recursos).
- **Campos:** `id`, `name`, `slug`, `max_users`, `max_products`, `max_storage_mb`, `description`, `is_active`, timestamps.
- **Relacionamentos:** 1 plano → N `licenses`; 1 plano → N `plan_features`.

### `features`
- **Finalidade:** catálogo de recursos da plataforma (feature flags).
- **Campos:** `id`, `key` (ex.: `marketplace`, `reports_advanced`), `name`, `description`.

### `plan_features`
- **Finalidade:** quais features cada plano libera.
- **Campos:** `id`, `plan_id`, `feature_id`, `enabled`.
- **Relacionamentos:** N→1 `plans`, N→1 `features`.

### `licenses`
- **Finalidade:** licença de uma empresa (elegibilidade).
- **Campos:** `id`, `company_id`, `plan_id`, `status` (`active|suspended|blocked|expired`), `starts_at`, `expires_at`, `seats` (usuários permitidos), `notes`, timestamps.
- **Relacionamentos:** N→1 `plans`. `company_id` referencia a empresa (na Plataforma; mantido por chave lógica, não FK física entre bancos).

### `company_status`
- **Finalidade:** situação comercial consultada por Gateway/Plataforma.
- **Campos:** `company_id`, `is_active`, `reason`, `updated_at`.

### `cnpj_cache`
- **Finalidade:** cache de validação de CNPJ (situação cadastral).
- **Campos:** `cnpj`, `valid`, `status`, `raw` (TEXT), `checked_at`, `expires_at`.

### `company_feature_overrides`
- **Finalidade:** liberar/bloquear feature específica por empresa (exceção ao plano).
- **Campos:** `id`, `company_id`, `feature_id`, `enabled`, `reason`, timestamps.

---

## 3.3 Banco da API Plataforma

### Núcleo / Tenant & Acesso

#### `companies`
- **Finalidade:** empresa (tenant). Raiz do isolamento.
- **Campos:** `id`, `legal_name`, `trade_name`, `cnpj`, `email`, `phone`, `status` (`active|suspended|blocked`), `logo_file_id`, `default_currency`, `timezone`, `created_at`, `updated_at`, `deleted_at`.
- **Relacionamentos:** 1→N em praticamente todas as demais tabelas via `company_id`.

#### `company_addresses`
- **Finalidade:** endereços da empresa (fiscal, entrega, cobrança).
- **Campos:** `id`, `company_id`, `type`, `zip`, `street`, `number`, `complement`, `district`, `city`, `state`, `country`, `is_default`, timestamps.

#### `users`
- **Finalidade:** usuários operadores da plataforma (pertencem a uma empresa).
- **Campos:** `id`, `company_id`, `name`, `email`, `password_hash` (Argon2id), `phone`, `avatar_file_id`, `status` (`active|inactive|invited|blocked`), `is_platform_admin` (0/1, super admin cross-tenant), `mfa_enabled`, `mfa_secret`, `token_version`, `last_login_at`, timestamps + soft delete.
- **Relacionamentos:** N→1 `companies`; N↔N `roles` via `user_roles`.
- **Índice único:** (`company_id`, `email`).

#### `roles`
- **Finalidade:** perfil RBAC (agrupa permissões).
- **Campos:** `id`, `company_id` (NULL = role de sistema/global), `name`, `slug`, `description`, `is_system` (0/1, não editável), `scope` (`platform|company`), timestamps.
- **Relacionamentos:** N↔N `permissions` via `role_permissions`; N↔N `users` via `user_roles`.

#### `permissions`
- **Finalidade:** permissão atômica `resource:action`.
- **Campos:** `id`, `key` (ex.: `product:create`), `resource`, `action`, `description`.
- **Nota:** tabela global (seed), não tem `company_id`.

#### `role_permissions`
- **Finalidade:** vínculo role↔permission.
- **Campos:** `role_id`, `permission_id`.

#### `user_roles`
- **Finalidade:** vínculo user↔role (dentro da empresa).
- **Campos:** `user_id`, `role_id`, `company_id`.

#### `user_invitations`
- **Finalidade:** convite de novo usuário por e-mail.
- **Campos:** `id`, `company_id`, `email`, `role_id`, `token_hash`, `invited_by`, `expires_at`, `accepted_at`, timestamps.

#### `settings`
- **Finalidade:** configurações chave-valor por empresa.
- **Campos:** `id`, `company_id`, `namespace` (ex.: `general`, `checkout`, `email`), `key`, `value` (TEXT/JSON), `updated_by`, timestamps.
- **Único:** (`company_id`, `namespace`, `key`).

### Catálogo

#### `categories`
- **Finalidade:** categorias hierárquicas de produtos.
- **Campos:** `id`, `company_id`, `parent_id` (auto-ref), `name`, `slug`, `description`, `image_file_id`, `position`, `is_active`, timestamps + soft delete.
- **Relacionamentos:** auto-relacionamento (árvore); N↔N `products` via `product_categories`.

#### `brands`
- **Finalidade:** marcas/fabricantes.
- **Campos:** `id`, `company_id`, `name`, `slug`, `logo_file_id`, `is_active`, timestamps + soft delete.

#### `products`
- **Finalidade:** produto do catálogo.
- **Campos:** `id`, `company_id`, `brand_id`, `name`, `slug`, `sku`, `description`, `short_description`, `status` (`draft|active|archived`), `type` (`simple|variable`), `price` (centavos), `compare_at_price`, `cost_price`, `weight_g`, `width_mm`, `height_mm`, `length_mm`, `is_active`, `seo_title`, `seo_description`, timestamps + soft delete.
- **Relacionamentos:** N→1 `brands`; N↔N `categories`; 1→N `product_variants`, `product_images`, `product_attributes`.
- **Único:** (`company_id`, `sku`), (`company_id`, `slug`).

#### `product_categories`
- **Finalidade:** vínculo produto↔categoria.
- **Campos:** `product_id`, `category_id`, `company_id`.

#### `product_variants`
- **Finalidade:** variação (SKU) de produto variável (ex.: cor/tamanho).
- **Campos:** `id`, `company_id`, `product_id`, `sku`, `barcode`, `price`, `compare_at_price`, `cost_price`, `weight_g`, `attributes_json` (ex.: `{cor:azul,tam:M}`), `is_active`, timestamps + soft delete.

#### `product_attributes`
- **Finalidade:** atributos/opções (ex.: Cor, Tamanho) e seus valores.
- **Campos:** `id`, `company_id`, `product_id`, `name`, `values_json`, `position`.

#### `product_images`
- **Finalidade:** imagens do produto/variante.
- **Campos:** `id`, `company_id`, `product_id`, `variant_id` (nullable), `file_id`, `alt`, `position`, `is_cover`, timestamps.

### Estoque

#### `warehouses`
- **Finalidade:** locais de estoque (depósitos/lojas).
- **Campos:** `id`, `company_id`, `name`, `code`, `address_json`, `is_default`, `is_active`, timestamps.

#### `inventory_items`
- **Finalidade:** saldo de estoque por variante/depósito.
- **Campos:** `id`, `company_id`, `warehouse_id`, `variant_id`, `quantity`, `reserved`, `available` (derivado), `min_stock`, `updated_at`.
- **Único:** (`company_id`, `warehouse_id`, `variant_id`).

#### `inventory_movements`
- **Finalidade:** histórico imutável de movimentações (entrada/saída/ajuste/reserva).
- **Campos:** `id`, `company_id`, `warehouse_id`, `variant_id`, `type` (`in|out|adjust|reserve|release`), `quantity`, `reason`, `reference_type` (ex.: `order`), `reference_id`, `created_by`, `created_at`.

### Clientes

#### `customers`
- **Finalidade:** clientes finais da empresa (compradores).
- **Campos:** `id`, `company_id`, `type` (`person|company`), `name`, `document` (CPF/CNPJ), `email`, `phone`, `status`, `notes`, `accepts_marketing`, timestamps + soft delete.
- **Único:** (`company_id`, `document`), (`company_id`, `email`).

#### `customer_addresses`
- **Finalidade:** endereços do cliente.
- **Campos:** `id`, `company_id`, `customer_id`, `label`, `zip`, `street`, `number`, `complement`, `district`, `city`, `state`, `country`, `is_default`, timestamps.

### Pedidos

#### `orders`
- **Finalidade:** pedido de venda.
- **Campos:** `id`, `company_id`, `customer_id`, `number` (sequencial por empresa), `status` (`draft|pending|paid|processing|shipped|delivered|canceled|refunded`), `payment_status` (`pending|paid|refunded|failed` — sem gateway de pagamento agora, apenas estado), `subtotal`, `discount_total`, `shipping_total`, `grand_total` (centavos), `coupon_id`, `shipping_method_id`, `shipping_address_json`, `billing_address_json`, `notes`, `placed_at`, `canceled_at`, `idempotency_key`, timestamps + soft delete.
- **Relacionamentos:** N→1 `customers`; 1→N `order_items`, `order_status_history`.
- **Único:** (`company_id`, `number`), (`company_id`, `idempotency_key`).

#### `order_items`
- **Finalidade:** linha do pedido (snapshot do produto no momento).
- **Campos:** `id`, `company_id`, `order_id`, `variant_id`, `product_name`, `sku`, `unit_price`, `quantity`, `discount`, `total`.

#### `order_status_history`
- **Finalidade:** trilha de mudança de status do pedido.
- **Campos:** `id`, `company_id`, `order_id`, `from_status`, `to_status`, `note`, `changed_by`, `created_at`.

#### `shipments`
- **Finalidade:** envio/entrega de um pedido.
- **Campos:** `id`, `company_id`, `order_id`, `carrier_id`, `tracking_code`, `status`, `shipped_at`, `delivered_at`, `cost`, timestamps.

### Cupons

#### `coupons`
- **Finalidade:** cupons de desconto.
- **Campos:** `id`, `company_id`, `code`, `type` (`percent|fixed|free_shipping`), `value`, `min_order_total`, `max_uses`, `used_count`, `max_uses_per_customer`, `starts_at`, `ends_at`, `is_active`, timestamps + soft delete.
- **Único:** (`company_id`, `code`).

#### `coupon_redemptions`
- **Finalidade:** uso do cupom (controle de limite e idempotência).
- **Campos:** `id`, `company_id`, `coupon_id`, `order_id`, `customer_id`, `created_at`.

### Fretes / Transportadoras

#### `carriers`
- **Finalidade:** transportadoras.
- **Campos:** `id`, `company_id`, `name`, `document`, `contact`, `integration_key`, `is_active`, timestamps.

#### `shipping_methods`
- **Finalidade:** métodos/regras de frete.
- **Campos:** `id`, `company_id`, `carrier_id`, `name`, `type` (`flat|weight|region|free|calculated`), `config_json`, `is_active`, timestamps.

#### `shipping_zones`
- **Finalidade:** faixas de CEP/região com preço.
- **Campos:** `id`, `company_id`, `shipping_method_id`, `region`, `zip_from`, `zip_to`, `price`, `estimated_days`.

### Integrações & Arquivos

#### `integrations`
- **Finalidade:** integrações externas configuradas por empresa.
- **Campos:** `id`, `company_id`, `type` (ex.: `email`, `shipping`, `marketplace`, `webhook`), `provider`, `name`, `credentials_json` (**criptografado**), `config_json`, `is_active`, `last_sync_at`, timestamps.

#### `api_keys`
- **Finalidade:** chaves de API por empresa (integração server-to-server).
- **Campos:** `id`, `company_id`, `name`, `key_hash`, `prefix`, `scopes_json`, `last_used_at`, `expires_at`, `revoked_at`, timestamps.

#### `webhooks`
- **Finalidade:** webhooks de saída por evento.
- **Campos:** `id`, `company_id`, `event`, `url`, `secret`, `is_active`, `last_status`, timestamps.

#### `files`
- **Finalidade:** metadados de arquivos enviados (imagens, docs).
- **Campos:** `id`, `company_id`, `original_name`, `stored_name`, `mime_type`, `size_bytes`, `checksum`, `storage` (`local|s3`), `path`, `uploaded_by`, timestamps + soft delete.

### Auditoria & Observabilidade

#### `audit_logs`
- **Finalidade:** trilha de auditoria de ações de negócio (quem fez o quê).
- **Campos:** `id`, `company_id`, `actor_id`, `actor_type` (`user|system|api_key`), `action`, `resource`, `resource_id`, `before_json`, `after_json`, `ip`, `trace_id`, `created_at`.
- **Nota:** append-only (nunca update/delete).

#### `activity_logs`
- **Finalidade:** logs técnicos/erros do serviço (nível aplicação).
- **Campos:** `id`, `company_id` (nullable), `level`, `message`, `context_json`, `trace_id`, `created_at`.

#### `outbox_events`
- **Finalidade:** padrão Outbox para publicar eventos de domínio com atomicidade.
- **Campos:** `id`, `company_id`, `aggregate_type`, `aggregate_id`, `event_type`, `payload_json`, `status` (`pending|published|failed`), `attempts`, `published_at`, `created_at`.

#### `idempotency_keys`
- **Finalidade:** garantir idempotência de operações críticas.
- **Campos:** `key`, `company_id`, `endpoint`, `request_hash`, `response_json`, `status_code`, `created_at`, `expires_at`.

#### `notifications`
- **Finalidade:** notificações in-app para usuários.
- **Campos:** `id`, `company_id`, `user_id`, `type`, `title`, `body`, `read_at`, `created_at`.

#### `sequences`
- **Finalidade:** geração de números sequenciais por empresa (pedidos, etc.) de forma portável.
- **Campos:** `company_id`, `name`, `current_value`, `updated_at`.
- **Único:** (`company_id`, `name`).

---

## 3.4 Diagrama de relacionamentos (resumo)

```
companies 1──N users N──N roles N──N permissions
companies 1──N customers 1──N customer_addresses
companies 1──N products N──N categories
products  1──N product_variants 1──N inventory_items N──1 warehouses
products  1──N product_images
customers 1──N orders 1──N order_items ──► product_variants
orders    1──N order_status_history
orders    1──N shipments ──► carriers
orders    N──1 coupons 1──N coupon_redemptions
companies 1──N shipping_methods 1──N shipping_zones ──► carriers
companies 1──N integrations / api_keys / webhooks / files
companies 1──N audit_logs / activity_logs / outbox_events
[Commercial] companies ──► licenses ──► plans ──► plan_features ──► features
```
