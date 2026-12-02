import React, { useState } from 'react';
import { Ban, CheckCheck, Download, FilePlus2 } from 'lucide-react';
import * as api from '@/lib/api';
import { Remessa } from '@/lib/types';
import { ColunaLista, ListaCrm } from '@/components/ListaCrm';
import { BotaoAcao, Vazio } from '@/components/MenuAcoes';
import { Botao, Confirmacao } from '@/components/ui';
import { AvisoErro, AvisoSucesso } from '@/components/AvisoErro';
import { useProgresso } from '@/components/ProgressoModal';
import { useApp } from '@/components/LayoutApp';
import { SeletorConta, etiqueta, useAcao, useContas, useLinhas } from '@/components/comum';
import { SITUACOES_REMESSA, formatarDataHora, formatarMoeda } from '@/lib/formatters';

const COLUNAS: ColunaLista<Remessa>[] = [
  { key: 'criado_em', label: 'Gerada em', alinhar: 'centro', largura: 140, render: (r) => formatarDataHora(r.criado_em) },
  { key: 'numero', label: 'NSA', alinhar: 'numero', largura: 70 },
  { key: 'conta', label: 'Conta', largura: 180 },
  { key: 'nome_arquivo', label: 'Arquivo', largura: 200 },
  { key: 'layout', label: 'Layout', alinhar: 'centro', largura: 90, render: (r) => `CNAB ${r.layout}` },
  { key: 'qtde_registros', label: 'Registros', alinhar: 'numero', largura: 90 },
  { key: 'valor_total', label: 'Valor', alinhar: 'numero', largura: 120, render: (r) => formatarMoeda(r.valor_total) },
  { key: 'situacao', label: 'Situação', alinhar: 'centro', largura: 110, render: (r) => etiqueta(SITUACOES_REMESSA, r.situacao) },
];

export default function RemessasPage() {
  const { recarregarPainel } = useApp();
  const [versao, setVersao] = useState(0);
  const [conta, setConta] = useState<number | ''>('');
  const [cancelando, setCancelando] = useState<Remessa | null>(null);
  const contas = useContas(versao);
  const acao = useAcao();
  const progresso = useProgresso();
  const lista = useLinhas(api.listarRemessas, 'criado_em', { conta });
  const escolhida = contas.find((c) => c.id === conta);
  const pendentes = escolhida ? Number(escolhida.boletos_remessa) + Number(escolhida.instrucoes_remessa) : 0;

  const atualizou = () => {
    setVersao((n) => n + 1);
    void lista.recarregar();
    recarregarPainel();
  };

  const gerar = () =>
    acao.executar('gerar', async () => {
      if (!escolhida) throw new Error('Escolha a conta da remessa.');
      const r = await progresso.aguardar('Gerando a remessa', 'Montando o arquivo CNAB…', () => api.gerarRemessa(escolhida.id));
      atualizou();
      await api.baixarRemessa(r.id);
      return `Remessa ${r.numero} gerada: ${r.boletos} boleto(s) e ${r.instrucoes} instrução(ões). Envie o arquivo pelo site do banco.`;
    });

  // Posições fixas: Baixar, Marcar como enviada e Cancelar (as duas últimas só enquanto a remessa está gerada)
  const acoes = (r: Remessa) => (
    <>
      <BotaoAcao icone={Download} titulo="Baixar" descricao="Arquivo da remessa para enviar ao banco" onClick={() => acao.executar(`baixar-${r.id}`, () => api.baixarRemessa(r.id))} />
      {r.situacao === 'gerada' ? (
        <>
          <BotaoAcao
            icone={CheckCheck}
            titulo="Marcar como enviada"
            rotulo="Enviada"
            descricao="O arquivo já foi enviado ao banco"
            tom="verde"
            carregando={acao.ocupado === `enviada-${r.id}`}
            onClick={() =>
              acao.executar(`enviada-${r.id}`, async () => {
                await api.marcarRemessaEnviada(r.id);
                atualizou();
                return `Remessa ${r.numero} marcada como enviada.`;
              })
            }
          />
          <BotaoAcao icone={Ban} titulo="Cancelar" descricao="Devolve os boletos e instruções à fila" tom="perigo" onClick={() => setCancelando(r)} />
        </>
      ) : (
        <>
          <Vazio icone={CheckCheck} titulo="Marcar como enviada" rotulo="Enviada" />
          <Vazio icone={Ban} titulo="Cancelar" />
        </>
      )}
    </>
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {acao.erro && <AvisoErro mensagem={acao.erro} onFechar={() => acao.setErro(null)} />}
      {acao.feito && <AvisoSucesso mensagem={acao.feito} onFechar={() => acao.setFeito(null)} />}
      {lista.erro && <AvisoErro mensagem={lista.erro} onFechar={() => lista.setErro(null)} />}
      {progresso.modal}
      <ListaCrm
        className="flex-1"
        id="remessas"
        linhas={lista.linhas}
        carregando={lista.carregando}
        chave={(r) => r.id}
        colunas={COLUNAS}
        acoes={acoes}
        vazio="Nenhuma remessa gerada."
        barraExtra={
          <>
            {lista.corte}
            <SeletorConta contas={contas.filter((c) => c.layout_cnab)} valor={conta} onTrocar={setConta} todas="Todas as contas" />
            <Botao
              variante="primario"
              icone={<FilePlus2 className="w-3.5 h-3.5" />}
              disabled={!escolhida || !pendentes}
              carregando={acao.ocupado === 'gerar'}
              title={!escolhida ? 'Escolha a conta' : !pendentes ? 'Nada na fila desta conta' : undefined}
              onClick={gerar}
            >
              Gerar remessa{escolhida ? ` (${pendentes})` : ''}
            </Botao>
          </>
        }
      />
      <Confirmacao
        aberto={!!cancelando}
        titulo={`Cancelar a remessa ${cancelando?.numero}?`}
        mensagem="Use só se o arquivo não foi enviado ao banco. Os boletos e as instruções voltam para a próxima remessa."
        rotuloConfirmar="Cancelar remessa"
        onConfirmar={() => {
          const r = cancelando!;
          setCancelando(null);
          acao.executar(`cancelar-${r.id}`, async () => {
            await api.cancelarRemessa(r.id);
            atualizou();
            return `Remessa ${r.numero} cancelada.`;
          });
        }}
        onCancelar={() => setCancelando(null)}
      />
    </div>
  );
}
