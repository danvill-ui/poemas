'use server';

import { Pool } from 'pg';

const globalForPg = globalThis;
const pool =
  globalForPg.__poemPgPool ||
  new Pool({
    connectionString: process.env.DATABASE_URL,
  });

if (!globalForPg.__poemPgPool) {
  globalForPg.__poemPgPool = pool;
}

/**
 * Sustituye esto por tu lectura real de sesión en Next.js
 * (por ejemplo auth(), getServerSession() o cookies de sesión).
 */
async function requireAuthenticatedUser(fallbackUserId) {
  if (!fallbackUserId) {
    throw new Error('Usuario no autenticado');
  }
  return String(fallbackUserId);
}

function countVerses(text = '') {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean).length;
}

function sanitizeVariantName(name = '') {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '');
}

function parseEditorStateInput(editorStateJSON) {
  if (!editorStateJSON) return null;
  if (typeof editorStateJSON === 'string') {
    const trimmed = editorStateJSON.trim();
    if (!trimmed) return null;
    return JSON.parse(trimmed);
  }
  return editorStateJSON;
}

/**
 * Crea un poema nuevo en PostgreSQL junto con su commit inicial en 'main'.
 */
export async function createPoemAction({
  userId,
  title = 'Poema sin título',
  initialText = '',
  editorStateJSON = null,
  message = 'Versión inicial',
}) {
  const activeUserId = await requireAuthenticatedUser(userId);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const safeTitle = String(title || '').trim() || 'Poema sin título';
    const safeText = String(initialText ?? '');
    const parsedState = parseEditorStateInput(editorStateJSON);

    const poemRes = await client.query(
      `INSERT INTO poems (user_id, title, current_branch)
       VALUES ($1, $2, 'main')
       RETURNING id, user_id, title, current_branch, created_at, updated_at`,
      [activeUserId, safeTitle]
    );
    const poem = poemRes.rows[0];

    const commitRes = await client.query(
      `INSERT INTO poem_commits (
        poem_id, parent_id, branch_name, message, plain_text, editor_state, verse_count
      )
      VALUES ($1, NULL, 'main', $2, $3, $4::jsonb, $5)
      RETURNING id, poem_id, parent_id, branch_name, message, plain_text, editor_state, verse_count, created_at`,
      [
        poem.id,
        String(message || '').trim() || 'Versión inicial',
        safeText,
        parsedState ? JSON.stringify(parsedState) : null,
        countVerses(safeText),
      ]
    );
    const initialCommit = commitRes.rows[0];

    await client.query(
      `INSERT INTO poem_branches (poem_id, name, head_commit_id)
       VALUES ($1, 'main', $2)`,
      [poem.id, initialCommit.id]
    );

    await client.query('COMMIT');
    return { poem, initialCommit };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Actualiza el título del poema si el poema ya existe en PostgreSQL.
 */
export async function updatePoemTitleAction({ userId, poemId, title }) {
  const activeUserId = await requireAuthenticatedUser(userId);
  const safeTitle = String(title || '').trim() || 'Poema sin título';

  const res = await pool.query(
    `UPDATE poems
     SET title = $1, updated_at = NOW()
     WHERE id = $2 AND user_id = $3
     RETURNING id, user_id, title, current_branch, created_at, updated_at`,
    [safeTitle, poemId, activeUserId]
  );

  if (res.rowCount === 0) {
    throw new Error('Poema no encontrado o sin permisos');
  }

  return res.rows[0];
}

/**
 * Guarda una nueva versión (commit) en la variante/rama activa.
 */
export async function commitPoemVersionAction({
  userId,
  poemId,
  branchName = 'main',
  message,
  plainText = '',
  editorStateJSON = null,
}) {
  const activeUserId = await requireAuthenticatedUser(userId);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const branchRes = await client.query(
      `SELECT pb.head_commit_id
       FROM poem_branches pb
       JOIN poems p ON p.id = pb.poem_id
       WHERE pb.poem_id = $1 AND pb.name = $2 AND p.user_id = $3
       FOR UPDATE`,
      [poemId, branchName, activeUserId]
    );

    if (branchRes.rowCount === 0) {
      throw new Error('Poema o variante no encontrada');
    }

    const parentCommitId = branchRes.rows[0].head_commit_id;
    const safeText = String(plainText ?? '');
    const parsedState = parseEditorStateInput(editorStateJSON);

    const commitRes = await client.query(
      `INSERT INTO poem_commits (
        poem_id, parent_id, branch_name, message, plain_text, editor_state, verse_count
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
      RETURNING id, poem_id, parent_id, branch_name, message, plain_text, editor_state, verse_count, created_at`,
      [
        poemId,
        parentCommitId,
        branchName,
        String(message || '').trim() || 'Revisión de versos',
        safeText,
        parsedState ? JSON.stringify(parsedState) : null,
        countVerses(safeText),
      ]
    );
    const newCommit = commitRes.rows[0];

    await client.query(
      `UPDATE poem_branches
       SET head_commit_id = $1, updated_at = NOW()
       WHERE poem_id = $2 AND name = $3`,
      [newCommit.id, poemId, branchName]
    );

    await client.query(
      `UPDATE poems
       SET current_branch = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3`,
      [branchName, poemId, activeUserId]
    );

    await client.query('COMMIT');
    return newCommit;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Crea una nueva variante (rama) apuntando al HEAD actual de la rama origen.
 */
export async function createPoemVariantAction({
  userId,
  poemId,
  fromBranch = 'main',
  newVariantName,
}) {
  const activeUserId = await requireAuthenticatedUser(userId);
  const safeBranch = sanitizeVariantName(newVariantName);

  if (!safeBranch) {
    throw new Error('Nombre de variante inválido');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const headRes = await client.query(
      `SELECT pb.head_commit_id
       FROM poem_branches pb
       JOIN poems p ON p.id = pb.poem_id
       WHERE pb.poem_id = $1 AND pb.name = $2 AND p.user_id = $3`,
      [poemId, fromBranch, activeUserId]
    );

    if (headRes.rowCount === 0) {
      throw new Error('Rama origen no encontrada');
    }

    await client.query(
      `INSERT INTO poem_branches (poem_id, name, head_commit_id)
       VALUES ($1, $2, $3)`,
      [poemId, safeBranch, headRes.rows[0].head_commit_id]
    );

    await client.query(
      `UPDATE poems
       SET current_branch = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3`,
      [safeBranch, poemId, activeUserId]
    );

    await client.query('COMMIT');
    return safeBranch;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Carga el poema, sus variantes y la cadena de commits de la variante activa.
 */
export async function loadPoemWorkspaceAction({ userId, poemId, branchName }) {
  const activeUserId = await requireAuthenticatedUser(userId);

  const poemRes = await pool.query(
    `SELECT id, user_id, title, current_branch, created_at, updated_at
     FROM poems
     WHERE id = $1 AND user_id = $2`,
    [poemId, activeUserId]
  );

  if (poemRes.rowCount === 0) {
    throw new Error('Poema no encontrado');
  }

  const poem = poemRes.rows[0];
  const activeBranch = branchName || poem.current_branch || 'main';

  const branchesRes = await pool.query(
    `SELECT name, head_commit_id, updated_at
     FROM poem_branches
     WHERE poem_id = $1
     ORDER BY updated_at DESC`,
    [poemId]
  );

  const historyRes = await pool.query(
    `WITH RECURSIVE commit_chain AS (
       SELECT c.*, 0 AS depth
       FROM poem_commits c
       JOIN poem_branches b ON b.head_commit_id = c.id
       WHERE b.poem_id = $1 AND b.name = $2

       UNION ALL

       SELECT parent.*, cc.depth + 1
       FROM poem_commits parent
       JOIN commit_chain cc ON parent.id = cc.parent_id
     )
     SELECT id, poem_id, parent_id, branch_name, message, plain_text, editor_state, verse_count, created_at
     FROM commit_chain
     ORDER BY depth ASC`,
    [poemId, activeBranch]
  );

  return {
    isNewDraft: false,
    poem,
    activeBranch,
    branches: branchesRes.rows.length > 0 ? branchesRes.rows : [{ name: activeBranch }],
    commits: historyRes.rows,
  };
}