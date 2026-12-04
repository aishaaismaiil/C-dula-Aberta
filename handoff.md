# Handoff — Rumo Júnior (1 dez 2026, tarde)

## Objetivo
Diretório gratuito e independente que liga psicólogos/as em Ano Profissional Júnior (APJ) a orientadores/as com vaga: o orientador atualiza o seu estado, o júnior pede orientação ou deixa um perfil. Sem comissões nem anúncios.

## Estado atual
- Supabase "Cedula aberta" (ref zdochnihovnbfivylutv): migrações 0001–0004 aplicadas (esquema, interessados, contas/júniores/limite de tentativas, `pode_registar`). Testado como anon: não lê e-mails, pedidos, júniores nem tentativas; criar/apagar perfil de júnior e duplicados funcionam.
- **Migração 0005 APLICADA em 2 dez (autorizada pela Aisha; pg_cron agendado às 03:17).** Antes: não aplicada: o classificador do modo automático recusou (ativa `pg_cron` e agenda a limpeza diária). Sem ela, `limpar_dados_antigos()` não corre sozinha e a promessa dos 12 meses não se cumpre. Tem de ser a Aisha a autorizar (ou ativar a extensão Cron no painel e agendar). A 0005 também troca o e-mail em claro por md5 no limite de tentativas dos perfis de júnior.
- `api/` (Vercel Functions, sem dependências): login, registo, recuperar, nova-password, logout, eu, perfil, pedidos, juniores. Cookies HttpOnly/Secure/SameSite=Strict; cabeçalho X-RJ + origem; limite 8/15 min na base de dados (falha fechada); registo só para e-mails já na lista de orientadores; e-mail do júnior só vai ao navegador depois de aceite. `node tests/api.test.js` passa.
- `site/`: lista pública, filtros, detalhe, pedidos (desligados), avisos, formulário de perfil de júnior (desligado: `juniorAtivo:false`), `apagar.html`, `orientadores.html` + `orientador.js` (entrar, criar conta, recuperar, separadores Estado/Pedidos/Júniores, diálogo de vagas ao aceitar/remover, pergunta de avisos só depois da 1.ª atualização). Testado com Chrome e API simulada (390 px): fluxo completo sem erros de JS.
- Textos legais atualizados (júniores, cookies, dados de segurança, origem dos dados dos orientadores) e HTML regenerado com `python3 scripts/gerar_legal.py`.

## Por fazer antes do lançamento
1. ~~E-mails dos orientadores~~ **Feito (1 dez, tarde)**: os 12 orientadores têm o e-mail guardado na coluna `email` (copiado do remetente das respostas, nunca das pré-visualizações de pesquisa do Gmail, que retiram os pontos dos endereços). `mostrar_email` está a `false` em todos. Faltam Diana Couto (diana.a.couto@hotmail.com) e Carla Sousa (carlagoncalvesesousa@gmail.com) até confirmarem.
2. Supabase → Authentication (Site URL e Redirect URLs já feitos; falta SMTP): manter "Confirm email" ligado, palavra-passe mínima 10, Site URL = domínio final, **SMTP próprio** (Resend ou Gmail) para os e-mails de confirmação/recuperação, e acrescentar o domínio aos Redirect URLs.
3. ~~Vercel + domínio~~ **Feito (2 dez)**: site em https://rumo-junior.vercel.app; domínio **rumojunior.com** comprado no Porkbun (a Aisha), adicionado ao projeto Vercel (com www → apex) e DNS no Porkbun (A 216.198.79.1 + CNAME www); Vercel confirma configuração válida. Redirect URLs/Site URL do Supabase já atualizados pela Aisha para o domínio novo (mantidos os do vercel.app).
4. ~~Autorizar a migração 0005~~ Feito.
5. Quando o primeiro orientador entrar: `pedidosAtivos:true` e `juniorAtivo:true` em `site/config.js`.
6. Textos legais: alojamento (Vercel) já nomeado (1 dez, noite); falta rever. Verificar a marca "Rumo Júnior" (INPI, dns.pt, TMview, redes).
7. Avisos por e-mail ainda não são enviados (a interface diz isso mesmo). Foto: ainda não há upload (Supabase Storage).

