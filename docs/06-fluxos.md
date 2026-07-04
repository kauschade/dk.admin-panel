# 6. Fluxos

Notação: cada fluxo lista atores, pré-condições, passos e regras/consistência. Operações críticas usam **Idempotency-Key** e geram **audit_log**.

## 6.1 Cadastro de Empresa (onboarding)
1. Platform Admin (ou signup) informa dados da empresa + admin inicial.
2. Valida CNPJ na **API Comercial** (formato, dígitos, situação; cache).
3. Cria `companies` (status `active`) + endereço.
4. Cria licença na Comercial (plano padrão, `seats`, features).
5. Cria usuário admin (Argon2), atribui role `Company Admin`.
6. Dispara convite/e-mail de boas-vindas. Audit log.
- **Regras:** CNPJ único; rollback se qualquer etapa falhar (transação + saga entre serviços).

## 6.2 Cadastro/Convite de Usuário
1. Admin da empresa cria usuário e escolhe perfis.
2. **API Comercial** valida limite de `seats` (usuários ativos < permitido). Se excede → bloqueia.
3. Cria `users` (status `invited`, sem senha) + `user_invitations` (token hasheado, expira).
4. Envia e-mail com link de convite.
5. Usuário abre link → define senha → status `active`, `accepted_at`.
- **Regras:** e-mail único por empresa; token single-use e expirável.

## 6.3 Login
Ver detalhe em [Arquitetura §1.6](./01-arquitetura-geral.md#16-fluxo-de-login).
1. Credenciais → rate limit → busca usuário → Argon2 verify.
2. Comercial: empresa ativa + licença válida.
3. (MFA se habilitado).
4. Cria sessão, emite access (JWT) + refresh (cookie httpOnly, rotativo).
5. Audit log de login.
- **Falha:** resposta genérica, incremento de tentativas, lockout temporário após N falhas.

## 6.4 Refresh / Logout
- **Refresh:** valida refresh (hash, não revogado, não reusado) → rotaciona → novo par. Reuso detectado → revoga família + alerta.
- **Logout:** revoga refresh + blacklist do access (`jti`). **Logout-all:** incrementa `token_version` (invalida todos).

## 6.5 Cadastro de Produto
1. Usuário cria produto (rascunho).
2. Define tipo (simples/variável); se variável, cria atributos → gera variantes (SKUs).
3. Upload de imagens (validação MIME/tamanho) → vincula.
4. Define preços, categorias, marca, SEO, dimensões.
5. Define estoque inicial por depósito → gera `inventory_movements` (entrada).
6. Publica (status `active`). Audit log + evento `product.created`.
- **Regras:** SKU/slug únicos por empresa.

## 6.6 Compra / Criação de Pedido
1. Cria pedido (`draft`) para um cliente; adiciona itens (snapshot de preço/nome/SKU).
2. Aplica cupom → valida (ativo, período, mínimo, limites) → calcula desconto.
3. Calcula frete (método + zona por CEP).
4. Confirma pedido (`pending`) com **Idempotency-Key**:
   - Reserva estoque (`inventory_movements type=reserve`; `reserved += qty`).
   - Registra `coupon_redemptions` (incrementa uso com controle de concorrência).
   - Gera `number` sequencial via `sequences`.
5. Estado de pagamento manual (`payment_status`; sem gateway agora). Ao marcar `paid` → status `paid`.
- **Regras:** valida disponibilidade (`available >= qty`); idempotência evita pedido duplicado; transação garante atomicidade.

## 6.7 Processamento / Separação
1. Pedido `paid` → `processing`.
2. Baixa definitiva de estoque: converte reserva em saída (`type=out`, libera `reserved`, reduz `quantity`).
3. Gera `shipments` (transportadora, tracking).
- **Regras:** transição só a partir de `paid`.

## 6.8 Entrega
1. `shipped` (registra `shipped_at`, tracking) → cliente notificado.
2. `delivered` (registra `delivered_at`).
- **Regras:** transições válidas conforme máquina de estados; cada mudança → `order_status_history` + audit.

## 6.9 Cancelamento
1. Solicitado em `pending/paid/processing`.
2. Libera reservas ou repõe estoque (`type=release`/`in` conforme fase).
3. Reverte uso de cupom (decrementa).
4. Status `canceled` (`canceled_at`). Audit log.
- **Regras:** não cancela `shipped/delivered` (usar estorno/devolução).

## 6.10 Estorno / Devolução (refund)
1. Pedido pago/entregue → solicita estorno (total/parcial).
2. Ajusta estoque (retorno de itens, opcional).
3. `payment_status=refunded`, status `refunded`. Audit + evento.
- **Permissão:** `order:refund`.

## 6.11 Ajuste de Estoque
1. Usuário lança ajuste (entrada/saída) com motivo.
2. Gera `inventory_movements`; recalcula `quantity/available`.
3. Se cruzar `min_stock` → notificação de estoque baixo.
- **Regras:** movimentações imutáveis; saldo nunca negativo (validação).

## 6.12 Upload de Arquivo
1. Cliente envia arquivo (multipart).
2. Valida: tamanho ≤ limite, **MIME real** (magic bytes, não só extensão), extensão permitida.
3. Gera nome randômico, calcula checksum, grava em storage isolado por empresa.
4. Cria `files`; vincula à entidade. Audit.
- **Segurança:** sem execução; storage fora do webroot; antivírus (futuro).

## 6.13 Gestão de Permissões (RBAC)
1. Admin cria/edita role → seleciona permissões (matriz).
2. Atribui role a usuários.
3. Mudança incrementa `token_version` dos usuários afetados → força re-login/refresh (permissões atualizadas no próximo token).
- **Regras:** roles de sistema imutáveis; não remover a última role admin.

## 6.14 Validação Comercial (transversal)
Antes de operações sensíveis, a Plataforma consulta a Comercial:
- Criar usuário → checa `seats`.
- Login → empresa ativa + licença válida.
- Usar feature → `company_feature_overrides`/`plan_features`.
- **Resiliência:** cache + circuit breaker; indisponibilidade → nega operações sensíveis, permite leitura.

## 6.15 Auditoria (transversal)
Toda ação de escrita relevante grava `audit_logs` (ator, ação, recurso, before/after, IP, traceId) na mesma transação do caso de uso, via decorator/middleware na camada de aplicação.
