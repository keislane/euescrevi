// Cada migração roda uma única vez, na ordem. Nunca edite uma migração já aplicada:
// crie uma nova.
export interface Migracao {
  id: string;
  statements: string[];
}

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
];
