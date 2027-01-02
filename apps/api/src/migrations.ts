// Cada migração roda uma única vez, na ordem. Nunca edite uma migração já aplicada:
// crie uma nova.
export interface Migracao {
  id: string;
  statements: string[];
}

import { ARTIGOS_EXEMPLO } from './artigos-exemplo.js';
import { MISSOES_NOVAS } from './missoes-novas.js';

const sql = (t: string): string => `'${t.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;

const TABELA = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

export const MIGRACOES: Migracao[] = [
  {
    id: '001_pessoas_e_convites',
    statements: [
      `CREATE TABLE IF NOT EXISTS users (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         username VARCHAR(30) NOT NULL,
         display_name VARCHAR(60) NOT NULL,
         email VARCHAR(190) NOT NULL,
         password_hash VARCHAR(255) NOT NULL,
         bible_list ENUM('protestante','catolica') NOT NULL DEFAULT 'protestante',
         birth_date_enc VARBINARY(256) NOT NULL,
         role ENUM('membro','admin') NOT NULL DEFAULT 'membro',
         status ENUM('ativo','suspenso','excluido') NOT NULL DEFAULT 'ativo',
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
         UNIQUE KEY uq_users_username (username),
         UNIQUE KEY uq_users_email (email)
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS age_declarations (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         user_id BIGINT UNSIGNED NULL,
         declared_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         terms_version VARCHAR(20) NOT NULL,
         method VARCHAR(40) NOT NULL,
         KEY ix_age_user (user_id),
         CONSTRAINT fk_age_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS sessions (
         id CHAR(64) NOT NULL PRIMARY KEY,
         user_id BIGINT UNSIGNED NOT NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         expires_at DATETIME(3) NOT NULL,
         last_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         user_agent VARCHAR(255) NULL,
         KEY ix_sessions_user (user_id),
         KEY ix_sessions_expires (expires_at),
         CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS invites (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         code_hash CHAR(64) NOT NULL,
         kind ENUM('plataforma','clube') NOT NULL DEFAULT 'plataforma',
         club_id BIGINT UNSIGNED NULL,
         inviter_id BIGINT UNSIGNED NULL,
         status ENUM('pendente','usado','expirado','revogado') NOT NULL DEFAULT 'pendente',
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         expires_at DATETIME(3) NOT NULL,
         used_by BIGINT UNSIGNED NULL,
         used_at DATETIME(3) NULL,
         revoked_at DATETIME(3) NULL,
         UNIQUE KEY uq_invites_code (code_hash),
         KEY ix_invites_inviter (inviter_id, status),
         CONSTRAINT fk_invites_inviter FOREIGN KEY (inviter_id) REFERENCES users (id) ON DELETE SET NULL,
         CONSTRAINT fk_invites_used_by FOREIGN KEY (used_by) REFERENCES users (id) ON DELETE SET NULL
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS invite_requests (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         email VARCHAR(190) NOT NULL,
         name VARCHAR(60) NULL,
         message VARCHAR(500) NULL,
         status ENUM('pendente','aprovado','recusado') NOT NULL DEFAULT 'pendente',
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         decided_by BIGINT UNSIGNED NULL,
         decided_at DATETIME(3) NULL,
         invite_id BIGINT UNSIGNED NULL,
         KEY ix_invreq_status (status, created_at),
         KEY ix_invreq_email (email),
         CONSTRAINT fk_invreq_decider FOREIGN KEY (decided_by) REFERENCES users (id) ON DELETE SET NULL,
         CONSTRAINT fk_invreq_invite FOREIGN KEY (invite_id) REFERENCES invites (id) ON DELETE SET NULL
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS audit_log (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         actor_id BIGINT UNSIGNED NULL,
         action VARCHAR(60) NOT NULL,
         target_type VARCHAR(40) NULL,
         target_id VARCHAR(40) NULL,
         reason VARCHAR(255) NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         KEY ix_audit_actor (actor_id, created_at),
         KEY ix_audit_target (target_type, target_id)
       ) ${TABELA}`,
    ],
  },
  {
    id: '002_biblia_e_redefinicao_de_senha',
    statements: [
      `CREATE TABLE IF NOT EXISTS bible_books (
         id SMALLINT UNSIGNED NOT NULL PRIMARY KEY,
         slug VARCHAR(40) NOT NULL,
         nome VARCHAR(60) NOT NULL,
         abreviacao VARCHAR(8) NOT NULL,
         testamento ENUM('AT','NT') NOT NULL,
         UNIQUE KEY uq_bible_slug (slug)
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS bible_book_lists (
         book_id SMALLINT UNSIGNED NOT NULL,
         lista ENUM('protestante','catolica') NOT NULL,
         ordem SMALLINT UNSIGNED NOT NULL,
         capitulos SMALLINT UNSIGNED NOT NULL,
         PRIMARY KEY (book_id, lista),
         KEY ix_bible_lista_ordem (lista, ordem),
         CONSTRAINT fk_bbl_book FOREIGN KEY (book_id) REFERENCES bible_books (id)
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS password_resets (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         user_id BIGINT UNSIGNED NOT NULL,
         token_hash CHAR(64) NOT NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         expires_at DATETIME(3) NOT NULL,
         used_at DATETIME(3) NULL,
         UNIQUE KEY uq_reset_token (token_hash),
         KEY ix_reset_user (user_id),
         CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '003_peso_dos_livros',
    statements: [
      // Peso de cada livro no cálculo de percentual. 1.00 = peso normal.
      'ALTER TABLE bible_book_lists ADD COLUMN peso DECIMAL(4,2) NOT NULL DEFAULT 1.00',
    ],
  },
  {
    id: '004_leituras',
    statements: [
      // Registro único de leitura: um capítulo lido em uma data. Todo o resto é calculado daqui.
      `CREATE TABLE IF NOT EXISTS readings (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         user_id BIGINT UNSIGNED NOT NULL,
         book_id SMALLINT UNSIGNED NOT NULL,
         chapter SMALLINT UNSIGNED NOT NULL,
         read_on DATE NOT NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         UNIQUE KEY uq_reading (user_id, book_id, chapter, read_on),
         KEY ix_reading_user_date (user_id, read_on),
         KEY ix_reading_user_chapter (user_id, book_id, chapter),
         CONSTRAINT fk_reading_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
         CONSTRAINT fk_reading_book FOREIGN KEY (book_id) REFERENCES bible_books (id)
       ) ${TABELA}`,

      // Dias com leitura (frequência). manual = a pessoa marcou "Eu li" sem capítulos.
      `CREATE TABLE IF NOT EXISTS reading_days (
         user_id BIGINT UNSIGNED NOT NULL,
         read_on DATE NOT NULL,
         manual TINYINT(1) NOT NULL DEFAULT 0,
         PRIMARY KEY (user_id, read_on),
         CONSTRAINT fk_rday_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '005_rankings',
    statements: [
      // Quem quer aparecer em cada ranking global (padrão: ninguém).
      `CREATE TABLE IF NOT EXISTS ranking_optin (
         user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
         frequencia TINYINT(1) NOT NULL DEFAULT 0,
         livros TINYINT(1) NOT NULL DEFAULT 0,
         CONSTRAINT fk_optin_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Acumuladores por pessoa e período. Só períodos abertos são atualizados; os encerrados ficam congelados.
      // participa: preenchido no fechamento do período (NULL enquanto aberto).
      `CREATE TABLE IF NOT EXISTS ranking_entries (
         tipo ENUM('frequencia','livros') NOT NULL,
         periodo ENUM('semana','mes','ano') NOT NULL,
         chave VARCHAR(10) NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         valor INT UNSIGNED NOT NULL,
         participa TINYINT(1) NULL,
         PRIMARY KEY (tipo, periodo, chave, user_id),
         KEY ix_rank_valor (tipo, periodo, chave, valor),
         KEY ix_rank_user (user_id),
         CONSTRAINT fk_rank_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Períodos já fechados, com o destaque (quem ficou em 1º, empates incluídos).
      `CREATE TABLE IF NOT EXISTS ranking_periods (
         periodo ENUM('semana','mes','ano') NOT NULL,
         chave VARCHAR(10) NOT NULL,
         inicio DATE NOT NULL,
         fim DATE NOT NULL,
         fechado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         destaque_frequencia TEXT NOT NULL,
         destaque_livros TEXT NOT NULL,
         PRIMARY KEY (periodo, chave)
       ) ${TABELA}`,
    ],
  },
  {
    id: '006_notificacoes_e_clube_oficial',
    statements: [
      // Sino do app. read_at NULL = não lida.
      `CREATE TABLE IF NOT EXISTS notifications (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         user_id BIGINT UNSIGNED NOT NULL,
         tipo VARCHAR(40) NOT NULL,
         titulo VARCHAR(120) NOT NULL,
         corpo VARCHAR(500) NOT NULL DEFAULT '',
         link VARCHAR(200) NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         read_at DATETIME(3) NULL,
         KEY ix_notif_user (user_id, read_at, id),
         CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Participantes do clube oficial "A Bíblia em 1 ano" (uma linha por pessoa e ano).
      `CREATE TABLE IF NOT EXISTS year_club_members (
         ano SMALLINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         joined_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         PRIMARY KEY (ano, user_id),
         CONSTRAINT fk_ycm_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '007_clubes',
    statements: [
      `CREATE TABLE IF NOT EXISTS clubs (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         nome VARCHAR(60) NOT NULL,
         descricao VARCHAR(500) NOT NULL DEFAULT '',
         tipo ENUM('frequencia','livros') NOT NULL,
         privacidade ENUM('publico','privado') NOT NULL DEFAULT 'publico',
         lista ENUM('protestante','catolica') NULL,
         book_id SMALLINT UNSIGNED NULL,
         inicio DATE NOT NULL,
         fim DATE NOT NULL,
         status ENUM('ativo','encerrado') NOT NULL DEFAULT 'ativo',
         created_by BIGINT UNSIGNED NOT NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         encerrado_em DATETIME(3) NULL,
         KEY ix_clubs_status (status, privacidade),
         CONSTRAINT fk_clubs_user FOREIGN KEY (created_by) REFERENCES users (id),
         CONSTRAINT fk_clubs_book FOREIGN KEY (book_id) REFERENCES bible_books (id)
       ) ${TABELA}`,

      // joined_on: dia da entrada (Brasília). No clube de livros só contam leituras desse dia em diante.
      `CREATE TABLE IF NOT EXISTS club_members (
         club_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         papel ENUM('admin','coadmin','membro') NOT NULL DEFAULT 'membro',
         joined_on DATE NOT NULL,
         joined_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         PRIMARY KEY (club_id, user_id),
         KEY ix_cm_user (user_id),
         CONSTRAINT fk_cm_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE,
         CONSTRAINT fk_cm_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Pedidos de participação em clubes públicos.
      `CREATE TABLE IF NOT EXISTS club_requests (
         club_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         status ENUM('pendente','aceito','recusado') NOT NULL DEFAULT 'pendente',
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         PRIMARY KEY (club_id, user_id),
         CONSTRAINT fk_cr_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE,
         CONSTRAINT fk_cr_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Convites: por código (uso único, validade, revogável) ou direto a uma pessoa.
      `CREATE TABLE IF NOT EXISTS club_invites (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         club_id BIGINT UNSIGNED NOT NULL,
         kind ENUM('codigo','direto') NOT NULL,
         code_hash CHAR(64) NULL,
         invitee_id BIGINT UNSIGNED NULL,
         created_by BIGINT UNSIGNED NOT NULL,
         status ENUM('pendente','usado','revogado','expirado','recusado') NOT NULL DEFAULT 'pendente',
         expires_at DATETIME(3) NOT NULL,
         used_by BIGINT UNSIGNED NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         UNIQUE KEY uq_ci_code (code_hash),
         KEY ix_ci_club (club_id, status),
         KEY ix_ci_invitee (invitee_id, status),
         CONSTRAINT fk_ci_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Classificação final congelada de clubes encerrados (área de histórico).
      `CREATE TABLE IF NOT EXISTS club_results (
         club_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         posicao INT UNSIGNED NOT NULL,
         valor INT UNSIGNED NOT NULL,
         concluiu_em DATE NULL,
         PRIMARY KEY (club_id, user_id),
         CONSTRAINT fk_cres_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE,
         CONSTRAINT fk_cres_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Quem não quer receber convites diretos para clubes.
      'ALTER TABLE users ADD COLUMN silenciar_convites_clube TINYINT(1) NOT NULL DEFAULT 0',
    ],
  },
  {
    id: '008_limpar_pedidos_de_membros',
    statements: [
      // Pedidos pendentes de quem já entrou no clube por outro caminho deixam de valer.
      "UPDATE club_requests q JOIN club_members m ON m.club_id = q.club_id AND m.user_id = q.user_id SET q.status = 'aceito' WHERE q.status = 'pendente'",
      "UPDATE club_invites i JOIN club_members m ON m.club_id = i.club_id AND m.user_id = i.invitee_id SET i.status = 'usado', i.used_by = i.invitee_id WHERE i.kind = 'direto' AND i.status = 'pendente'",
    ],
  },
  {
    id: '009_lembretes_push_e_aniversario',
    statements: [
      // Preferências de aviso. Lembrete desligado por padrão; horário em Brasília.
      `CREATE TABLE IF NOT EXISTS notification_prefs (
         user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
         lembrete_ativo TINYINT(1) NOT NULL DEFAULT 0,
         lembrete_hora TIME NULL,
         lembrete_enviado_em DATE NULL,
         aniversario_email TINYINT(1) NOT NULL DEFAULT 0,
         CONSTRAINT fk_nprefs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Aparelhos que aceitaram receber push.
      `CREATE TABLE IF NOT EXISTS push_subscriptions (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         user_id BIGINT UNSIGNED NOT NULL,
         endpoint TEXT NOT NULL,
         endpoint_hash CHAR(64) NOT NULL,
         p256dh VARCHAR(255) NOT NULL,
         auth VARCHAR(255) NOT NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         UNIQUE KEY uq_push_endpoint (endpoint_hash),
         KEY ix_push_user (user_id),
         CONSTRAINT fk_push_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Tarefas diárias que não podem rodar duas vezes no mesmo dia (ex.: avisos de aniversário).
      `CREATE TABLE IF NOT EXISTS job_runs (
         nome VARCHAR(40) NOT NULL,
         dia DATE NOT NULL,
         started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         PRIMARY KEY (nome, dia)
       ) ${TABELA}`,
    ],
  },
  {
    id: '010_blog',
    statements: [
      `CREATE TABLE IF NOT EXISTS blog_categories (
         id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         slug VARCHAR(80) NOT NULL,
         nome VARCHAR(60) NOT NULL,
         descricao VARCHAR(300) NOT NULL DEFAULT '',
         UNIQUE KEY uq_blogcat_slug (slug)
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS blog_articles (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         slug VARCHAR(90) NOT NULL,
         titulo VARCHAR(160) NOT NULL,
         resumo VARCHAR(300) NOT NULL DEFAULT '',
         corpo_md MEDIUMTEXT NOT NULL,
         categoria_id INT UNSIGNED NULL,
         status ENUM('rascunho','publicado') NOT NULL DEFAULT 'rascunho',
         published_at DATETIME(3) NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
         author_id BIGINT UNSIGNED NULL,
         UNIQUE KEY uq_blogart_slug (slug),
         KEY ix_blogart_status (status, published_at),
         CONSTRAINT fk_blogart_cat FOREIGN KEY (categoria_id) REFERENCES blog_categories (id) ON DELETE SET NULL
       ) ${TABELA}`,

      // Fila de atualizações do site. Várias publicações seguidas viram uma só linha 'pendente'.
      `CREATE TABLE IF NOT EXISTS blog_publishes (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         status ENUM('pendente','enviando','enviado','erro') NOT NULL DEFAULT 'pendente',
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         concluido_em DATETIME(3) NULL,
         commit_sha VARCHAR(64) NULL,
         mudou TINYINT(1) NULL,
         erro VARCHAR(500) NULL,
         KEY ix_blogpub_status (status, id)
       ) ${TABELA}`,
    ],
  },
  {
    id: '011_missoes',
    statements: [
      // Biblioteca de propostas, administrada pelo painel. ativa = 0 esconde sem perder o histórico.
      `CREATE TABLE IF NOT EXISTS missions (
         id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         categoria ENUM('palavra','gentileza','gratidao','contemplacao','servico','bem-estar') NOT NULL,
         texto VARCHAR(300) NOT NULL,
         ativa TINYINT(1) NOT NULL DEFAULT 1,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         KEY ix_mission_ativa (ativa, categoria)
       ) ${TABELA}`,

      // Uma missão por vez em andamento por pessoa (garantido no código, com trava).
      `CREATE TABLE IF NOT EXISTS user_missions (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         user_id BIGINT UNSIGNED NOT NULL,
         mission_id INT UNSIGNED NOT NULL,
         categoria ENUM('palavra','gentileza','gratidao','contemplacao','servico','bem-estar') NOT NULL,
         texto VARCHAR(300) NOT NULL,
         status ENUM('em_andamento','concluida','desistiu') NOT NULL DEFAULT 'em_andamento',
         accepted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         finished_at DATETIME(3) NULL,
         KEY ix_um_user (user_id, status),
         CONSTRAINT fk_um_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // 12 badges possíveis: 6 categorias x 2 marcos.
      `CREATE TABLE IF NOT EXISTS user_badges (
         user_id BIGINT UNSIGNED NOT NULL,
         categoria ENUM('palavra','gentileza','gratidao','contemplacao','servico','bem-estar') NOT NULL,
         marco TINYINT UNSIGNED NOT NULL,
         earned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         PRIMARY KEY (user_id, categoria, marco),
         CONSTRAINT fk_badge_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '012_descobrir_estante',
    statements: [
      // Uma recomendação por obra. created_by = quem recomendou primeiro (ou pediu a inclusão).
      `CREATE TABLE IF NOT EXISTS works (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         categoria ENUM('livros','musicas','filmes') NOT NULL,
         fonte VARCHAR(20) NOT NULL,
         fonte_id VARCHAR(100) NOT NULL,
         chave VARCHAR(255) NOT NULL,
         titulo VARCHAR(250) NOT NULL,
         autor VARCHAR(250) NULL,
         ano SMALLINT UNSIGNED NULL,
         oculta TINYINT(1) NOT NULL DEFAULT 0,
         created_by BIGINT UNSIGNED NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         UNIQUE KEY ux_work_fonte (categoria, fonte, fonte_id),
         UNIQUE KEY ux_work_chave (categoria, chave),
         KEY ix_work_cat (categoria, oculta),
         CONSTRAINT fk_work_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
       ) ${TABELA}`,

      // "Eu também recomendo porque…" (o texto é opcional).
      `CREATE TABLE IF NOT EXISTS work_endorsements (
         work_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         texto VARCHAR(500) NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         PRIMARY KEY (work_id, user_id),
         CONSTRAINT fk_we_work FOREIGN KEY (work_id) REFERENCES works (id) ON DELETE CASCADE,
         CONSTRAINT fk_we_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS work_ups (
         work_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         PRIMARY KEY (work_id, user_id),
         CONSTRAINT fk_wu_work FOREIGN KEY (work_id) REFERENCES works (id) ON DELETE CASCADE,
         CONSTRAINT fk_wu_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      `CREATE TABLE IF NOT EXISTS work_comments (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         work_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         texto VARCHAR(600) NOT NULL,
         oculto TINYINT(1) NOT NULL DEFAULT 0,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         KEY ix_wc_work (work_id, oculto, id),
         CONSTRAINT fk_wc_work FOREIGN KEY (work_id) REFERENCES works (id) ON DELETE CASCADE,
         CONSTRAINT fk_wc_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // "Não encontrou o que procurava?"
      `CREATE TABLE IF NOT EXISTS work_requests (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         user_id BIGINT UNSIGNED NOT NULL,
         categoria ENUM('livros','musicas','filmes') NOT NULL,
         texto VARCHAR(300) NOT NULL,
         status ENUM('pendente','atendido','recusado') NOT NULL DEFAULT 'pendente',
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         KEY ix_wr_status (status, id),
         CONSTRAINT fk_wr_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,

      // Estante pessoal: guarda os dados da obra (não depende de ela ter sido recomendada).
      `CREATE TABLE IF NOT EXISTS shelf_items (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         user_id BIGINT UNSIGNED NOT NULL,
         categoria ENUM('livros','musicas','filmes') NOT NULL,
         colecao ENUM('feito','quero') NOT NULL,
         fonte VARCHAR(20) NOT NULL,
         fonte_id VARCHAR(100) NOT NULL,
         chave VARCHAR(255) NOT NULL,
         titulo VARCHAR(250) NOT NULL,
         autor VARCHAR(250) NULL,
         ano SMALLINT UNSIGNED NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         UNIQUE KEY ux_shelf (user_id, categoria, chave),
         KEY ix_shelf_list (user_id, categoria, colecao, id),
         CONSTRAINT fk_shelf_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '013_favoritos',
    statements: [
      // Favoritos pessoais (privados), independentes das coleções "Quero" e "Já fiz".
      `CREATE TABLE IF NOT EXISTS shelf_favorites (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         user_id BIGINT UNSIGNED NOT NULL,
         categoria ENUM('livros','musicas','filmes') NOT NULL,
         fonte VARCHAR(20) NOT NULL,
         fonte_id VARCHAR(100) NOT NULL,
         chave VARCHAR(255) NOT NULL,
         titulo VARCHAR(250) NOT NULL,
         autor VARCHAR(250) NULL,
         ano SMALLINT UNSIGNED NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         UNIQUE KEY ux_fav (user_id, categoria, chave),
         KEY ix_fav_list (user_id, categoria, id),
         CONSTRAINT fk_fav_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '014_nome_completo_e_avisos_admin',
    statements: [
      // Nome e sobrenome reais (só a administração vê). display_name continua sendo o nome mostrado aos outros.
      'ALTER TABLE users ADD COLUMN first_name VARCHAR(60) NULL, ADD COLUMN last_name VARCHAR(60) NULL',
      'UPDATE users SET first_name = display_name WHERE first_name IS NULL',
      // Protocolo do pedido de convite: declaração de maioridade e versão dos termos.
      'ALTER TABLE invite_requests ADD COLUMN adult_confirmed_at DATETIME(3) NULL, ADD COLUMN terms_version VARCHAR(40) NULL',
      // Avisos para a administração: cada um, resumo diário ou nenhum.
      "ALTER TABLE notification_prefs ADD COLUMN admin_avisos ENUM('cada','diario','nenhum') NOT NULL DEFAULT 'cada'",
    ],
  },
  {
    id: '015_blog_imagens_e_comentarios',
    statements: [
      // Imagens dos artigos: ficam no banco e são servidas pela API (nome = parte do hash do conteúdo).
      `CREATE TABLE IF NOT EXISTS blog_images (
         id CHAR(20) NOT NULL PRIMARY KEY,
         mime VARCHAR(20) NOT NULL,
         tamanho INT UNSIGNED NOT NULL,
         dados MEDIUMBLOB NOT NULL,
         nome VARCHAR(120) NOT NULL DEFAULT '',
         created_by BIGINT UNSIGNED NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
       ) ${TABELA}`,

      // Comentários: quem está logado lê e escreve; visitante vê só a contagem.
      `CREATE TABLE IF NOT EXISTS blog_comments (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         article_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         texto VARCHAR(1000) NOT NULL,
         oculto TINYINT(1) NOT NULL DEFAULT 0,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         KEY ix_bc_article (article_id, oculto, id),
         CONSTRAINT fk_bc_article FOREIGN KEY (article_id) REFERENCES blog_articles (id) ON DELETE CASCADE,
         CONSTRAINT fk_bc_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '016_pedidos_exclusao',
    statements: [
      // Pedido de exclusão de conta: a administração aprova (ou recusa) antes de apagar.
      `CREATE TABLE IF NOT EXISTS deletion_requests (
         user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
         requested_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         CONSTRAINT fk_delreq_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '017_mural_clubes',
    statements: [
      // Mural do clube: recados curtos entre participantes, com reações e comentários.
      `CREATE TABLE IF NOT EXISTS club_posts (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         club_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         texto VARCHAR(500) NOT NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         KEY ix_cp_club (club_id, id),
         CONSTRAINT fk_cp_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE,
         CONSTRAINT fk_cp_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
      `CREATE TABLE IF NOT EXISTS club_post_reactions (
         post_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         emoji VARCHAR(8) NOT NULL,
         PRIMARY KEY (post_id, user_id, emoji),
         CONSTRAINT fk_cpr_post FOREIGN KEY (post_id) REFERENCES club_posts (id) ON DELETE CASCADE,
         CONSTRAINT fk_cpr_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
      `CREATE TABLE IF NOT EXISTS club_post_comments (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         post_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         texto VARCHAR(300) NOT NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         KEY ix_cpc_post (post_id, id),
         CONSTRAINT fk_cpc_post FOREIGN KEY (post_id) REFERENCES club_posts (id) ON DELETE CASCADE,
         CONSTRAINT fk_cpc_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '018_cor_do_clube',
    statements: [
      // Cor do cartão do clube (paleta do design); opcional.
      `ALTER TABLE clubs ADD COLUMN cor VARCHAR(7) NULL`,
    ],
  },
  {
    id: '019_blog_autor_cor_referencias_curtidas',
    statements: [
      `ALTER TABLE blog_articles ADD COLUMN autor VARCHAR(80) NOT NULL DEFAULT '', ADD COLUMN cor VARCHAR(7) NULL, ADD COLUMN referencias VARCHAR(800) NOT NULL DEFAULT ''`,
      `CREATE TABLE IF NOT EXISTS blog_likes (
         article_id BIGINT UNSIGNED NOT NULL,
         user_id BIGINT UNSIGNED NOT NULL,
         created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         PRIMARY KEY (article_id, user_id),
         CONSTRAINT fk_bl_article FOREIGN KEY (article_id) REFERENCES blog_articles (id) ON DELETE CASCADE,
         CONSTRAINT fk_bl_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       ) ${TABELA}`,
    ],
  },
  {
    id: '020_livros_do_clube',
    statements: [
      // Clube de livros com até 4 livros (ex.: os quatro Evangelhos). clubs.book_id guarda o primeiro, por compatibilidade.
      `CREATE TABLE IF NOT EXISTS club_books (
         club_id BIGINT UNSIGNED NOT NULL,
         book_id SMALLINT UNSIGNED NOT NULL,
         ordem TINYINT UNSIGNED NOT NULL,
         PRIMARY KEY (club_id, book_id),
         CONSTRAINT fk_cb_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE,
         CONSTRAINT fk_cb_book FOREIGN KEY (book_id) REFERENCES bible_books (id)
       ) ${TABELA}`,
      `INSERT IGNORE INTO club_books (club_id, book_id, ordem) SELECT id, book_id, 0 FROM clubs WHERE book_id IS NOT NULL`,
    ],
  },
  {
    id: '021_novas_missoes',
    // Só entram as que ainda não existem (o texto identifica a proposta).
    statements: MISSOES_NOVAS.map(
      ([categoria, texto]) => `INSERT INTO missions (categoria, texto) SELECT '${categoria}', '${texto.replace(/'/g, "''")}' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM missions WHERE texto = '${texto.replace(/'/g, "''")}')`,
    ),
  },
  {
    id: '022_artigos_de_exemplo',
    // Três textos de exemplo publicados; a administração edita ou apaga depois.
    statements: ARTIGOS_EXEMPLO.map(
      (a, i) => `INSERT INTO blog_articles (slug, titulo, resumo, corpo_md, status, published_at, autor, cor, referencias)
        SELECT ${sql(a.slug)}, ${sql(a.titulo)}, ${sql(a.resumo)}, ${sql(a.corpo)}, 'publicado', DATE_SUB(NOW(3), INTERVAL ${i} MINUTE), ${sql(a.autor)}, ${sql(a.cor)}, ${sql(a.referencias)}
        FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM blog_articles WHERE slug = ${sql(a.slug)})`,
    ),
  },
  {
    id: '023_aviso_de_novo_artigo',
    statements: ["ALTER TABLE notification_prefs ADD COLUMN blog_novo TINYINT(1) NOT NULL DEFAULT 0"],
  },
  {
    id: '024_mural_oficial_e_rankings',
    statements: [
      // O mural também serve ao clube oficial e aos rankings globais (escopo em vez de clube).
      'ALTER TABLE club_posts MODIFY club_id BIGINT UNSIGNED NULL, ADD COLUMN escopo VARCHAR(20) NULL, ADD KEY ix_cp_escopo (escopo, id)',
    ],
  },
  {
    id: '025_clube_os_4_evangelhos',
    // Clube público da administração com os 4 Evangelhos e as cartas de João (o limite de 4 livros vale só para pessoas comuns).
    statements: [
      `INSERT INTO clubs (nome, descricao, tipo, privacidade, lista, book_id, inicio, fim, created_by, cor)
       SELECT 'Os 4 Evangelhos', 'Mateus, Marcos, Lucas, João e as cartas de João (1, 2 e 3 João), ao longo de 2027.', 'livros', 'publico', 'protestante', 40, '2027-01-01', '2027-12-31', u.id, '#d4f3e5'
         FROM users u WHERE u.role = 'admin' AND u.status = 'ativo'
          AND NOT EXISTS (SELECT 1 FROM clubs WHERE nome = 'Os 4 Evangelhos')
        ORDER BY u.id LIMIT 1`,
      `INSERT IGNORE INTO club_books (club_id, book_id, ordem)
       SELECT c.id, b.id, FIELD(b.id, 40, 41, 42, 43, 62, 63, 64) - 1 FROM clubs c JOIN bible_books b ON b.id IN (40, 41, 42, 43, 62, 63, 64) WHERE c.nome = 'Os 4 Evangelhos'`,
      `INSERT IGNORE INTO club_members (club_id, user_id, papel, joined_on)
       SELECT c.id, c.created_by, 'admin', '2027-01-01' FROM clubs c WHERE c.nome = 'Os 4 Evangelhos'`,
    ],
  },
  {
    id: '026_cor_do_perfil',
    statements: ['ALTER TABLE users ADD COLUMN cor_perfil CHAR(7) NULL'],
  },
];
