import React, { useState } from 'react';
import { CheckCheck, EyeOff, Undo2, Upload } from 'lucide-react';
import * as api from '@/lib/api';
import { Lancamento } from '@/lib/types';
import { ColunaLista, ListaCrm } from '@/components/ListaCrm';
import { BotaoAcao, Vazio } from '@/components/MenuAcoes';
import { useApp } from '@/components/LayoutApp';
import { Botao, Selecao, Texto } from '@/components/ui';
import { AvisoErro, AvisoSucesso } from '@/components/AvisoErro';
import { useProgresso } from '@/components/ProgressoModal';
import { Dialogo, EscolherArquivo, SeletorConta, etiqueta, useAcao, useContas, useLinhas } from '@/components/comum';
import { SITUACOES_LANCAMENTO, formatarData, formatarDataHora, formatarMoeda, opcoesFiltro } from '@/lib/formatters';

/**
 * Extrato importado por OFX e a conciliação. Quem concilia de verdade é o
 * módulo financeiro do ERP (pela API); aqui dá para conferir e marcar à mão.
 */
const COLUNAS: ColunaLista<Lancamento>[] = [
  { key: 'data_lancamento', label: 'Data', alinhar: 'centro', largura: 100, render: (l) => formatarData(l.data_lancamento) },
  { key: 'historico', label: 'Histórico', largura: 280, render: (l) => <span title={l.historico || undefined}>{l.historico || '—'}</span> },
  { key: 'documento', label: 'Documento', largura: 120, render: (l) => l.documento || '—' },
  {
    key: 'valor',
    label: 'Valor',
    alinhar: 'numero',
    largura: 120,
    render: (l) => <span className={Number(l.valor) < 0 ? 'text-red-600 dark:text-red-400' : ''}>{formatarMoeda(l.valor)}</span>,
  },
  { key: 'situacao', label: 'Situação', alinhar: 'centro', largura: 110, render: (l) => etiqueta(SITUACOES_LANCAMENTO, l.situacao) },
  { key: 'referencia_conciliacao', label: 'Lançamento no ERP', largura: 150, render: (l) => l.referencia_conciliacao || '—' },
  {
    key: 'liquidacoes',
    label: 'Boletos',
    alinhar: 'numero',
    largura: 80,
    render: (l) => (l.liquidacoes ? <span title="Liquidações de boleto cobertas por este crédito">{l.liquidacoes}</span> : '—'),
  },
  { key: 'conta', label: 'Conta', largura: 160 },
  { key: 'conciliado_em', label: 'Conciliado em', alinhar: 'centro', largura: 140, render: (l) => formatarDataHora(l.conciliado_em) },
];

