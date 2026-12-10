import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from '@/components/Sidebar';
import { TelaHeader } from '@/components/TelaHeader';
import { RodapeSistema } from '@/components/RodapeSistema';
import * as api from '@/lib/api';
import { encerrarSessao, lerSessao } from '@/lib/session';
import { Painel, StatusBanco } from '@/lib/types';

/**
 * Casca das telas logadas, como no Compras e no crmWeb: menu, cabeçalho e barra de status ficam aqui, uma vez só,
 * e não são refeitos ao trocar de opção. Cada tela desenha apenas o conteúdo; o título vem da rota.
 */

const TELAS: Record<string, { titulo: string; subtitulo: string }> = {
  '/painel': { titulo: 'Painel', subtitulo: 'Cobrança em aberto, pendências e últimas ocorrências' },
  '/boletos': { titulo: 'Boletos', subtitulo: 'Emissão, registro, instruções e PDF dos boletos' },
  '/remessas': { titulo: 'Remessas', subtitulo: 'Arquivos CNAB com as entradas e instruções para enviar ao banco' },
  '/retornos': { titulo: 'Retornos', subtitulo: 'Arquivos CNAB de retorno importados' },
  '/ocorrencias': { titulo: 'Ocorrências', subtitulo: 'Tudo o que o banco informou: entradas, liquidações, baixas e rejeições' },
  '/extratos': { titulo: 'Extratos e conciliação', subtitulo: 'Extratos OFX e conciliação dos lançamentos' },
  '/contas': { titulo: 'Contas de cobrança', subtitulo: 'Convênios, padrões do boleto e credenciais das APIs dos bancos' },
  '/chaves': { titulo: 'Chaves de API', subtitulo: 'Acesso dos módulos do ERP ao BM-Bancos' },
  '/log': { titulo: 'Log de Comunicação', subtitulo: 'Histórico de comunicação com as APIs dos bancos' },
};

interface Contexto {
  painel: Painel | null;
  statusBanco: StatusBanco | null;
  /** Recarrega os indicadores e os contadores do menu (depois de uma ação que muda pendências) */
  recarregarPainel: () => void;
}

const AppCtx = createContext<Contexto>({ painel: null, statusBanco: null, recarregarPainel: () => {} });
export const useApp = () => useContext(AppCtx);

/** O botão de recarregar do cabeçalho chama o que a tela ativa registrou */
const RefreshCtx = createContext<{ registrar: (fn: (() => void) | null) => void }>({ registrar: () => {} });

/** A tela registra como se recarrega */
export function useRefreshDaTela(fn: () => void) {
  const { registrar } = useContext(RefreshCtx);
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    registrar(() => ref.current());
    return () => registrar(null);
  }, [registrar]);
}

export const LayoutApp: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [sessao] = useState(lerSessao);
  const [painel, setPainel] = useState<Painel | null>(null);
  const [statusBanco, setStatusBanco] = useState<StatusBanco | null>(null);
  const [refresh, setRefresh] = useState<(() => void) | null>(null);
  const registrar = useCallback((fn: (() => void) | null) => setRefresh(() => fn), []);

  const recarregarPainel = useCallback(() => {
    api.buscarStatusBanco().then(setStatusBanco).catch(() => setStatusBanco(null));
    api.buscarPainel().then(setPainel).catch(() => setPainel(null));
  }, []);

  useEffect(() => {
    if (sessao.token) recarregarPainel();
  }, [sessao.token, recarregarPainel]);

  // Token vencido (12 h) ou acesso revogado: o servidor responde 401 e volta ao login com o motivo
  useEffect(() => {
    api.aoExpirarSessao((mensagem) => {
      encerrarSessao();
      navigate('/', { replace: true, state: { aviso: mensagem } });
    });
  }, [navigate]);

  if (!sessao.usuario || !sessao.empresa) return <Navigate to="/" replace />;

  const p = painel?.pendencias;
  const contagens: Record<string, number> = {
    '/remessas': Number(p?.boletos_remessa ?? 0) + Number(p?.instrucoes_remessa ?? 0),
    '/ocorrencias': Number(p?.ocorrencias_sem_boleto ?? 0),
    '/extratos': Number(p?.lancamentos_pendentes ?? 0),
  };
  const tela = TELAS[pathname] ?? { titulo: '', subtitulo: '' };
  // Opção que o perfil (BM-Master) não libera: vai para a primeira liberada, ou avisa que não há nenhuma
  const opcoes = painel?.opcoes ?? null;
  const bloqueada = !!opcoes && !opcoes.includes(pathname) && pathname in TELAS;
  const primeira = Object.keys(TELAS).find((k) => opcoes?.includes(k));
  if (bloqueada && primeira) return <Navigate to={primeira} replace />;
  const empresa = sessao.empresa.nome_fantasia || sessao.empresa.razao_social;

  return (
    <AppCtx.Provider value={{ painel, statusBanco, recarregarPainel }}>
      <RefreshCtx.Provider value={{ registrar }}>
        <div className="min-h-screen bg-elegant-bg font-sans text-elegant-text">
          <Sidebar userName={sessao.usuario.nome} cargo={sessao.usuario.cargo || sessao.usuario.email} contagens={contagens} opcoes={opcoes} />
          <div className="lg:ml-[var(--larg-menu)] h-screen flex flex-col min-w-0 overflow-hidden">
            <TelaHeader
              titulo={tela.titulo}
              subtitulo={tela.subtitulo}
              empresaNome={empresa}
              onRefresh={() => {
                refresh?.();
                recarregarPainel();
              }}
            />
            <div className="flex-1 min-h-0 flex flex-col">
              {bloqueada ? (
                <p className="p-6 text-sm text-stone-500">Nenhuma opção deste módulo liberada para o seu perfil.</p>
              ) : (
                <Outlet />
              )}
            </div>
            <RodapeSistema base={statusBanco?.database} empresa={empresa} usuario={sessao.usuario.nome} />
          </div>
        </div>
      </RefreshCtx.Provider>
    </AppCtx.Provider>
  );
};
