import React, { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import * as api from '@/lib/api';
import { Retorno } from '@/lib/types';
import { ColunaLista, ListaCrm } from '@/components/ListaCrm';
import { BotaoAcao } from '@/components/MenuAcoes';
import { Botao } from '@/components/ui';
import { AvisoErro, AvisoSucesso } from '@/components/AvisoErro';
import { useProgresso } from '@/components/ProgressoModal';
import { useApp } from '@/components/LayoutApp';
import { EscolherArquivo, SeletorConta, resumoOcorrencias, useAcao, useContas, useLinhas } from '@/components/comum';
import { formatarData, formatarDataHora } from '@/lib/formatters';

const COLUNAS: ColunaLista<Retorno>[] = [
  { key: 'criado_em', label: 'Importado em', alinhar: 'centro', largura: 140, render: (r) => formatarDataHora(r.criado_em) },
  { key: 'data_arquivo', label: 'Data do arquivo', alinhar: 'centro', largura: 110, render: (r) => formatarData(r.data_arquivo) },
  { key: 'numero', label: 'NSA', alinhar: 'numero', largura: 70, render: (r) => r.numero ?? '—' },
  { key: 'conta', label: 'Conta', largura: 180 },
  { key: 'nome_arquivo', label: 'Arquivo', largura: 200 },
  { key: 'qtde_registros', label: 'Ocorrências', alinhar: 'numero', largura: 100 },
  { key: 'liquidacoes', label: 'Liquidações', alinhar: 'numero', largura: 100 },
  { key: 'sem_boleto', label: 'Sem boleto', alinhar: 'numero', largura: 100 },
];

export default function RetornosPage() {
  const { recarregarPainel } = useApp();
  const [conta, setConta] = useState<number | ''>('');
  const contas = useContas();
  const acao = useAcao();
  const progresso = useProgresso();
  const lista = useLinhas(api.listarRetornos, 'criado_em', { conta });

  const importar = (arquivo: File) =>
    acao.executar('importar', async () => {
      if (!conta) throw new Error('Escolha a conta do arquivo de retorno.');
      const base64 = await api.lerArquivoBase64(arquivo);
      const r = await progresso.aguardar('Importando o retorno', 'Lendo as ocorrências…', () => api.importarRetorno(conta, arquivo.name, base64));
      void lista.recarregar();
      recarregarPainel();
      return `Retorno importado: ${resumoOcorrencias(r)}`;
    });

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {acao.erro && <AvisoErro mensagem={acao.erro} onFechar={() => acao.setErro(null)} />}
      {acao.feito && <AvisoSucesso mensagem={acao.feito} onFechar={() => acao.setFeito(null)} />}
      {lista.erro && <AvisoErro mensagem={lista.erro} onFechar={() => lista.setErro(null)} />}
      {progresso.modal}
      <ListaCrm
        className="flex-1"
        id="retornos"
        linhas={lista.linhas}
        carregando={lista.carregando}
        chave={(r) => r.id}
        colunas={COLUNAS}
        acoes={(r) => <BotaoAcao icone={Download} titulo="Baixar" descricao="Arquivo de retorno importado" onClick={() => acao.executar(`baixar-${r.id}`, () => api.baixarRetorno(r.id))} />}
        vazio="Nenhum arquivo de retorno importado."
        barraExtra={
          <>
            {lista.corte}
            <SeletorConta contas={contas} valor={conta} onTrocar={setConta} todas="Todas as contas" />
            <EscolherArquivo aceitar=".ret,.txt,.RET,.TXT" onEscolher={importar}>
              {(abrir) => (
                <Botao
                  variante="primario"
                  icone={<Upload className="w-3.5 h-3.5" />}
                  disabled={!conta}
                  title={!conta ? 'Escolha a conta do arquivo' : undefined}
                  carregando={acao.ocupado === 'importar'}
                  onClick={abrir}
                >
                  Importar retorno
                </Botao>
              )}
            </EscolherArquivo>
          </>
        }
      />
    </div>
  );
}
