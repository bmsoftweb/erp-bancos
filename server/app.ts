import 'dotenv/config';
import express, { Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { pool, checkDbHealth, CONFIG_FALTANDO, MENSAGEM_CONFIG_FALTANDO } from './db.js';
import { criarRotas } from './rotas/bancos.js';
import { abrirLembrete, cifrarLembrete, criarToken, exigirSessao, exigirUsuario } from './auth.js';
import { bancoDeQuemEntra } from './banco.js';
import { opcoesDoPerfil } from './perfilOpcoes.js';

/** Aceita bcrypt e os formatos legados que ainda aparecem em bases antigas */
function senhaConfere(informada: string, gravada: string): boolean {
  if (!gravada?.trim()) return false;

  if (/^\$2[aby]\$/.test(gravada)) {
    try {
      if (bcrypt.compareSync(informada, gravada)) return true;
    } catch {
      // segue para os demais formatos
    }
  }

  if (informada === gravada) return true;

  for (const algoritmo of ['md5', 'sha256', 'sha1']) {
    const hash = crypto.createHash(algoritmo).update(informada).digest('hex');
    if (hash.toLowerCase() === gravada.toLowerCase()) return true;
  }

  return false;
}

const COLUNAS_EMPRESA = 'id, cnpj, razao_social, nome_fantasia, logradouro, numero, complemento, bairro, cidade, uf, cep, telefone, email, ativo';

/**
 * Monta o app Express com todas as rotas /api, sem listen e sem Vite:
 *   local    -> server.ts acrescenta o Vite e dá listen numa porta
 *   produção -> api/index.ts exporta este app como função serverless da Vercel
 */
export function createApp() {
  const app = express();
  // Certificado .pfx e arquivos de retorno/OFX em base64 passam do limite padrão de 100kb
  app.use(express.json({ limit: '25mb' }));

  // Sem as variáveis de conexão nenhuma rota tem como funcionar: melhor dizer o
  // que falta do que deixar o mysql2 tentar 127.0.0.1 e devolver ECONNREFUSED.
  if (CONFIG_FALTANDO.length) {
    app.use('/api', (req: Request, res: Response, proximo) => {
      if (req.path === '/db/status') return proximo();
      res.status(503).json({ success: false, error: MENSAGEM_CONFIG_FALTANDO });
    });
  }

  // =========================================================================
  // Entrada pelo BM-Master (sys_modulos.url = <este app>/api/entrar):
  //   GET /api/entrar?user=base64(login:senha)&tema=<light|dark>&volta=<endereço do Master>&ir=/<tela>
  // Confere o usuário como o login (sem CNPJ: vale a empresa principal dele), cria a sessão e vai para
  // /#sso=<token>&tela=<tela> (a tela troca o token por uma sessão, como no link de outro módulo, e abre na tela
  // pedida: card de tela do organograma do Master). Em erro, volta ao Master com ?erro= (só para o MASTER_URL do .env,
  // separado por vírgula; sem ele, localhost).
  // =========================================================================
  class ErroEntrada extends Error {}
  const voltaDoMaster = (v: unknown): URL | null => {
    try {
      const url = new URL(String(v || ''));
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
      const permitidas = (process.env.MASTER_URL || '').split(',').map((s) => s.trim()).filter(Boolean);
      const ok = permitidas.length ? permitidas.some((p) => new URL(p).origin === url.origin) : ['localhost', '127.0.0.1'].includes(url.hostname);
      return ok ? url : null;
    } catch {
      return null;
    }
  };
  app.get('/api/entrar', bancoDeQuemEntra(pool), async (req: Request, res: Response) => {
    const volta = voltaDoMaster(req.query.volta);
    try {
      const credencial = Buffer.from(String(req.query.user || ''), 'base64').toString('utf8');
      const i = credencial.indexOf(':');
      if (i < 1) throw new ErroEntrada('Acesso inválido: abra o módulo pelo Master.');
      const [[u]] = await pool.query<any[]>(
        'SELECT id, empresa_id, senha_hash FROM sys_usuarios WHERE LOWER(TRIM(login)) = ? AND ativo = 1 LIMIT 1',
        [credencial.slice(0, i).trim().toLowerCase()],
      );
      // Sem senha gravada não entra por aqui: o primeiro acesso (que define a senha) é pelo login do Master
      if (!u || !String(u.senha_hash || '').trim() || !senhaConfere(credencial.slice(i + 1), u.senha_hash)) {
        throw new ErroEntrada('Usuário ou senha inválidos.');
      }
      // A empresa é a principal do usuário (sys_empresas), como no login
      const [[emp]] = await pool.query<any[]>('SELECT id FROM sys_empresas WHERE id = ? AND ativo = 1 LIMIT 1', [u.empresa_id]);
      if (!emp) throw new ErroEntrada('A empresa principal do usuário está inativa.');
      const empresaId = Number(emp.id);
      const tema = req.query.tema === 'light' || req.query.tema === 'dark' ? `?tema=${req.query.tema}` : '';
      const tela = /^\/([a-z0-9-]{1,40})$/.exec(String(req.query.ir ?? ''))?.[1];
      const hash = new URLSearchParams({ sso: criarToken(Number(u.id), empresaId), ...(tela && { tela }) });
      res.redirect(302, `/${tema}#${hash}`);
    } catch (err: any) {
      const mensagem = err instanceof ErroEntrada ? err.message : 'Bancos: erro ao entrar. Tente novamente.';
      if (!(err instanceof ErroEntrada)) console.error('Entrada pelo Master:', err);
      if (volta) {
        volta.searchParams.set('erro', err instanceof ErroEntrada ? `Bancos: ${mensagem}` : mensagem);
        return res.redirect(302, volta.toString());
      }
      res.status(err instanceof ErroEntrada ? 401 : 500).type('text/plain; charset=utf-8').send(mensagem);
    }
  });

  // =========================================================================
  // Autenticação: CNPJ da empresa + usuário + senha (usuários do ERP)
  // =========================================================================
  app.post('/api/login', bancoDeQuemEntra(pool), async (req: Request, res: Response) => {
    try {
      const { cnpj, usuario, senha, lembrete, manter } = req.body || {};
      const login = String(usuario || '').trim().toLowerCase();
      const cnpjLimpo = String(cnpj || '').replace(/\D/g, '');

      if (cnpjLimpo.length !== 14 || !login) {
        return res.status(400).json({ success: false, error: 'Informe o CNPJ da empresa e o usuário.' });
      }

      // O mesmo CNPJ pode estar em mais de uma empresa (ex.: a demonstração com o CNPJ da casa):
      // vale a empresa onde o usuário está cadastrado
      const [empresas] = await pool.query<any[]>(`SELECT ${COLUNAS_EMPRESA} FROM sys_empresas WHERE cnpj = ? ORDER BY id`, [cnpjLimpo]);
      if (!empresas.length) {
        return res.status(401).json({ success: false, error: 'Nenhuma empresa cadastrada no ERP com este CNPJ.' });
      }

      const [usuarios] = await pool.query<any[]>(
        `SELECT id, empresa_id, login AS nome, login AS email, senha_hash FROM sys_usuarios
          WHERE empresa_id IN (?) AND LOWER(TRIM(login)) = ? AND ativo = 1 ORDER BY empresa_id LIMIT 1`,
        [empresas.map((e) => e.id), login],
      );
      if (!usuarios.length) {
        return res.status(401).json({ success: false, error: `Usuário "${login}" não localizado nesta empresa.` });
      }

      const encontrado = usuarios[0];
      const empresa = empresas.find((e) => e.id === encontrado.empresa_id);
      if (!empresa.ativo) return res.status(401).json({ success: false, error: 'Esta empresa está inativa.' });
      // lembrete: a senha lembrada no navegador (cifrada por aqui), no lugar da digitada
      const aberta = lembrete ? abrirLembrete(`${cnpjLimpo}:${login}`, String(lembrete)) : null;
      if (lembrete && aberta === null) {
        return res.status(401).json({ success: false, error: 'A senha lembrada não vale mais: digite a senha.' });
      }
      const informada = lembrete ? String(aberta) : String(senha || '');
      const semSenhaCadastrada = !String(encontrado.senha_hash || '').trim();

      if (semSenhaCadastrada) {
        // Usuário criado direto no banco, sem senha: a primeira que ele digitar
        // passa a ser a dele. Em branco não vale, senão o acesso ficaria aberto.
        if (!informada) {
          return res.status(401).json({
            success: false,
            error: 'Este usuário ainda não tem senha. Digite a senha que passará a valer para ele.',
          });
        }
      } else if (!senhaConfere(informada, encontrado.senha_hash)) {
        return res.status(401).json({ success: false, error: 'Senha incorreta.' });
      }

      // Senha ausente ou em formato legado vira bcrypt neste acesso
      if (semSenhaCadastrada || !/^\$2[aby]\$/.test(encontrado.senha_hash)) {
        await pool.query('UPDATE sys_usuarios SET senha_hash = ? WHERE id = ?', [bcrypt.hashSync(informada, 10), encontrado.id]);
      }

      delete encontrado.senha_hash;
      encontrado.empresa_id = empresa.id;
      // O token é a credencial das próximas chamadas: é dele que sai a empresa
      const token = criarToken(Number(encontrado.id), Number(empresa.id), Date.now(), manter === true);
      res.json({ success: true, token, lembrete: cifrarLembrete(`${cnpjLimpo}:${login}`, informada), usuario: encontrado, empresa });
    } catch (err: any) {
      const semTabela = err?.code === 'ER_NO_SUCH_TABLE';
      res.status(semTabela ? 503 : 500).json({
        success: false,
        error: semTabela ? 'Faltam as tabelas do ERP (sys_empresas / sys_usuarios) neste banco.' : err.message,
      });
    }
  });

  // =========================================================================
  // Daqui para baixo tudo exige sessão ou chave de API: só o login acima é público
  // =========================================================================
  app.use('/api', exigirSessao);

  // Entrada pelo link de outro módulo (erp-financ: menu "Rotinas Bancárias"): troca o token curto (5 min) por uma sessão normal
  app.post('/api/sessao/renovar', exigirUsuario, async (req: Request, res: Response) => {
    try {
      const u = req.usuario!;
      const [empresas] = await pool.query<any[]>(`SELECT ${COLUNAS_EMPRESA} FROM sys_empresas WHERE id = ? LIMIT 1`, [u.empresaId]);
      res.json({
        success: true,
        token: criarToken(u.id, u.empresaId),
        usuario: { id: u.id, nome: u.nome, email: u.email, empresa_id: u.empresaId },
        empresa: empresas[0],
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/db/status', async (_req, res) => {
    res.json(await checkDbHealth());
  });

  app.get('/api/painel', async (req: Request, res: Response) => {
    try {
      const empresaId = req.usuario!.empresaId;
      const [[contagens]] = await pool.query<any[]>(
        `SELECT COUNT(*) AS boletos,
                COALESCE(SUM(situacao IN ('emitido', 'enviado', 'processando')), 0) AS aguardando,
                COALESCE(SUM(situacao = 'registrado'), 0) AS registrados,
                COALESCE(SUM(situacao = 'registrado' AND data_vencimento < CURDATE()), 0) AS vencidos,
                COALESCE(SUM(situacao = 'rejeitado'), 0) AS rejeitados,
                COALESCE(SUM(IF(situacao = 'registrado', valor, 0)), 0) AS valor_aberto,
                COALESCE(SUM(IF(situacao = 'liquidado' AND data_pagamento >= DATE_FORMAT(CURDATE(), '%Y-%m-01'), valor_pago, 0)), 0) AS recebido_mes
           FROM ban_boletos WHERE empresa_id = ?`,
        [empresaId],
      );
      const [[pendencias]] = await pool.query<any[]>(
        `SELECT (SELECT COUNT(*) FROM ban_boletos WHERE empresa_id = ? AND canal = 'remessa' AND situacao = 'emitido') AS boletos_remessa,
                (SELECT COUNT(*) FROM ban_instrucoes WHERE empresa_id = ? AND canal = 'remessa' AND situacao = 'pendente') AS instrucoes_remessa,
                (SELECT COUNT(*) FROM ban_ocorrencias WHERE empresa_id = ? AND boleto_id IS NULL) AS ocorrencias_sem_boleto,
                (SELECT COUNT(*) FROM ban_extrato_lancamentos WHERE empresa_id = ? AND situacao = 'pendente') AS lancamentos_pendentes`,
        [empresaId, empresaId, empresaId, empresaId],
      );
      const [ocorrencias] = await pool.query<any[]>(
        `SELECT o.id, o.tipo, o.data_ocorrencia, o.valor_pago, o.nosso_numero, o.motivo, b.pagador_nome, b.referencia
           FROM ban_ocorrencias o LEFT JOIN ban_boletos b ON b.id = o.boleto_id
          WHERE o.empresa_id = ? ORDER BY o.id DESC LIMIT 8`,
        [empresaId],
      );
      const [erros] = await pool.query<any[]>(
        'SELECT operacao, codigo_status, motivo, criado_em FROM ban_log WHERE empresa_id = ? AND sucesso = 0 ORDER BY id DESC LIMIT 5',
        [empresaId],
      );
      const [certificados] = await pool.query<any[]>(
        `SELECT c.descricao, k.certificado_validade FROM ban_credenciais k JOIN ban_contas c ON c.id = k.conta_id
          WHERE c.empresa_id = ? AND c.ativo = 1 AND k.certificado_validade IS NOT NULL ORDER BY k.certificado_validade`,
        [empresaId],
      );
      // opcoes: opções do menu liberadas pelo perfil do Master (null = todas)
      res.json({ contagens, pendencias, ocorrencias, erros, certificados, opcoes: await opcoesDoPerfil(req.usuario!.id) });
    } catch (err: any) {
      const semTabela = err?.code === 'ER_NO_SUCH_TABLE';
      res.status(semTabela ? 503 : 500).json({ error: semTabela ? 'Faltam as tabelas do BM-Bancos: rode o extras/bmbancos_schema.sql no banco.' : err.message });
    }
  });

  app.use('/api', criarRotas());

  return app;
}
