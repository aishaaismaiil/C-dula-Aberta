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
2. Supabase → Authentication: manter "Confirm email" ligado, palavra-passe mínima 10, Site URL = domínio final, **SMTP próprio** (Resend ou Gmail) para os e-mails de confirmação/recuperação, e acrescentar o domínio aos Redirect URLs.
3. Vercel: importar o repositório (`vercel.json` já define `site/` e cabeçalhos; `api/` funciona na raiz). Ligar domínio.
4. ~~Autorizar a migração 0005~~ Feito.
5. Quando o primeiro orientador entrar: `pedidosAtivos:true` e `juniorAtivo:true` em `site/config.js`.
6. Textos legais: alojamento (Vercel) já nomeado (1 dez, noite); falta rever. Verificar a marca "Rumo Júnior" (INPI, dns.pt, TMview, redes).
7. Avisos por e-mail ainda não são enviados (a interface diz isso mesmo). Foto: ainda não há upload (Supabase Storage).

## O que não resultou
- Primeira tentativa de `apply_migration` expirou à espera de confirmação (funcionou à segunda).
- Gate do classificador na 0005 (ver acima).

## Contactos e divulgação
- Mensagens (e-mail/LinkedIn) para orientadores e para júniores redigidas. Decisão da Aisha: contactar o PsiHubPT só depois de o site estar no ar, com e-mail transparente sobre a origem da lista de contactos. Sem receita por agora: lançar gratuito.
