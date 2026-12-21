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

## Sessão 2026-12-17 a 19 (Programa de Parceiros / creators)
### Objetivo
Recrutar creators (UGC) que promovem o Rumo Júnior e ganham só comissão (sem pagamento por vídeo), com vídeos que a Aisha também possa republicar. Comunidade dentro da app fica para depois.

### Estado atual
- Planos no site (já em produção): Grátis (contactar até 2 orientadores), Premium 5 € (único, 12 meses, até 10 orientadores, favoritos, alertas, avaliação escrita do CV), Plus 12 € (tudo do Premium + radar de vagas, painel de candidaturas, versão melhorada do CV). Orientadores só têm perfil grátis.
- Regras do programa (como estão no formulário): 30% do valor que o Rumo Júnior recebe de cada plano pago comprado pelo link do creator, já depois das taxas de pagamento (IVA por decidir); Plus grátis para o creator; pagamento mensal por transferência (a Aisha paga à mão, o Claude nunca mexe em dinheiro); aberto a todos, Psicologia valorizada mas não obrigatória.
- Formulário Tally PUBLICADO: https://tally.so/r/laAAkW (formId laAAkW, "Candidatura: Parceiros Rumo Júnior"). Editar em tally.so/forms/laAAkW/edit. Tem consentimento RGPD com ligação à Política de Privacidade, pergunta sobre republicação dos vídeos (3 opções), página de agradecimento, cores do site, um envio por e-mail. Alterações de conteúdo só ficam em produção depois de republicar.
- Primeira candidatura: Luana Ferreira de Oliveira (Instagram luana.oliveira.psi, menos de 500 seguidores, já fez ou está a fazer o APJ, aceitou republicação com crédito). Atenção: o e-mail que ela escreveu tem um erro (".con" no fim); a Aisha tem de confirmar o endereço certo.
- Rascunho no Gmail (por enviar, sem destinatário): "Rumo Júnior: confirmação dos detalhes e primeiro vídeo" (id do rascunho r-7887725876054719405). A Aisha envia, o Claude não envia.
- Materiais feitos: campanha de recrutamento (texto longo e versão para marketplaces), imagens 16:9 e quadrada (perdem-se em /tmp), texto curto para grupos de WhatsApp (já entregue na conversa).

### O que mudou nesta sessão
- Nenhum ficheiro do repositório foi alterado (só este handoff.md).
- Criado e configurado o formulário Tally (campos opcionais, idioma pt, botão "Enviar candidatura", estilo).
- Texto do formulário corrigido para "30% do valor que o Rumo Júnior recebe… depois das taxas de pagamento".
- Criado o rascunho de e-mail para a Luana.

### O que não resultou
- Chrome em collabstr.com: a extensão não tem acesso ao site, por isso não deu para escolher a plataforma no formulário de campanha. Aisha decidiu não pagar por plataformas (dois dos sites são pagos) e recrutar por canais grátis.
- Procura de "GrowNow" não encontrou a ferramenta.
- O Gmail ligado é pessoal e não tinha nenhuma resposta da Luana; a candidatura veio pelo Tally.
- Não foi verificado: se a Collabstr aceita campanhas só com comissão; preços exatos das plataformas; percentagem exata das taxas do Stripe.

### Próximos passos (por ordem)
1. Construir o rastreio de comissões (bloqueador): ligação `rumojunior.com/?ref=nome` guardada ~30 dias no browser, associada à compra depois de o Stripe confirmar o pagamento, registo de vendas (reembolso cancela comissão), página privada da Aisha com totais por creator (a pagar/pago) e página do creator só com as vendas dele. Máximo 12 funções na Vercel Hobby (já são 12): juntar rotas em funções existentes. Antes de construir: pesquisar GitHub/Hugging Face e aprovar o design com a Aisha.
2. Página "Programa de parceiros" no site + acordo curto em PT com a regra dos 30% e um exemplo em números (decidir IVA).
3. Atualizar a Política de Privacidade para candidaturas de creators (nome, e-mail, perfil) e, se houver comissões, termos do programa.
4. Aisha: confirmar o e-mail da Luana e enviar o rascunho; ativar aviso por e-mail das candidaturas no Tally; fazer uma candidatura de teste e apagá-la; confirmar regras dos grupos de WhatsApp antes de divulgar.
5. Não prometer link nem painel a creators até o rastreio existir.
6. Depois: desenho da comunidade na app (Q&A, moderação, denunciar/bloquear, regras, Termos/Privacidade), 10 guiões de TikTok educativo, app tipo planeador de conteúdo (só depois de ver GitHub/HF e aprovar design).