## O que não resultou
- Primeira tentativa de `apply_migration` expirou à espera de confirmação (funcionou à segunda).
- Gate do classificador na 0005 (ver acima).

## Contactos e divulgação
- Mensagens (e-mail/LinkedIn) para orientadores e para júniores redigidas. Decisão da Aisha: contactar o PsiHubPT só depois de o site estar no ar, com e-mail transparente sobre a origem da lista de contactos. Sem receita por agora: lançar gratuito.


## Próximo (2 dez, 17h)
- Brevo: autenticar o domínio rumojunior.com (registos DKIM/código no DNS do Porkbun), criar remetente ola@rumojunior.com e chave SMTP nova (nunca no chat); ligar em Supabase → Authentication → SMTP (smtp-relay.brevo.com:587) e subir o limite de e-mails para ~100/h.
- Porkbun tem reencaminhamento de e-mail (MX fwd1/fwd2): criar ola@rumojunior.com → rumojunior.pt@gmail.com.
- Confirmar que https://rumojunior.com abre; testar registo de um orientador ponta a ponta; só depois convidar orientadores e acrescentar o link aos 3 rascunhos de Gmail.
- Atualizar a política de privacidade/termos com o domínio final se mencionarem o endereço.
- Ficha do orientador e conta de júnior: desenhar ecrãs para aprovação antes de código.


## 2 dez 2026 (noite)
- Segurança: migração 0006 aplicada (criar_perfil_junior fechada; pode_registar e registar_tentativa com teto global). Ao abrir o fluxo de júnior, voltar a dar `grant execute` (ver comentário na migração).
- Privacidade: Brevo e Porkbun nomeados; INPI verificado pela Aisha; termos atualizados.
- Pendente: ligar 'leaked password protection' no Supabase; confirmar que rumojunior.com abre; juntar link e frase do spam aos 3 rascunhos; só publicar orientadores que responderam que sim.

## 3 dez 2026
- Apagados linha de teste e utilizadora de teste. 16 orientadores ativos (nenhum com conta ligada ainda).
- ligar_conta liga a conta ao orientador existente pelo e-mail (sem duplicados).
- api/_aviso.js: aviso por e-mail ao júnior quando o pedido é aceite/recusado. Precisa de BREVO_API_KEY no Vercel (a Aisha adiciona).
- 16 rascunhos Gmail para orientadores criados (não enviados).
- Lista no telemóvel compactada (2 linhas por orientador, filtros numa linha com scroll).
- Falta: leaked password protection no Supabase; abrir juniorAtivo/pedidosAtivos depois dos primeiros logins; atualizar os 3 rascunhos antigos.

## 3 dez 2026 (tarde) — modelo de receita e e-mails a clínicas
- Decisão: gratuito para júniores e orientadores (o que já existe não passa a ser pago); dinheiro, se vier, de entidades com aviso de 30 dias. Sem comissões por orientação (não verificável, implica intermediar pagamentos). Termos e rodapé atualizados.
- Ecrã de consentimento RGPD antes do registo de orientadores (já em produção).
- 8 rascunhos Gmail para clínicas de todo o país (Barcelos, Portimão, Maia, Aveiro, Viana do Castelo x2, Ponte de Lima, Luso), não enviados; texto diz que o envio de pedidos pelos júniores abre "em breve".
- Conta da Thaysa Araujo confirmada à mão (Hotmail aceitou o e-mail mas ficou retido). Pedro Taborda ainda não criou conta.
- Antes de abrir júniores: medir 6–8 semanas, limite de 3 pedidos pendentes, 10 conversas com pessoas reais, consultar INPI e contabilista.
- Por fazer (Aisha): BREVO_API_KEY na Vercel, proteção de passwords comprometidas no Supabase, SPF/DKIM/DMARC no Brevo.

