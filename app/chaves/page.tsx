import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Copy } from 'lucide-react';
import * as api from '@/lib/api';
import { ChaveApi } from '@/lib/types';
import { ColunaLista, ListaCrm } from '@/components/ListaCrm';
import { BotaoAcao, Vazio } from '@/components/MenuAcoes';
import { useRefreshDaTela } from '@/components/LayoutApp';
import { Botao, Confirmacao, Texto } from '@/components/ui';
import { AvisoErro, AvisoSucesso } from '@/components/AvisoErro';
import { Dialogo, useAcao } from '@/components/comum';
import { formatarDataHora } from '@/lib/formatters';

/**
 * Chaves de API dos módulos do ERP. A chave completa aparece uma vez, na
 * criação; o banco guarda só o hash dela.
 */
const COLUNAS: ColunaLista<ChaveApi>[] = [
  { key: 'nome', label: 'Módulo', largura: 220, render: (c) => <span className={c.ativo ? '' : 'line-through text-stone-400'}>{c.nome}</span> },
  { key: 'prefixo', label: 'Início da chave', largura: 140, render: (c) => `${c.prefixo}…` },
  { key: 'ativo', label: 'Situação', alinhar: 'centro', largura: 100, render: (c) => (c.ativo ? 'Ativa' : 'Revogada') },
  { key: 'ultimo_uso', label: 'Último uso', alinhar: 'centro', largura: 140, render: (c) => formatarDataHora(c.ultimo_uso) },
  { key: 'criado_em', label: 'Criada em', alinhar: 'centro', largura: 140, render: (c) => formatarDataHora(c.criado_em) },
];

export default function ChavesPage() {
  const [linhas, setLinhas] = useState<ChaveApi[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState('');
  const [criada, setCriada] = useState<{ nome: string; chave: string } | null>(null);
  const [revogando, setRevogando] = useState<ChaveApi | null>(null);
  const acao = useAcao();

  const recarregar = useCallback(async () => {
    try {
      setLinhas(await api.listarChaves());
    } catch (e: any) {
      acao.setErro(e.message);
    } finally {
      setCarregando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => void recarregar(), [recarregar]);
  useRefreshDaTela(recarregar);

  const criar = () =>
    acao.executar('criar', async () => {
      const r = await api.criarChave(nome);
      setCriando(false);
      setCriada({ nome, chave: r.chave });
      void recarregar();
    });

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {acao.erro && <AvisoErro mensagem={acao.erro} onFechar={() => acao.setErro(null)} />}
      {acao.feito && <AvisoSucesso mensagem={acao.feito} onFechar={() => acao.setFeito(null)} />}
      <ListaCrm
        className="flex-1"
        id="chaves"
        linhas={linhas}
        carregando={carregando}
        chave={(c) => c.id}
        colunas={COLUNAS}
        onNovo={() => {
          setNome('');
          setCriando(true);
        }}
        rotuloNovo="Nova chave"
        vazio="Nenhuma chave de API criada."
        acoes={(c) =>
          c.ativo ? (
            <BotaoAcao icone={Ban} titulo="Revogar" descricao="O módulo deixa de acessar na hora" tom="perigo" onClick={() => setRevogando(c)} />
          ) : (
            <Vazio icone={Ban} titulo="Revogar" />
          )
        }
      />

      {criando && (
        <Dialogo
          titulo="Nova chave de API"
          descricao="Uma chave por módulo do ERP (Financeiro, PDV, Contratos…), para poder revogar só a dele."
          onFechar={() => setCriando(false)}
          ocupado={acao.ocupado === 'criar'}
          rodape={
            <>
              <Botao onClick={() => setCriando(false)}>Cancelar</Botao>
              <Botao variante="primario" disabled={!nome.trim()} carregando={acao.ocupado === 'criar'} onClick={criar}>Criar chave</Botao>
            </>
          }
        >
          <Texto rotulo="Módulo" autoFocus required maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} />
        </Dialogo>
      )}

      {criada && (
        <Dialogo
          titulo={`Chave do módulo ${criada.nome}`}
          descricao="Copie agora: ela não aparece de novo. No módulo, envie no header Authorization: Bearer <chave>."
          onFechar={() => setCriada(null)}
          rodape={
            <>
              <Botao
                icone={<Copy className="w-3.5 h-3.5" />}
                onClick={() => navigator.clipboard.writeText(criada.chave).then(() => acao.setFeito('Chave copiada.'), () => acao.setErro('Não foi possível copiar: selecione e copie à mão.'))}
              >
                Copiar
              </Botao>
              <Botao variante="primario" onClick={() => setCriada(null)}>Fechar</Botao>
            </>
          }
        >
          <Texto readOnly value={criada.chave} />
        </Dialogo>
      )}

      <Confirmacao
        aberto={!!revogando}
        titulo={`Revogar a chave do módulo ${revogando?.nome}?`}
        mensagem="O módulo deixa de acessar o BM-Bancos na hora. Para voltar, crie uma chave nova e configure no módulo."
        rotuloConfirmar="Revogar"
        onConfirmar={() => {
          const c = revogando!;
          setRevogando(null);
          acao.executar(`revogar-${c.id}`, async () => {
            await api.revogarChave(c.id);
            await recarregar();
            return `Chave do módulo ${c.nome} revogada.`;
          });
        }}
        onCancelar={() => setRevogando(null)}
      />
    </div>
  );
}
