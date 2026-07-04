# 7. Permissões (RBAC)

## 7.1 Modelo

RBAC com **permissões atômicas** `resource:action`, agrupadas em **roles**, atribuídas a **usuários** dentro de uma **empresa**.

```
User ──N:N── Role ──N:N── Permission
        (user_roles)  (role_permissions)
```

**Escopos (`scope`):**
- `platform` — super admin do SaaS (cross-tenant). Não pertence a uma empresa (`is_platform_admin=1`).
- `company` — tudo dentro de uma empresa; sempre limitado por `company_id`.

**Dupla verificação:**
1. **Gateway (grossa):** a rota exige `X` — a role do usuário possui `X`? Rejeita cedo.
2. **Serviço (fina):** a ação sobre *este recurso desta empresa* é permitida? + isolamento `company_id`.

**Isolamento de tenant é independente do RBAC:** mesmo com permissão, o repositório sempre filtra `company_id = currentCompanyId`. Um usuário nunca acessa dados de outra empresa.

## 7.2 Perfis (roles de sistema — seed)

| Role | Escopo | Descrição |
|------|--------|-----------|
| **Platform Admin** | platform | Gerencia todas as empresas, planos e licenças. Acesso total cross-tenant. |
| **Platform Support** | platform | Suporte: leitura cross-tenant + impersonação auditada. Sem exclusões. |
| **Company Admin** | company | Dono da empresa: acesso total dentro do tenant, incluindo usuários e roles. |
| **Manager** | company | Gestão operacional: catálogo, pedidos, estoque, clientes, relatórios. Sem gestão de usuários/roles/configurações sensíveis. |
| **Sales / Operator** | company | Pedidos e clientes (criar/editar), leitura de catálogo e estoque. |
| **Stock** | company | Estoque e produtos (leitura + ajustes). |
| **Viewer** | company | Somente leitura em módulos permitidos. |

Empresas podem criar **roles customizadas** (escopo `company`) combinando permissões livremente. Roles de sistema são `is_system=1` (não editáveis/removíveis).

## 7.3 Permissões (catálogo `resource:action`)

Ações padrão por recurso: `read`, `create`, `update`, `delete`. Ações especiais listadas à parte.

| Recurso | Permissões |
|---------|-----------|
| dashboard | `dashboard:read` |
| company | `company:read`, `company:update`, `company:manage_all` (platform), `company:impersonate` (platform) |
| user | `user:read/create/update/delete`, `user:invite`, `user:manage_sessions`, `user:reset_password` |
| role | `role:read/create/update/delete` |
| permission | `permission:read` |
| customer | `customer:read/create/update/delete`, `customer:export` |
| product | `product:read/create/update/delete`, `product:import`, `product:export` |
| category | `category:read/create/update/delete` |
| brand | `brand:read/create/update/delete` |
| warehouse | `warehouse:read/create/update/delete` |
| inventory | `inventory:read`, `inventory:adjust` |
| order | `order:read/create/update/delete`, `order:cancel`, `order:refund`, `order:change_status`, `order:export` |
| coupon | `coupon:read/create/update/delete` |
| carrier | `carrier:read/create/update/delete` |
| shipping | `shipping:read/create/update/delete` |
| settings | `settings:read`, `settings:update` |
| integration | `integration:read/create/update/delete` |
| file | `file:read`, `file:upload`, `file:delete` |
| report | `report:read` |
| audit | `audit:read` |
| logs | `logs:read` |
| notification | `notification:read`, `notification:manage` |
| license (comercial) | `license:read`, `license:manage` (platform) |
| plan (comercial) | `plan:read`, `plan:manage` (platform) |

## 7.4 Como funcionam (mecânica)

- **No token:** o JWT carrega `roles` e um **conjunto de permissões resolvido** (ou um hash + `permVersion` para reduzir tamanho; o serviço resolve pela role se necessário).
- **Middleware `rbacGuard(permission)`:** cada rota declara a permissão exigida. O guard verifica se o conjunto do usuário contém a chave (ou wildcard).
- **Wildcards:** Platform Admin recebe `*:*` (superset). Uma role pode ter `product:*` para todas as ações de produto.
- **Invalidação:** alterar roles/permissões de um usuário incrementa `token_version` → tokens antigos param de valer no próximo refresh; permissões novas entram no próximo token.
- **Negar por padrão:** ausência de permissão = 403. Nada é liberado implicitamente.
- **Checagens de negócio adicionais:** além do RBAC, regras como "não excluir a si mesmo", "não remover último admin", "empresa ativa" (via Comercial).

## 7.5 Matriz resumida (roles × principais recursos)

| Recurso | Platform Admin | Company Admin | Manager | Sales | Stock | Viewer |
|---------|:--:|:--:|:--:|:--:|:--:|:--:|
| Empresas (todas) | CRUD | — | — | — | — | — |
| Empresa (própria) | CRUD | RU | R | R | R | R |
| Usuários/Roles | CRUD | CRUD | R | — | — | — |
| Produtos/Catálogo | CRUD | CRUD | CRUD | R | RU | R |
| Estoque | CRUD | CRUD | CRUD | R | RU(adjust) | R |
| Pedidos | CRUD | CRUD | CRUD | CRU | R | R |
| Clientes | CRUD | CRUD | CRUD | CRU | R | R |
| Cupons/Frete | CRUD | CRUD | CRUD | R | — | R |
| Configurações | CRUD | RU | R | — | — | — |
| Integrações | CRUD | CRUD | R | — | — | — |
| Auditoria/Logs | R | R | — | — | — | — |
| Relatórios | R | R | R | R | R | R |

(C=create, R=read, U=update, D=delete)
