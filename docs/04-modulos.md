# 4. Módulos

Cada módulo é um **bounded context** (DDD) na API Plataforma, com suas rotas, casos de uso e telas. Módulos marcados como *(futuro)* têm estrutura preparada, mas ficam desabilitados por feature flag.

## 4.1 Dashboard
- **Finalidade:** visão consolidada e ponto de entrada pós-login.
- **Conteúdo:** KPIs (vendas do período, pedidos por status, ticket médio, novos clientes), alertas (estoque baixo, pedidos pendentes), gráficos de tendência, atalhos.
- **Dados:** agregações read-only da própria empresa (`company_id`). Sem escrita.
- **Regras:** respeita permissões — cada card só aparece se o usuário tem `read` no recurso correspondente.

## 4.2 Empresas (Companies)
- **Finalidade:** gestão do próprio tenant (dados cadastrais, endereços, logo, configurações gerais). Para o **Platform Admin**, gestão de todas as empresas do SaaS.
- **Funções:** CRUD de empresa, endereços, upload de logo, ativar/suspender (admin), consulta de licença/plano (via API Comercial).
- **Isolamento:** usuário comum só vê a própria empresa; Platform Admin vê todas.
- **Integra com:** API Comercial (status/licença/CNPJ).

## 4.3 Usuários (Users)
- **Finalidade:** operadores da empresa.
- **Funções:** CRUD, convite por e-mail, atribuição de roles, ativar/inativar/bloquear, reset de senha, forçar logout (revogar sessões), gestão de MFA.
- **Regras:** limite de usuários validado na **API Comercial** (`seats` da licença). Não é possível excluir a si mesmo nem o último admin.

## 4.4 Perfis (Roles)
- **Finalidade:** perfis RBAC (agrupamento de permissões).
- **Funções:** CRUD de roles da empresa, seleção de permissões, clonar role, roles de sistema (somente leitura).
- **Regras:** roles `is_system` não editáveis; escopo `company`.

## 4.5 Permissões (Permissions)
- **Finalidade:** catálogo global de permissões `resource:action` (visualização e vínculo).
- **Funções:** listagem por recurso, matriz role×permissão. Não se cria permissão em runtime (seed controlado).

## 4.6 Clientes (Customers)
- **Finalidade:** base de clientes finais da empresa.
- **Funções:** CRUD, endereços, histórico de pedidos, segmentação simples (tags/status), consentimento de marketing (LGPD).
- **Regras:** documento (CPF/CNPJ) e e-mail únicos por empresa; validação de documento.

## 4.7 Produtos (Products)
- **Finalidade:** catálogo de produtos (simples e variáveis).
- **Funções:** CRUD, variações (SKU), atributos, imagens, preços (venda/comparação/custo), dimensões/peso, SEO, status (rascunho/ativo/arquivado), duplicar produto, importação/exportação CSV.
- **Relaciona:** categorias, marcas, estoque.

## 4.8 Categorias (Categories)
- **Finalidade:** organização hierárquica do catálogo (árvore).
- **Funções:** CRUD, reordenação (drag), ativar/inativar, imagem, associação a produtos.

## 4.9 Marcas (Brands)
- **Finalidade:** fabricantes/marcas.
- **Funções:** CRUD, logo, ativar/inativar.

## 4.10 Estoque (Inventory)
- **Finalidade:** controle de saldo por variante e depósito.
- **Funções:** depósitos (warehouses), consulta de saldo, ajustes (entrada/saída), reservas (no pedido) e liberação, histórico de movimentações, alertas de estoque mínimo.
- **Regras:** movimentações são imutáveis (event-sourced leve); `available = quantity - reserved`.

## 4.11 Pedidos (Orders)
- **Finalidade:** ciclo de vida do pedido.
- **Funções:** criar/editar pedido, adicionar itens, aplicar cupom, calcular frete, alterar status (máquina de estados), cancelar/estornar, histórico de status, gerar envio (shipment), notas.
- **Regras:** transições de status controladas; reserva/baixa de estoque conforme status; idempotência na criação; sem gateway de pagamento (apenas `payment_status` manual).

## 4.12 Cupons (Coupons)
- **Finalidade:** descontos promocionais.
- **Funções:** CRUD, tipos (percentual/fixo/frete grátis), regras (valor mínimo, validade, limite de uso total e por cliente), ativar/inativar.
- **Regras:** validação e contagem de uso com controle de concorrência.

## 4.13 Fretes (Shipping)
- **Finalidade:** métodos e regras de cálculo de frete.
- **Funções:** métodos (fixo/por peso/por região/grátis/calculado), zonas por CEP, prazos, integração com transportadora.

## 4.14 Transportadoras (Carriers)
- **Finalidade:** cadastro de transportadoras e vínculo com métodos de frete e envios.
- **Funções:** CRUD, chave de integração, ativar/inativar.

## 4.15 Financeiro *(desabilitado por enquanto)*
- **Finalidade (futura):** contas a pagar/receber, conciliação, faturamento.
- **Estado atual:** módulo previsto na navegação (desabilitado por feature flag); nenhuma rota ativa. A API Comercial já isola a base comercial que alimentará este módulo.

## 4.16 Configurações (Settings)
- **Finalidade:** parâmetros da empresa.
- **Funções:** geral (moeda, fuso, idioma), checkout, e-mail/SMTP, notificações, políticas, aparência/tema, chaves.
- **Estrutura:** chave-valor por `namespace` (`general`, `checkout`, `email`, ...).

## 4.17 Integrações (Integrations)
- **Finalidade:** conectar serviços externos.
- **Funções:** e-mail, frete, marketplace *(futuro)*, webhooks de saída, API Keys, teste de conexão.
- **Segurança:** credenciais **criptografadas** em repouso; nunca retornadas em claro.

## 4.18 Arquivos (Files)
- **Finalidade:** gestão de uploads (imagens de produto, logos, docs).
- **Funções:** upload seguro (validação MIME real por magic bytes, limite de tamanho, checksum), listagem, exclusão (soft delete), vínculo a entidades.
- **Segurança:** nomes randômicos, sem execução, storage isolado por empresa, antivírus (futuro).

## 4.19 Auditoria (Audit)
- **Finalidade:** trilha de ações de negócio (compliance/segurança).
- **Funções:** consulta filtrável por ator, recurso, ação, período; diff before/after; export.
- **Regras:** append-only; imutável; retenção configurável.

## 4.20 Logs (Logs)
- **Finalidade:** observabilidade técnica (erros, atividade do sistema).
- **Funções:** consulta por nível/serviço/traceId. Alimentado por `activity_logs` (Plataforma) e `request_logs` (Gateway).

## 4.21 Relatórios (Reports)
- **Finalidade:** relatórios de negócio.
- **Funções:** vendas por período/produto/categoria/cliente, estoque, cupons, ticket médio, curva ABC. Export CSV/PDF.
- **Regras:** somente leitura; agregações filtradas por `company_id`.

## 4.22 Marketplace *(futuro)*
- **Finalidade:** integração com marketplaces (ML, Amazon, Shopee) — sincronização de catálogo/pedidos.
- **Estado atual:** feature flag desligada; estrutura de `integrations` preparada.

## 4.23 Notificações (Notifications)
- **Finalidade:** avisos in-app (pedido novo, estoque baixo, convite aceito).
- **Funções:** listar, marcar como lida, preferências.

## 4.24 Módulos transversais (infra)
- **Auth/Sessões:** gestão de sessões ativas, revogação, dispositivos.
- **API Keys/Webhooks:** integração server-to-server.
- **Idempotência/Outbox:** garantias de consistência (invisíveis ao usuário).