export default function ExtratosPage() {
  const { recarregarPainel } = useApp();
  const [conta, setConta] = useState<number | ''>('');
  const [situacao, setSituacao] = useState('pendente');
  const [conciliando, setConciliando] = useState<Lancamento | null>(null);
  const [referencia, setReferencia] = useState('');
  const contas = useContas();
  const acao = useAcao();
  const progresso = useProgresso();
  const lista = useLinhas(api.listarLancamentos, 'data_lancamento', { conta, situacao });

  const atualizou = () => {
    void lista.recarregar();
    recarregarPainel();
  };

  const importar = (arquivo: File) =>
    acao.executar('importar', async () => {
      if (!conta) throw new Error('Escolha a conta do extrato.');
      const base64 = await api.lerArquivoBase64(arquivo);
      const r = await progresso.aguardar('Importando o extrato', 'Lendo o OFX…', () => api.importarOfx(conta, arquivo.name, base64));
      atualizou();
      return (
        `Extrato importado: ${r.novos} lançamento(s) novo(s)` +
        (r.repetidos ? `, ${r.repetidos} já importado(s)` : '') +
        (r.vinculados ? `; ${r.vinculados} liquidação(ões) de boleto ligada(s) ao crédito do banco` : '') +
        '.'
      );
    });

  const marcar = (l: Lancamento, acaoLanc: 'conciliar' | 'ignorar' | 'desfazer', ref?: string) =>
    acao.executar(`${acaoLanc}-${l.id}`, async () => {
      await api.marcarLancamento(l.id, acaoLanc, ref);
      atualizou();
      return acaoLanc === 'conciliar' ? 'Lançamento conciliado.' : acaoLanc === 'ignorar' ? 'Lançamento ignorado.' : 'Lançamento voltou a pendente.';
    });

  // Posições fixas: Conciliar e, na segunda, Ignorar ou Desfazer (nunca aparecem juntos)
  const acoes = (l: Lancamento) =>
    l.situacao === 'pendente' ? (
      <>
        <BotaoAcao icone={CheckCheck} titulo="Conciliar" descricao="Informar o lançamento do ERP que cobre este" tom="verde" onClick={() => { setReferencia(''); setConciliando(l); }} />
        <BotaoAcao icone={EyeOff} titulo="Ignorar" descricao="Não precisa de conciliação" carregando={acao.ocupado === `ignorar-${l.id}`} onClick={() => marcar(l, 'ignorar')} />
      </>
    ) : (
      <>
        <Vazio icone={CheckCheck} titulo="Conciliar" />
        <BotaoAcao icone={Undo2} titulo="Desfazer" descricao="Voltar a pendente" carregando={acao.ocupado === `desfazer-${l.id}`} onClick={() => marcar(l, 'desfazer')} />
      </>
    );

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {acao.erro && <AvisoErro mensagem={acao.erro} onFechar={() => acao.setErro(null)} />}
      {acao.feito && <AvisoSucesso mensagem={acao.feito} onFechar={() => acao.setFeito(null)} />}
      {progresso.modal}
      <ListaCrm
        className="flex-1"
        id="lancamentos"
        linhas={lista.linhas}
        carregando={lista.carregando}
        chave={(l) => l.id}
        colunas={COLUNAS}
        acoes={acoes}
        vazio="Nenhum lançamento de extrato."
        barraExtra={
          <>
            {lista.corte}
            <Selecao className="w-32" value={situacao} onChange={(e) => setSituacao(e.target.value)} opcoes={opcoesFiltro(SITUACOES_LANCAMENTO)} />
            <SeletorConta contas={contas} valor={conta} onTrocar={setConta} todas="Todas as contas" />
            <EscolherArquivo aceitar=".ofx,.OFX" onEscolher={importar}>
              {(abrir) => (
                <Botao
                  variante="primario"
                  icone={<Upload className="w-3.5 h-3.5" />}
                  disabled={!conta}
                  title={!conta ? 'Escolha a conta do extrato' : undefined}
                  carregando={acao.ocupado === 'importar'}
                  onClick={abrir}
                >
                  Importar OFX
                </Botao>
              )}
            </EscolherArquivo>
          </>
        }
      />
      {lista.erro && <AvisoErro mensagem={lista.erro} onFechar={() => lista.setErro(null)} />}

      {conciliando && (
        <Dialogo
          titulo="Conciliar lançamento"
          descricao={`${formatarData(conciliando.data_lancamento)} • ${conciliando.historico || ''} • ${formatarMoeda(conciliando.valor)}`}
          onFechar={() => setConciliando(null)}
          ocupado={acao.ocupado === `conciliar-${conciliando.id}`}
          rodape={
            <>
              <Botao onClick={() => setConciliando(null)}>Voltar</Botao>
              <Botao
                variante="primario"
                disabled={!referencia.trim()}
                carregando={acao.ocupado === `conciliar-${conciliando.id}`}
                onClick={async () => (await marcar(conciliando, 'conciliar', referencia)) && setConciliando(null)}
              >
                Conciliar
              </Botao>
            </>
          }
        >
          <Texto rotulo="Lançamento no ERP" autoFocus required maxLength={80} value={referencia} onChange={(e) => setReferencia(e.target.value)} dica="Ex.: MOV-789" />
        </Dialogo>
      )}
    </div>
  );
}
