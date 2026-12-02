import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import * as api from '@/lib/api';
import { lerSessao, salvarSessao } from '@/lib/session';
import { limparConfigListas } from '@/lib/config-listas-cliente';
import { LayoutApp } from '@/components/LayoutApp';
import Login from './app/page';
import Painel from './app/painel/page';
import Boletos from './app/boletos/page';
import Remessas from './app/remessas/page';
import Retornos from './app/retornos/page';
import Ocorrencias from './app/ocorrencias/page';
import Extratos from './app/extratos/page';
import Contas from './app/contas/page';
import Chaves from './app/chaves/page';
import Log from './app/log/page';

/**
 * Link vindo de outro módulo (erp-financ: menu "Rotinas Bancárias"): #sso=<token de 5 min>.
 * O hash sai da barra de endereço na hora; o token vira uma sessão normal (só nesta aba).
 */
const sso = new URLSearchParams(window.location.hash.slice(1)).get('sso');
if (sso) window.history.replaceState(null, '', window.location.pathname + window.location.search);

/** Uma rota por tela; o login fica fora da casca (sem menu) */
export const App: React.FC = () => {
  const navigate = useNavigate();
  const [entrando, setEntrando] = useState(!!sso);

  useEffect(() => {
    if (!sso) return;
    const salva = lerSessao();
    api.definirToken(sso);
    api
      .renovarSessao()
      .then((r) => {
        api.definirToken(r.token);
        limparConfigListas();
        salvarSessao(r.usuario, r.empresa, r.token, false);
        navigate('/painel', { replace: true });
      })
      .catch((e) => {
        // Link vencido ou usuário sem acesso: segue a sessão salva, se houver
        api.definirToken(salva.token);
        if (!salva.token) navigate('/', { replace: true, state: { aviso: e.message } });
      })
      .finally(() => setEntrando(false));
  }, [navigate]);

  if (entrando) return <div className="h-screen flex items-center justify-center text-sm text-stone-500 bg-elegant-bg">Entrando…</div>;

  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route element={<LayoutApp />}>
        <Route path="/painel" element={<Painel />} />
        <Route path="/boletos" element={<Boletos />} />
        <Route path="/remessas" element={<Remessas />} />
        <Route path="/retornos" element={<Retornos />} />
        <Route path="/ocorrencias" element={<Ocorrencias />} />
        <Route path="/extratos" element={<Extratos />} />
        <Route path="/contas" element={<Contas />} />
        <Route path="/chaves" element={<Chaves />} />
        <Route path="/log" element={<Log />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