### Em aberto de antes
- Verificar pagamento Stripe (Rute pendente) e testar um pagamento Plus real de ponta a ponta (precisa do e-mail da conta de teste).
- Rascunhos por enviar no Gmail: ABCReal (r4864817105567512103), Notários, OSAE, ROC, cliapsi.
- Autenticação do domínio na Brevo, SPF/DKIM/DMARC, Search Console, leaked-password protection no Supabase, apagar perfil de teste "Maria", Analytics + links UTM, rever em telemóvel a área do orientador, chat e entrar.
- Fechar o separador do Chrome 188391270 se ainda estiver aberto.

### Limites que se mantêm
- O Claude não escreve chaves/IBAN/dados de cartão em campos nem recebe isso no chat; a Aisha cola as chaves do Stripe na Vercel e faz reembolsos e movimentos de dinheiro no Stripe.
- Mensagens a terceiros só por rascunho; a Aisha envia. Contactos a frio só a organizações/endereços institucionais, nunca a profissionais individuais. Em e-mails a Ordens/clínicas/anfitriões não mencionar gratuitidade, comissões ou custos.
- O URL de admin do LinkedIn é só para a Aisha.

## Sessão 2026-12-21 — Testes locais da branch feat/atualizacao-orientadores
### Objetivo
Validar localmente o código da atualização obrigatória de orientadores, sem custos e sem tocar na produção.

### Estado atual
- Branch `feat/atualizacao-orientadores` no commit `6ac4d73` (local e GitHub). `main` intacto em `1bdf548`, sem merge e sem deploy de produção.
- `node tests/api.test.js` passa. `node tests/atualizacao-orientadores.test.js` (novo) passa. Node 22.23.5, Git 2.43.0.
- Seis funções em `api/` (admin, checkout, conta, cv, junior, vagas); 11 rewrites em `vercel.json` válidos; todas as chamadas `/api/...` do site têm rota.
- Migração `0026_atualizacao_orientadores.sql` NÃO aplicada (última na Supabase: `0025_definir_estado_junior`, confirmado só em leitura).

### O que mudou nesta sessão
- Novo `tests/atualizacao-orientadores.test.js`: rotas e limite de 12 funções, aceitação obrigatória (503 sem chave de serviço, 401 sem sessão, UID vindo do Auth, chave nunca exposta, só `true` conta como consentimento), bloqueio 428 em pedidos e júniores, webhook Stripe (assinatura, replay, não pago, plano, testes), ausência de segredos no código, segurança da migração (leitura do ficheiro).
- `.github/workflows/testes-api.yml` corre também o teste novo.
- Verificado com 3 erros introduzidos de propósito numa cópia temporária: os testes apanharam os três.
- Nenhum código da aplicação foi alterado (não havia erros a corrigir).

### O que não resultou / notas
- Sem erros encontrados nos testes existentes. O repositório mudou de endereço: https://github.com/aishaaismaiil/C-dula-Aberta.git (o push funciona, mas convém atualizar o remote).
- Não foi verificado o resultado do CI no GitHub após o push.

### Não foi possível testar localmente
- Login/JWT reais da Supabase Auth e a RPC com a chave de serviço; RLS e permissões reais; a RPC a correr em Postgres (migração por aplicar).
- Webhook Stripe real (CLI em modo teste), e-mail de aviso (Brevo), ecrã de aceitação no browser e os 5 testes de vibe coding.

### Próximos passos antes de ativar a atualização obrigatória
1. Deploy e migração 0026 têm de ir juntos (sem a migração, `meu_perfil` não traz a flag e todos os orientadores ficam bloqueados com 428), e só depois de enviado o aviso por e-mail.
2. A Aisha define `SUPABASE_SERVICE_ROLE_KEY` no Vercel (só servidor); sem ela a aceitação dá 503.
3. Ensaiar migração e fluxo completo numa base local ou projeto Supabase gratuito separado.
4. A 0026 não é idempotente (`create policy`): aplicar uma só vez e por inteiro.
5. Preparar forma de desligar o bloqueio se correr mal.
6. Rever `termos.html` e a política de privacidade (versão `rj-orientadores-v1-2026-12-19`) e testar com um orientador de teste.
7. Ver o resultado do CI e da pré-visualização da Vercel para a branch.

### Limites que se mantêm nesta tarefa
Não aplicar migrações, não alterar dados de produção, não fazer merge para `main`, não fazer deploy de produção, não criar projetos/branches pagos na Supabase, não expor chaves.
