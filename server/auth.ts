/**
 * Autenticação do BM-Bancos. Dois jeitos de entrar, no mesmo header
 * `Authorization: Bearer ...`:
 *
 * - Tela: o login (usuário do ERP em sys_usuarios) devolve um token assinado
 *   com HMAC-SHA256 (SESSION_SECRET), como no BMNFe. A empresa sai do token,
 *   e o usuário é relido do banco a cada requisição (cache de 30 s).
 * - Módulos do ERP: chave de API ("bmb_..."), sem prazo e revogável
 *   (ban_chaves_api). O banco guarda só o SHA-256 dela.
 *
 * A chave de API não abre o que é de administração (chaves, credenciais dos
 * bancos): essas rotas usam exigirUsuario.
 */
import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { acharBanco, bancoAtual, comBanco, lerRef, refBanco } from './banco.js';
import { pool } from './db.js';
import { dataHoraMysql } from './boleto/datas.js';

export interface UsuarioSessao {
  /** 0 quando a chamada vem de um módulo pela chave de API */
  id: number;
  empresaId: number;
  nome: string;
  email: string;
  /** Chamada de módulo: id da chave em ban_chaves_api */
  chaveId?: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioSessao;
    }
  }
}

const VALIDADE_MS = 1000 * 60 * 60 * 12; // 12 horas
const VALIDADE_MANTER_MS = 1000 * 60 * 60 * 24 * 30; // "Manter Conectado" no login: 30 dias
const CACHE_MS = 30_000;
export const PREFIXO_CHAVE = 'bmb_';

function segredo(): string {
  const valor = process.env.SESSION_SECRET || '';
  // Segredo curto permitiria forjar token por força bruta
  if (valor.length < 32) {
    throw new Error('SESSION_SECRET não configurado (mínimo de 32 caracteres) no .env ou na Vercel.');
  }
  return valor;
}

function assinarTexto(conteudo: string): string {
  return crypto.createHmac('sha256', segredo()).update(conteudo).digest('base64url');
}

/**
 * Senha lembrada no login (o navegador embutido não tem cofre de senhas): a senha cifrada aqui (AES-256-GCM, chave
 * derivada do SESSION_SECRET), presa ao login (cnpj:usuário). O navegador guarda só isto, que não se lê.
 */
const chaveCifra = () => crypto.createHash('sha256').update(`bmbancos-lembrete:${segredo()}`).digest();

