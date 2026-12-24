# Pagamentos de orientação — preparação e ativação

## Estado de segurança

A integração Stripe Connect está implementada na branch, mas permanece desligada por defeito. Não ativar cobranças enquanto os termos finais não forem revistos e aceites expressamente. A estrutura desta branch ainda não foi aplicada à base de dados de produção.

## Modelo de cobrança

- Checkout de cobrança direta na conta Stripe Connect do/a orientador/a.
- Comissão da plataforma: 10% do valor bruto.
- As taxas de processamento Stripe são cobradas pela Stripe à conta conectada.
- O webhook consulta a transação Stripe e regista a taxa efetiva e o valor líquido estimado do/a orientador/a.
- Apenas acordos com aceitação de ambas as partes e classificados como posteriores à atualização podem iniciar checkout.
- O júnior tem de estar autenticado e aceitar as condições antes de criar checkout.
- A conta do/a orientador/a tem de ter pagamentos e transferências ativos e aceitar a versão de termos configurada.

## Variáveis de ambiente Vercel

Configurar em Preview primeiro e depois em Production, apenas quando aprovado:

- `STRIPE_SECRET_KEY`: chave secreta Stripe da plataforma.
- `STRIPE_CONNECT_WEBHOOK_SECRET`: segredo de assinatura do endpoint de webhooks Connect.
- `SUPABASE_SERVICE_ROLE_KEY`: chave de serviço Supabase usada exclusivamente pelo webhook para atualizar o livro de pagamentos.
- `ORIENTACAO_PAGAMENTOS_ATIVOS`: manter ausente ou `0` até à aprovação; mudar para `1` só na ativação.
- `STRIPE_ACEITAR_TESTE`: usar `1` apenas em testes com chaves e eventos de teste.
- `SITE_URL`: origem canónica do site, por exemplo `https://rumojunior.com`.

Nunca colocar chaves secretas no frontend, em ficheiros versionados ou em mensagens.

## Webhook Stripe Connect

Configurar um endpoint de eventos de contas conectadas para:

`https://rumojunior.com/api/junior`

Eventos usados:
- `account.updated`
- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`
- `charge.refunded`

Copiar o signing secret desse endpoint para `STRIPE_CONNECT_WEBHOOK_SECRET`. O webhook usa também `SUPABASE_SERVICE_ROLE_KEY`; sem essa variável, devolve erro e não marca pagamentos como concluídos.

## Sequência de ativação

1. Aplicar e testar as migrações 0029, 0030 e 0031 numa base de dados de staging isolada.
2. Rever os avisos de segurança Supabase e testar denúncia, ocultação, restauro e permissões com contas não administrativas.
3. Configurar a conta Connect e os webhooks Stripe em modo de teste.
4. Publicar a versão final dos termos de pagamento, reembolsos, cancelamentos, identificação do prestador e tratamento de disputas. A página atual continua identificada como rascunho.
5. Definir a versão dos termos na configuração interna com pagamentos ainda desativados. A ativação administrativa exige também confirmação explícita de que os termos foram aprovados.
6. Cada orientador/a remunerado/a deve ligar a sua conta Stripe e aceitar expressamente essa versão.
7. Testar checkout, webhook, duplicação de eventos, falhas, expiração e reembolsos em modo de teste.
8. Só depois de validação jurídica, contabilística e técnica, ativar a flag na base de dados com a confirmação de termos aprovados e a variável Vercel.

A função de ativação recusa ligar pagamentos se algum/a orientador/a ativo/a com orientação remunerada não tiver uma conta Stripe operacional e a aceitação da versão de termos configurada.

## Reembolsos

A integração regista eventos de reembolso recebidos da Stripe, incluindo o montante reembolsado e a identificação do reembolso. Ainda não existe um painel próprio para iniciar reembolsos nem uma política final aprovada. Até essa parte ser definida, não anunciar a funcionalidade de pagamentos como operacional.

## Migrações e produção

As migrações desta branch são alterações novas. Não as aplicar diretamente na base de dados de produção antes de validar staging e confirmar o plano de migração. O Preview atual utiliza a configuração Supabase já existente; funcionalidades dependentes destas migrações não ficam funcionais até serem aplicadas numa base de dados de teste.
