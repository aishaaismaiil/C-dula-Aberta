# Handoff — Rumo Júnior (rumojunior.com)

## Objetivo
Diretório gratuito que liga psicólogos júnior a orientadores com vaga. Site estático (site/) + API serverless Vercel (api/, 11 funções, limite Hobby 12) + Supabase (zdochnihovnbfivylutv). Deploy automático em push para main.

## Estado atual (04-12-2026)
Tudo em produção. Último commit: chat ao vivo (c7829f5). Testes: `node tests/api.test.js` passa; Playwright mockado (scripts em /tmp, perdem-se).

## O que mudou nestas sessões
- Editar perfil completo, Definições, menu vertical no ícone do perfil (estilo LinkedIn), interruptor "Vaga" verde, "Guardar alterações" explícito em todo o lado (sem gravação automática).
- Seletor de várias áreas (sugestões + texto livre) e comboboxes com seta para áreas e localidades.
- Cédula em Editar perfil (privada, só escrita, mostra estado).
- Pedidos abertos a orientadores com vaga.
- **Chat ao vivo** substitui o formulário de pedido: júnior sem conta com ligação privada (conversa.html#token); 5 mensagens por pessoa; no limite o orientador decide partilhar o e-mail; se o e-mail já é público, o júnior vê logo a caixa "Abrir no meu e-mail" (mailto). Polling de 5 s.
  - API: api/conversa.js (júnior), api/pedidos.js (orientador). Front: site/chat.js, conversa.html/js, orientador.js e conta.js (abrirConversa).
  - Migrações 0009–0014 aplicadas. 0014 fechou o INSERT direto em pedidos (só iniciar_conversa, com limites).
- Privacidade atualizada (conversa, e-mail opcional).

## Não resultou / notas
- Logs Vercel Hobby só 1 h, não deu para confirmar a causa do problema da Filipa (provável toque no interruptor com auto-save, já mitigado).
- O Gmail ligado é pessoal; não lê rumojunior.pt@gmail.com.

## Falta / próximos passos
- BREVO_API_KEY na Vercel (sem ela não há avisos por e-mail; "Abrir no meu e-mail" é só mailto).
- SPF/DKIM/DMARC de rumojunior.com (registos Brevo + acesso Porkbun da Aisha).
- Verificar cédulas via OPP; decidir selo "verificado" público e se orientadores antigos têm de enviar cédula.
- Supabase: ativar leaked-password protection. Apagar registo de teste "Luana Santos" se quiser.
- Decidir se mantém pedidosAtivos:true sem alertas por e-mail.
- Júnior tem de guardar a ligação da conversa (único acesso).
- Filipa: perfil por pôr "Com vaga · 2" (a Aisha não confirmou).

## Sessão 2026-12-08 (conta de júnior + Premium)
- Objetivo: conta de júnior (e-mail+palavra-passe), perfil rico, estado (À procura / Em conversa / Já com orientador), acordo mútuo que desce 1 vaga, Premium (10 orientadores em vez de 2) via Stripe em TESTE.
- Feito: migrações 0017 (limite 2), 0018 (junior_perfis, acordo, RPCs), 0019 (premium_segredo, pagamentos, ativar_premium) aplicadas no Supabase. api/junior.js (perfil, voltar, apagar, checkout, webhook Stripe com assinatura; 12 funções = limite Vercel). site/junior.html+junior.js, botão Aceitar no chat (chat.js), menu "Entrar (júnior)", privacidade/termos atualizados, testes passam.
- Pendente (Aisha): env vars no Vercel: STRIPE_SECRET_KEY (sk_test_…), STRIPE_WEBHOOK_SECRET (whsec_…, endpoint https://rumojunior.com/api/junior, evento checkout.session.completed), PREMIUM_DB_SECRET (segredo gerado na tabela premium_segredo; falta pôr no Vercel), opcional PREMIUM_CENTS (300). BREVO_API_KEY. Depois redeploy.
- Por testar de ponta a ponta: registo júnior real, aceitar dos dois lados, pagamento com cartão de teste 4242 4242 4242 4242.
- Ideias: bolhas do chat real iguais às do topo; "Premium em breve" no site; post LinkedIn.


## Sessão 2026-12-19 — Atualização obrigatória de orientadores (em desenvolvimento)
- Branch GitHub: `feat/atualizacao-orientadores` (não fundida em `main`).
- Migração criada: `supabase/migrations/0026_atualizacao_orientadores.sql`.
- Colunas novas: modalidade da orientação, preço/unidade/condições, modalidade de atendimento e estado de atualização. O registo probatório (data, versão, origem e referência de prova) fica separado na tabela privada `orientador_aceitacoes`.
- RPC `aceitar_atualizacao_orientador`: grava a aceitação expressa do próprio orientador com data/versão/origem definidas pelo servidor.
- APIs existentes `eu`, `perfil`, `pedidos` e `juniores` estão a ser adaptadas, sem criar novas funções serverless.
- Atenção: NÃO aplicar a migração de produção nem fundir a branch antes de enviar o aviso aos orientadores. A coluna `atualizacao_orientador_concluida` começa a false para perfis existentes e irá bloquear pedidos/juniores depois da migração.
- Respostas por e-mail: exigir aceitação expressa. Depois, inserir/atualizar `public.orientador_aceitacoes` com `origem='email'` e referência do e-mail em `prova`; atualizar os campos públicos e `atualizacao_orientador_concluida=true` em `public.orientadores`. Não guardar prova na tabela pública.
- A comissão de 10% sobre o bruto e taxas Stripe adicionais só devem ser cobradas quando a funcionalidade de pagamentos estiver operacional; nada de cobrar agora.


## Nota técnica — integração da RPC de aceitação (19-12-2026)
- A RPC `aceitar_atualizacao_orientador` está limitada a `service_role`; o browser não a pode chamar diretamente.
- `api/perfil.js` valida a sessão pelo mecanismo existente e passa o `user_id` validado ao backend. É obrigatório configurar `SUPABASE_SERVICE_ROLE_KEY` no Vercel como variável server-only (sem prefixo NEXT_PUBLIC e sem devolvê-la ao cliente).
- A função usa esse ID para localizar o registo ativo e apenas atualiza esse perfil. Antes de ativar, verificar que o mecanismo `L.session` devolve `s.user.id` a partir do token validado.
- Não executar a migração de produção nem fundir a branch antes de enviar os e-mails aos orientadores e validar os termos finais.


## Requisito de ambiente antes da ativação
- Adicionar no Vercel (Production e Preview) a variável server-only `SUPABASE_SERVICE_ROLE_KEY`, com a service-role key do projeto Supabase. Nunca usar prefixos `NEXT_PUBLIC_`, nem colocar a chave no HTML/JS do cliente.
- A RPC de aceitação só concede `EXECUTE` a `service_role`; a API `api/perfil.js` valida primeiro a sessão com `L.session` e passa o UID validado (`s.uid`).
- Testar a aceitação no Preview antes de qualquer merge. A migração ainda não foi aplicada no Supabase.


## Refatoração de API — routers (19-12-2026)
- API consolidada em 6 funções Vercel: `conta`, `vagas`, `junior`, `checkout`, `cv`, `admin`.
- Handlers internos em `server/handlers/`; bibliotecas partilhadas em `server/lib/`. Não adicionar handlers isolados em `api/`.
- URLs antigas mantidas por rewrites em `vercel.json`: login, registo, logout, recuperar, nova-password, eu, criar-ficha, perfil, pedidos, juniores e conversa.
- `/api/junior` permanece como endpoint público original para conta de júnior, webhook Stripe e cron. A configuração mantém `bodyParser:false` para preservar o corpo bruto do webhook.
- `/api/checkout` disponibiliza o mesmo handler para checkout/webhook/cron em integrações futuras; não alterar o endpoint webhook já configurado no Stripe sem reconfigurar o Stripe.
- `/api/cv` mantém o acesso de utilizador; `/api/admin` encaminha para o mesmo handler, que só executa ações `admin_*` depois da autorização RPC.
- A migração 0026 continua por aplicar; nenhuma alteração à base de dados ou produção foi feita nesta refatoração.
