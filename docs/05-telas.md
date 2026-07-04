# 5. Telas

Convenções de UI (shadcn/ui + Tailwind):
- **Listagens:** `DataTable` (paginação server-side, ordenação, seleção múltipla, colunas configuráveis), barra de filtros, busca, botão primário de criação.
- **Formulários:** React Hook Form + Zod (resolver). Validação inline, estados de loading/erro, `ConfirmDialog` para ações destrutivas.
- **Estados:** loading (skeleton), vazio (empty state), erro (retry), sem permissão (bloqueio via `PermissionGate`).
- **Permissões:** cada tela declara as permissões necessárias; botões/colunas somem se o usuário não tiver a ação.

Formato de cada tela: **Objetivo · Componentes · Campos · Botões · Tabelas · Filtros · Ações · Permissões**.

---

## 5.1 Autenticação

### Login
- **Objetivo:** autenticar o usuário.
- **Componentes:** Card centralizado, form, logo.
- **Campos:** e-mail, senha, (MFA code condicional), "lembrar-me".
- **Botões:** Entrar, "Esqueci minha senha".
- **Ações:** login, redirecionar ao dashboard.
- **Permissões:** pública.

### Esqueci a senha / Redefinir senha
- **Objetivo:** recuperar acesso.
- **Campos:** e-mail (solicitação); nova senha + confirmação + token (redefinição).
- **Botões:** Enviar link / Redefinir.
- **Permissões:** pública (token single-use).

### Aceitar convite
- **Objetivo:** novo usuário define senha e entra.
- **Campos:** nome, senha, confirmação (token na URL).
- **Permissões:** pública (token de convite).

---

## 5.2 Dashboard
- **Objetivo:** visão geral do negócio.
- **Componentes:** cards de KPI, gráficos (linha/barra/pizza), tabela de pedidos recentes, lista de alertas.
- **Filtros:** período (hoje/7d/30d/custom).
- **Ações:** navegar para detalhes.
- **Permissões:** `dashboard:read` (cada card exige o `read` do seu recurso).

---

## 5.3 Empresas

### Lista de Empresas *(Platform Admin)*
- **Objetivo:** gerir todas as empresas do SaaS.
- **Tabela:** razão social, CNPJ, status, plano, nº usuários, criada em.
- **Filtros:** status, plano, busca (nome/CNPJ).
- **Ações:** criar, editar, suspender/ativar, ver detalhes, acessar como (impersonar — auditado).
- **Permissões:** `company:manage_all` (platform scope).

### Perfil da Empresa (empresa logada)
- **Objetivo:** editar dados do próprio tenant.
- **Abas:** Dados gerais, Endereços, Licença/Plano (read-only, da API Comercial), Aparência (logo).
- **Campos:** razão social, nome fantasia, CNPJ, e-mail, telefone, moeda, fuso, logo.
- **Botões:** salvar, adicionar endereço.
- **Permissões:** `company:read`, `company:update`.

---

## 5.4 Usuários

### Lista de Usuários
- **Tabela:** nome, e-mail, perfis, status, último login.
- **Filtros:** status, perfil, busca.
- **Ações:** convidar, editar, atribuir perfis, ativar/inativar/bloquear, resetar senha, revogar sessões, excluir (soft).
- **Permissões:** `user:read` (+ `user:create`, `user:update`, `user:delete`, `user:invite`).

### Criar/Editar Usuário
- **Campos:** nome, e-mail, telefone, perfis (multi-select), status, avatar, MFA (toggle).
- **Botões:** salvar, enviar convite.
- **Permissões:** `user:create` / `user:update`.

### Sessões / Dispositivos (do usuário)
- **Tabela:** dispositivo, IP, último uso, criada em.
- **Ações:** revogar sessão, revogar todas.
- **Permissões:** próprio usuário ou `user:manage_sessions`.

---

## 5.5 Perfis (Roles)

### Lista de Perfis
- **Tabela:** nome, escopo, nº permissões, nº usuários, sistema?.
- **Ações:** criar, editar, clonar, excluir (não-sistema).
- **Permissões:** `role:read` (+ create/update/delete).

### Editor de Perfil / Matriz de Permissões
- **Componentes:** árvore/accordion de recursos com checkboxes por ação (create/read/update/delete/...).
- **Campos:** nome, descrição, permissões.
- **Botões:** salvar, selecionar tudo por recurso.
- **Permissões:** `role:update`.

---

## 5.6 Clientes

### Lista de Clientes
- **Tabela:** nome, documento, e-mail, telefone, status, pedidos.
- **Filtros:** status, tipo (PF/PJ), tags, busca.
- **Ações:** criar, editar, ver detalhes, excluir (soft), exportar.
- **Permissões:** `customer:read` (+ create/update/delete/export).

### Detalhe do Cliente
- **Abas:** Dados, Endereços, Pedidos (histórico), Notas.
- **Permissões:** `customer:read`.

---

## 5.7 Produtos

### Lista de Produtos
- **Tabela:** imagem, nome, SKU, categoria, marca, preço, estoque, status.
- **Filtros:** status, categoria, marca, faixa de preço, estoque, busca.
- **Ações:** criar, editar, duplicar, ativar/arquivar, excluir (soft), importar/exportar CSV, ações em massa.
- **Permissões:** `product:read` (+ create/update/delete/import/export).

### Criar/Editar Produto
- **Abas:** Geral (nome, descrição, SKU, tipo), Preços (venda/comparação/custo), Organização (categorias, marca, tags), Variações (atributos + tabela de SKUs), Imagens (upload/ordenar/capa), Estoque (por depósito), SEO (título/descrição/slug), Dimensões (peso/medidas).
- **Botões:** salvar, salvar e continuar, publicar/arquivar.
- **Permissões:** `product:create` / `product:update`.