## 4 dez 2026 (manhã) — bug ao guardar o perfil (orientadores)
- Sintoma (Tiago Estêvão): "não consigo mostrar o e-mail nem mudar o estado sem vaga". Causa: `api/perfil.js` fazia PATCH com `user_id=eq.…` e pedia a linha completa de volta; o papel `authenticated` não tem SELECT em user_id, email, mostrar_email, avisos_email, logo dava 42501 "permission denied". Afetava TODOS os orientadores.
- Correção: obter o `id` via rpc `meu_perfil`, PATCH por `id` com `select=id`, reler via `meu_perfil`. Mesmo defeito corrigido em `api/pedidos.js` (nome do orientador no aviso ao júnior).
- NÃO resolver com GRANT SELECT (expunha e-mails). Regra: nunca filtrar nem devolver colunas privadas pelo papel authenticated; usar `meu_perfil`.
- Por testar em produção depois do deploy: guardar "aberto", "vagas" e "mostrar e-mail" com a conta de um orientador real.

## 4 dez 2026 (manhã) — registo aberto para orientadores novos
- Decisão da Aisha: qualquer orientador cria conta e fica ativo de imediato (sem aprovação manual; ela achou que dava trabalho a mais).
- Fluxo: Criar conta (e-mail+password) → confirma e-mail → entra → sem ficha ligada aparece "Cria o teu perfil" (nome, cidade, zonas N/C/L/S, área, consentimento) → rpc `criar_perfil_orientador` (migração 0007, SECURITY DEFINER, só `authenticated`) cria a ficha com o e-mail da conta, `consentimento_origem='registo no site'`.
- `api/registo.js` já não usa `pode_registar` (a função fica, sem uso). Limites: por IP+e-mail e por IP (8/15 min cada). Nova função Vercel: `api/criar-ficha.js` (10 no total, limite Hobby 12).
- Risco aceite: perfis falsos e envio de e-mails a estranhos (quota Brevo). Mitigação: rever fichas com `consentimento_origem='registo no site'` periodicamente e confirmar na OPP; ligar BREVO_API_KEY/SPF/DKIM.
- Ficha de teste: "Teste Orientador (apagar)" (tasmiya.ismail07+teste@gmail.com) — apagar depois do teste.
- (4 dez, 09:50) Formulário "Cria o teu perfil" refeito numa só página: distritos (botões), localidades (308 municípios por distrito em `site/localidades.js` + pesquisa + texto livre), área (sugestões), interruptor de vagas que mostra o contador, "mostrar e-mail" e consentimento. Migração 0008 (`criar_perfil_orientador` com 8 parâmetros). Ilhas não têm zona no filtro N/C/L/S. Ecrã testado em Chrome (Playwright) com a API simulada.
- (4 dez, 10:10) Separador "O meu estado": passou a duas colunas (≥900 px) com o cartão "Assim te veem os juniores" à direita (por baixo no telemóvel), que atualiza a cada gravação. Ao ligar "Com vaga" grava vagas=1 se ainda não havia número. "Mais opções" (mostrar e-mail) abre por defeito. `.app` alargado para 1040 px.
- PENDENTE: migração 0009 (políticas de pedidos/juniores/avisos sem ler `orientadores.user_id`; funções `meu_orientador_id()` e `sou_orientador_ativo()`) — o Supabase pediu confirmação e não foi aplicada. Sem ela, GET /pedidos e /juniores dão 403 (hoje sem efeito, listas vazias; resolver antes de abrir os júniores). SQL em supabase/migrations/0009_politicas_sem_user_id.sql (não aplicada); reaplicar com a Aisha presente.
- (4 dez, 10:45) Pedido da Aisha: em vez da coluna à direita, só um ícone de perfil (iniciais) no canto superior direito do cabeçalho. Clicar abre "O meu perfil" (pré-visualização pública + Fechar + Sair). O botão "Sair" saiu do cabeçalho. Layout de duas colunas removido; `.app` volta a 720 px.
- (4 dez, 10:55) Cabeçalho do orientador com 3 ícones à direita: mensagens (abre "Pedidos", contador de pendentes), notificações (diálogo calculado a partir do estado: pedidos por responder; estado de vaga por definir) e perfil (iniciais; pré-visualização pública + Sair). As notificações são derivadas, sem tabela nova; se quisermos histórico/notificações reais, criar tabela `notificacoes`.