export function cifrarLembrete(login: string, senha: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chaveCifra(), iv);
  const dados = Buffer.concat([c.update(`lembrete:${login}:${senha}`, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64url');
}

/** A senha do lembrete, se ele for deste login; senão null */
export function abrirLembrete(login: string, lembrete: string): string | null {
  try {
    const b = Buffer.from(lembrete, 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', chaveCifra(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const t = Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
    const prefixo = `lembrete:${login}:`;
    return t.startsWith(prefixo) ? t.slice(prefixo.length) : null;
  } catch {
    return null;
  }
}

/** O token leva o usuário (com o banco dele, se não for o padrão), a empresa e a validade, assinados */
export function criarToken(usuarioId: number, empresaId: number, agoraMs = Date.now(), manter = false): string {
  const corpo = Buffer.from(
    JSON.stringify({ uid: refBanco(usuarioId), emp: empresaId, exp: agoraMs + (manter ? VALIDADE_MANTER_MS : VALIDADE_MS) }),
  ).toString('base64url');
  return `${corpo}.${assinarTexto(corpo)}`;
}

/** Devolve o conteúdo do token, ou null se for inválido, adulterado ou vencido */
export function lerToken(token: string, agoraMs = Date.now()): { uid: number; emp: number; banco?: string } | null {
  const [corpo, assinatura] = String(token || '').split('.');
  if (!corpo || !assinatura) return null;

  // Comparação em tempo constante: não deixa medir quantos bytes da assinatura bateram
  const recebida = Buffer.from(assinatura);
  const esperada = Buffer.from(assinarTexto(corpo));
  if (recebida.length !== esperada.length || !crypto.timingSafeEqual(recebida, esperada)) return null;

  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    // Empresa 0 existe no ERP (a de demonstração/testes): vale qualquer id inteiro, inclusive 0
    if (!dados?.uid || !Number.isInteger(dados?.emp) || dados.emp < 0 || Number(dados.exp) < agoraMs) return null;
    const { id, banco } = lerRef(dados.uid);
    if (!Number.isInteger(id)) return null;
    return { uid: id, emp: Number(dados.emp), ...(banco && { banco }) };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Usuário da sessão e chave de API
// ---------------------------------------------------------------------------

const cache = new Map<string, { usuario: UsuarioSessao | null; ate: number }>();

async function comCache(chave: string, carregar: () => Promise<UsuarioSessao | null>) {
  const emCache = cache.get(chave);
  if (emCache && emCache.ate > Date.now()) return emCache.usuario;
  const usuario = await carregar();
  cache.set(chave, { usuario, ate: Date.now() + CACHE_MS });
  return usuario;
}

const carregarUsuario = (id: number) =>
  comCache(`u${bancoAtual()}:${id}`, async () => {
    const [linhas] = await pool.query<any[]>(
      `SELECT u.id, u.empresa_id, u.login
         FROM sys_usuarios u JOIN sys_empresas e ON e.id = u.empresa_id
        WHERE u.id = ? AND u.ativo = 1 AND e.ativo = 1 LIMIT 1`,
      [id],
    );
    const l = linhas[0];
    return l ? { id: Number(l.id), empresaId: Number(l.empresa_id), nome: String(l.login), email: String(l.login) } : null;
  });

export const hashChave = (chave: string) => crypto.createHash('sha256').update(chave).digest('hex');

/** Banco de cada chave já achada (o hash não muda de banco) */
const bancoDaChave = new Map<string, string>();

async function carregarChave(chave: string) {
  const hash = hashChave(chave);
  let banco = bancoDaChave.get(hash);
  if (!banco) {
    banco = await acharBanco(pool, 'SELECT 1 FROM ban_chaves_api WHERE chave_hash = ?', [hash]);
    if (!banco) return { modulo: null };
    bancoDaChave.set(hash, banco);
  }
  const modulo = await comBanco(banco, () => comCache(`k${hash}`, async () => {
    const [linhas] = await pool.query<any[]>(
      `SELECT k.id, k.empresa_id, k.nome FROM ban_chaves_api k JOIN sys_empresas e ON e.id = k.empresa_id
        WHERE k.chave_hash = ? AND k.ativo = 1 AND e.ativo = 1 LIMIT 1`,
      [hash],
    );
    const l = linhas[0];
    if (!l) return null;
    // Último uso: no máximo uma gravação por chave a cada 30 s (o cache)
    pool.query('UPDATE ban_chaves_api SET ultimo_uso = ? WHERE id = ?', [dataHoraMysql(), l.id]).catch(() => {});
    return { id: 0, empresaId: Number(l.empresa_id), nome: `API: ${l.nome}`, email: '', chaveId: Number(l.id) };
  }));
  return { modulo, banco };
}

/** Revogar uma chave vale na hora, sem esperar o cache */
export const esquecerChaves = () => {
  for (const k of cache.keys()) if (k.startsWith('k')) cache.delete(k);
};

/** Exige sessão de usuário ou chave de API válida e preenche req.usuario. Tudo em /api passa por aqui, menos o login. */
export async function exigirSessao(req: Request, res: Response, next: NextFunction) {
  try {
    const bruto = req.header('authorization') || '';
    const credencial = bruto.startsWith('Bearer ') ? bruto.slice(7).trim() : '';

    if (credencial.startsWith(PREFIXO_CHAVE)) {
      const { modulo, banco } = await carregarChave(credencial);
      if (!modulo) return res.status(401).json({ success: false, error: 'Chave de API inválida ou revogada.' });
      req.usuario = modulo;
      return comBanco(banco, next);
    }

    const dados = lerToken(credencial);
    if (!dados) {
      return res.status(401).json({ success: false, error: 'Sessão expirada ou inválida. Entre novamente.' });
    }

    const usuario = await comBanco(dados.banco, () => carregarUsuario(dados.uid));
    // O usuário mudou de empresa ou foi desativado (ele ou a empresa)
    if (!usuario || usuario.empresaId !== dados.emp) {
      return res.status(401).json({ success: false, error: 'Acesso não está mais ativo. Entre novamente.' });
    }

    req.usuario = usuario;
    comBanco(dados.banco, next);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** Rotas de administração: só usuário na tela, nunca chave de API */
export function exigirUsuario(req: Request, res: Response, next: NextFunction) {
  if (!req.usuario?.id) return res.status(403).json({ success: false, error: 'Disponível só para usuários na tela do BM-Bancos, não para chave de API.' });
  next();
}