---

## 5.8 Categorias
- **Objetivo:** gerir a árvore de categorias.
- **Componentes:** árvore com drag-and-drop, painel de edição lateral.
- **Campos:** nome, slug, pai, descrição, imagem, ativo.
- **Ações:** criar, editar, reordenar, ativar/inativar, excluir.
- **Permissões:** `category:read` (+ create/update/delete).

## 5.9 Marcas
- **Tabela:** logo, nome, produtos, status.
- **Campos:** nome, slug, logo, ativo.
- **Ações:** criar, editar, ativar/inativar, excluir.
- **Permissões:** `brand:read` (+ create/update/delete).

---

## 5.10 Estoque

### Depósitos
- **Tabela:** nome, código, padrão?, status.
- **Ações:** criar, editar, definir padrão.
- **Permissões:** `warehouse:read` (+ create/update).

### Saldo de Estoque
- **Tabela:** produto/variante, SKU, depósito, quantidade, reservado, disponível, mínimo.
- **Filtros:** depósito, abaixo do mínimo, busca.
- **Ações:** ajustar (entrada/saída), ver histórico.
- **Permissões:** `inventory:read` (+ `inventory:adjust`).

### Movimentações
- **Tabela:** data, tipo, produto, quantidade, motivo, referência, usuário.
- **Filtros:** tipo, período, produto.
- **Permissões:** `inventory:read`.

---

## 5.11 Pedidos

### Lista de Pedidos
- **Tabela:** número, cliente, data, status, pagamento, total.
- **Filtros:** status, pagamento, período, cliente, busca.
- **Ações:** criar, ver detalhe, alterar status, cancelar, exportar.
- **Permissões:** `order:read` (+ create/update/cancel/refund/export).

### Detalhe / Editor de Pedido
- **Componentes:** dados do cliente, itens (adicionar/remover), resumo (subtotal/desconto/frete/total), cupom, frete, endereços, timeline de status, ações.
- **Botões:** salvar, aplicar cupom, calcular frete, avançar status, cancelar, gerar envio.
- **Permissões:** `order:update`, `order:cancel`, `order:refund`.

---

## 5.12 Cupons

### Lista de Cupons
- **Tabela:** código, tipo, valor, usos/limite, validade, status.
- **Filtros:** tipo, status, validade.
- **Ações:** criar, editar, ativar/inativar, excluir.
- **Permissões:** `coupon:read` (+ create/update/delete).

### Criar/Editar Cupom
- **Campos:** código, tipo, valor, pedido mínimo, limite total, limite por cliente, período, ativo.
- **Permissões:** `coupon:create` / `coupon:update`.

---

## 5.13 Fretes e Transportadoras

### Transportadoras
- **Tabela:** nome, documento, contato, status.
- **Ações:** criar, editar, ativar/inativar.
- **Permissões:** `carrier:read` (+ create/update/delete).

### Métodos de Frete
- **Tabela:** nome, tipo, transportadora, status.
- **Campos:** nome, tipo (fixo/peso/região/grátis/calculado), config, zonas (CEP de/até, preço, prazo).
- **Ações:** criar, editar, gerenciar zonas.
- **Permissões:** `shipping:read` (+ create/update/delete).

---

## 5.14 Financeiro *(desabilitado)*
- **Objetivo (futuro):** telas de contas e faturamento.
- **Estado:** item de menu visível porém desabilitado (tooltip "Em breve"); nenhuma rota.

---

## 5.15 Configurações
- **Objetivo:** parâmetros da empresa.
- **Abas:** Geral, Checkout, E-mail/SMTP, Notificações, Aparência/Tema, Segurança, API Keys.
- **Campos:** variam por aba (moeda, fuso, remetente SMTP, políticas, tema...).
- **Botões:** salvar por seção, testar conexão (SMTP).
- **Permissões:** `settings:read` (+ `settings:update`).

## 5.16 Integrações
- **Tabela:** provider, tipo, status, última sincronização.
- **Ações:** conectar, editar, testar, ativar/desativar, gerenciar webhooks/API keys.
- **Campos:** credenciais (mascaradas), config.
- **Permissões:** `integration:read` (+ create/update/delete).

## 5.17 Arquivos
- **Componentes:** grid/lista de arquivos, uploader (drag-drop) com barra de progresso.
- **Tabela:** preview, nome, tipo, tamanho, enviado por, data.
- **Filtros:** tipo, período, busca.
- **Ações:** upload, excluir, copiar URL.
- **Permissões:** `file:read` (+ `file:upload`, `file:delete`).

## 5.18 Auditoria
- **Tabela:** data, ator, ação, recurso, IP, traceId.
- **Filtros:** ator, ação, recurso, período.
- **Ações:** ver diff (before/after), exportar.
- **Permissões:** `audit:read`.

## 5.19 Logs
- **Tabela:** data, nível, mensagem, traceId, serviço.
- **Filtros:** nível, período, traceId.
- **Permissões:** `logs:read` (tipicamente admin).

## 5.20 Relatórios
- **Componentes:** seletor de relatório, filtros, gráficos, tabela, export.
- **Filtros:** período, dimensão (produto/categoria/cliente).
- **Ações:** gerar, exportar CSV/PDF.
- **Permissões:** `report:read`.

## 5.21 Notificações
- **Componentes:** dropdown no header + página completa.
- **Ações:** marcar como lida, marcar todas, preferências.
- **Permissões:** próprio usuário.

## 5.22 Perfil do Usuário (conta)
- **Abas:** Dados pessoais, Segurança (senha, MFA), Sessões.
- **Ações:** editar dados, trocar senha, ativar MFA, revogar sessões.
- **Permissões:** próprio usuário.
