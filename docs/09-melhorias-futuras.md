# 9. Melhorias Futuras (Roadmap)

Separadas por fase. Cada item já tem "gancho" na arquitetura atual (feature flags na API Comercial, tabelas de integração, outbox de eventos) para entrar sem refatoração estrutural.

## Fase 2 — Comercial & Faturamento
- **Módulo Financeiro** (contas a pagar/receber, conciliação).
- **Assinaturas & Cobrança** do SaaS (billing por plano/seats) — a API Comercial já isola a base.
- **PIX** e gateways de pagamento (Stripe, Mercado Pago, PagSeguro) para pedidos.
- **Notas Fiscais (NF-e/NFC-e)** e integração fiscal.
- **Boletos** e split de pagamento.

## Fase 3 — Canais de venda
- **Marketplace** (Mercado Livre, Amazon, Shopee, Magalu) — sync de catálogo/pedidos/estoque.
- **Loja online (storefront)** pública headless consumindo a API.
- **Marketplace B2B** (catálogo/atacado por empresa).
- **Aplicativo Mobile** (React Native) para gestão e/ou vendas.
- **PDV / Frente de caixa** offline-first.

## Fase 4 — Inteligência & Crescimento
- **IA:** recomendação de produtos, descrição automática, previsão de demanda, antifraude, busca semântica, assistente de suporte.
- **CRM:** funil, segmentação avançada, campanhas.
- **Programa de Fidelidade:** pontos, cashback, níveis.
- **Cupons avançados:** regras compostas, combos, gatilhos automáticos.
- **Relatórios avançados / BI:** dashboards customizáveis, exportação agendada, data warehouse.

## Fase 5 — Integrações & Ecossistema
- **ERP** (Bling, Tiny, Omie, SAP) — sincronização bidirecional.
- **Frete calculado real** (Correios, Melhor Envio, transportadoras via API).
- **E-mail marketing / automação** (RD, Mailchimp).
- **Chat / Atendimento** (WhatsApp Business, chat ao vivo, chatbot).
- **Webhooks avançados** com retry/backoff, assinaturas por evento, DLQ.
- **Marketplace de plugins/apps** de terceiros.

## Fase 6 — Plataforma & Operação
- **Migração para MySQL** (já previsto na modelagem) e read replicas.
- **Mensageria dedicada** (Kafka/RabbitMQ) substituindo o outbox in-process.
- **Cache distribuído** (Redis) para sessões, rate limit e agregações.
- **Object storage** (S3/R2) para arquivos, com CDN e antivírus.
- **Observabilidade** (OpenTelemetry, Grafana, Sentry), tracing distribuído.
- **Multi-região / alta disponibilidade**, autoscaling, blue-green deploy.
- **MFA obrigatório configurável**, SSO/OAuth (Google/Microsoft), SAML.
- **LGPD:** portal de consentimento, exportação/apagamento de dados do titular.
- **Sandbox / ambiente de testes** por empresa e **API pública** documentada (OpenAPI).
- **i18n / multi-moeda / multi-idioma** completo.

## Itens desabilitados hoje (prontos para ligar)
- **Financeiro** — item de menu desabilitado (feature flag `financial`).
- **Marketplace** — feature flag `marketplace`.
- **MFA** — schema pronto (`mfa_enabled`, `mfa_secret`).
- **Object storage** — campo `storage` em `files` (`local|s3`).
- **Fila real** — interface de eventos já abstraída (outbox → publisher plugável).
