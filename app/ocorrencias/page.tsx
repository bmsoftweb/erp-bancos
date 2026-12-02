import React, { useState } from 'react';
import { CloudDownload } from 'lucide-react';
import * as api from '@/lib/api';
import { Ocorrencia } from '@/lib/types';
import { ColunaLista, ListaCrm } from '@/components/ListaCrm';
import { Botao, Selecao } from '@/components/ui';
import { AvisoErro, AvisoSucesso } from '@/components/AvisoErro';
import { useProgresso } from '@/components/ProgressoModal';
import { useApp } from '@/components/LayoutApp';
import { SeletorConta, etiqueta, resumoOcorrencias, useAcao, useContas, useLinhas } from '@/components/comum';
import { TIPOS_OCORRENCIA, formatarData, moedaOuTraco, opcoesFiltro } from '@/lib/formatters';

const COLUNAS: ColunaLista<Ocorrencia>[] = [
  { key: 'id', label: 'Nº', alinhar: 'numero', largura: 70 },
  { key: 'data_ocorrencia', label: 'Data', alinhar: 'centro', largura: 100, render: (o) => formatarData(o.data_ocorrencia) },
  { key: 'tipo', label: 'Tipo', alinhar: 'centro', largura: 110, render: (o) => etiqueta(TIPOS_OCORRENCIA, o.tipo) },
  { key: 'nosso_numero', label: 'Nosso número', alinhar: 'numero', largura: 130 },
  { key: 'referencia', label: 'Referência', largura: 130, render: (o) => (o.boleto_id ? o.referencia || '—' : <span className="text-amber-600">sem boleto</span>) },
  { key: 'pagador_nome', label: 'Pagador', largura: 200, render: (o) => o.pagador_nome || '—' },
  { key: 'valor_pago', label: 'Pago', alinhar: 'numero', largura: 110, render: (o) => moedaOuTraco(o.valor_pago) },
  { key: 'valor_tarifa', label: 'Tarifa', alinhar: 'numero', largura: 90, render: (o) => moedaOuTraco(o.valor_tarifa) },
  { key: 'data_credito', label: 'Crédito', alinhar: 'centro', largura: 100, render: (o) => formatarData(o.data_credito) },
  { key: 'origem', label: 'Origem', alinhar: 'centro', largura: 90 },
  {
    key: 'motivo',
    label: 'Motivo',
    largura: 280,
    render: (o) => <span title={o.motivo || undefined}>{`${o.codigo_banco ? `${o.codigo_banco} — ` : ''}${o.motivo || ''}` || '—'}</span>,
  },
];

export default function OcorrenciasPage() {
  const { recarregarPainel } = useApp();
  const [conta, setConta] = useState<number | ''>('');
  const [tipo, setTipo] = useState('');
  const [semBoleto, setSemBoleto] = useState('');
  const contas = useContas();
  const acao = useAcao();
  const progresso = useProgresso();
  const lista = useLinhas(api.listarOcorrencias, 'id', { conta, tipo, semBoleto });
  const escolhida = contas.find((c) => c.id === conta);

  const buscarApi = () =>
    acao.executar('api', async () => {
      const r = await progresso.aguardar('Retorno pela API', 'Consultando liquidações e baixas no banco…', () => api.buscarMovimento(escolhida!.id));
      void lista.recarregar();
      recarregarPainel();
      return `Consulta concluída: ${resumoOcorrencias(r)}`;
    });

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {acao.erro && <AvisoErro mensagem={acao.erro} onFechar={() => acao.setErro(null)} />}
      {acao.feito && <AvisoSucesso mensagem={acao.feito} onFechar={() => acao.setFeito(null)} />}
      {lista.erro && <AvisoErro mensagem={lista.erro} onFechar={() => lista.setErro(null)} />}
      {progresso.modal}
      <ListaCrm
        className="flex-1"
        id="ocorrencias"
        linhas={lista.linhas}
        carregando={lista.carregando}
        chave={(o) => o.id}
        colunas={COLUNAS}
        vazio="Nenhuma ocorrência recebida do banco."
        barraExtra={
          <>
            {lista.corte}
            <Selecao className="w-32" value={tipo} onChange={(e) => setTipo(e.target.value)} opcoes={opcoesFiltro(TIPOS_OCORRENCIA, 'Todos os tipos')} />
            <Selecao
              className="w-32"
              value={semBoleto}
              onChange={(e) => setSemBoleto(e.target.value)}
              opcoes={[{ valor: '', rotulo: 'Com e sem boleto' }, { valor: '1', rotulo: 'Só sem boleto' }]}
            />
            <SeletorConta contas={contas} valor={conta} onTrocar={setConta} todas="Todas as contas" />
            <Botao
              icone={<CloudDownload className="w-3.5 h-3.5" />}
              disabled={!escolhida || !escolhida.tem_credenciais}
              title={!escolhida ? 'Escolha a conta' : !escolhida.tem_credenciais ? 'A conta não tem credenciais da API' : 'Liquidações e baixas desde a última consulta'}
              carregando={acao.ocupado === 'api'}
              onClick={buscarApi}
            >
              Buscar na API
            </Botao>
          </>
        }
      />
    </div>
  );
}
