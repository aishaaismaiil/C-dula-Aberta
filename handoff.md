# Handoff — Rumo Júnior (1 dez 2026)

## Objetivo
App e site que liga psicólogos/as júnior (APJ) a orientadores/as e entidades com vaga, com filtros, estado com vaga / sem vaga, pedidos e área pessoal do/a orientador/a.

## Estado atual
- Protótipo de design publicado como artefacto (versão 1796079016-308b). Terracota e marinho, fonte por defeito. 15 orientadores/as na lista (13 com "sim" claro + Diana e Carla com condição).
- Repositório GitHub: aishaaismaiil/C-dula-Aberta (agora com protótipo, esquema SQL, textos legais).
- Supabase "Cedula aberta" (ref zdochnihovnbfivylutv, eu-west-1): migrações 0001 e 0002 aplicadas; 12 orientadores com "sim" inseridos (estado `aberto` = null = "A confirmar"). Testado: o público não lê e-mails nem pedidos.
- `site/`: site público estático (lista, filtros, detalhe, avisos, privacidade, termos). Pedidos desligados (`pedidosAtivos:false` em `site/config.js`) até existir a área do orientador.
- Aviso de segurança do Supabase sobre `email_do_orientador`: intencional (só devolve e-mail se o orientador autorizou).

## Ficheiros
- `prototipo/Main.dc.html`, `supabase/migrations/0001_esquema_inicial.sql`, `legal/politica-de-privacidade.md`, `legal/termos-de-utilizacao.md`.

## O que mudou nesta sessão
- Releitura completa dos e-mails: lista corrigida (Alexandra Farinha e Ana Sofia Delgado adicionadas).
- Esquema com RLS, colunas de e-mail escondidas, função `email_do_orientador`, limpeza a 12 meses.
- Política de privacidade e termos escritos (com espaços por preencher).

## O que não resultou
- Ler a folha de cálculo pelo conector dos Docs (sem células). Primeira contagem com pré-visualizações (errada, corrigida).
- `apply_migration` do Supabase: expirou à espera de confirmação.
- GraphQL do GitHub não está disponível; usar REST/git.

## Por preencher
- E-mail de contacto já posto (rumojunior.pt@gmail.com). Falta indicar o serviço de alojamento do site nos textos legais.
- Verificar o nome "Rumo Júnior" (dns.pt, INPI, TMview, Instagram, LinkedIn).
- "Com vaga / sem vaga" de cada orientador/a é dedução minha: devem confirmar eles.
- Carla Sousa sem "sim" literal; Rita Silva (e-mail devolveu); Roberta e Ana Paula não confirmaram.

## Próximos passos
1. Publicar `site/` (Vercel: importar o repositório, `vercel.json` já pronto) e ligar o domínio.
2. Área do orientador com login em cookies HttpOnly (Next.js + @supabase/ssr; um site estático guardaria o token no localStorage), limite de tentativas, pedidos aceitar/recusar, perguntar vagas a cada aceitar/remover, foto opcional; depois pôr `pedidosAtivos:true`.
3. Os 5 testes (toque duplo, erros em toasts, teclado, claro/escuro, botão voltar).
4. Convidar os orientadores que disseram "sim" a confirmar o perfil e o e-mail.
