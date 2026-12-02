import React, { useState } from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import * as api from '@/lib/api';
import { ColunaLista, ListaCrm } from '@/components/ListaCrm';
import { AvisoErro } from '@/components/AvisoErro';
import { useLinhas } from '@/components/comum';
import { formatarDataHora } from '@/lib/formatters';

interface RegistroLog {
  id: number;
  operacao: string;
  url: string;
  referencia: string | null;
  sucesso: number;
  codigo_status: string | null;
  motivo: string | null;
  duracao_ms: number;
  criado_em: string;
}

const COLUNAS: ColunaLista<RegistroLog>[] = [
  { key: 'criado_em', label: 'Quando', alinhar: 'centro', largura: 140, render: (l) => formatarDataHora(l.criado_em) },
  { key: 'operacao', label: 'Operação', largura: 140 },
  { key: 'referencia', label: 'Referência', largura: 160, render: (l) => l.referencia || '—' },
  {
    key: 'sucesso',
    label: 'Resultado',
    alinhar: 'centro',
    largura: 90,
    render: (l) =>
      l.sucesso ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-500 inline" aria-label="Sucesso" />
      ) : (
        <XCircle className="w-4 h-4 text-red-500 inline" aria-label="Falha" />
      ),
  },
  { key: 'codigo_status', label: 'Status', alinhar: 'numero', largura: 80, render: (l) => l.codigo_status ?? '—' },
  { key: 'duracao_ms', label: 'Tempo (ms)', alinhar: 'numero', largura: 100 },
  { key: 'motivo', label: 'Retorno', largura: 320, render: (l) => <span title={l.motivo || undefined}>{l.motivo || '—'}</span> },
];

/**
 * Log de comunicação com as APIs dos bancos. Um clique seleciona a chamada e abre o envio e o retorno logo abaixo dela.
 */
export default function LogPage() {
  const { linhas, carregando, erro, setErro, corte } = useLinhas(api.listarLog as (c: api.ConsultaGrade) => Promise<api.PaginaGrade<RegistroLog>>, 'criado_em');
  const [detalhe, setDetalhe] = useState<{ id: number; envio: string; retorno: string; url: string } | null>(null);

  const abrir = async (linha: RegistroLog) => {
    // O envio e o retorno são grandes: só vêm quando a linha é aberta
    if (detalhe?.id === linha.id) return;
    setDetalhe(null);
    try {
      const completo = await api.buscarLog(linha.id);
      setDetalhe({ id: linha.id, envio: completo.envio, retorno: completo.retorno, url: completo.url });
    } catch (e: any) {
      setErro(e.message);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      <ListaCrm
        className="flex-1"
        id="log"
        linhas={linhas}
        carregando={carregando}
        chave={(l) => l.id}
        colunas={COLUNAS}
        vazio="Nenhuma comunicação registrada."
        barraExtra={corte}
        onClique={abrir}
        detalhe={(l) =>
          detalhe?.id !== l.id ? (
            <div className="px-4 py-3 text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
              Carregando o envio e o retorno…
            </div>
          ) : (
            <div>
              <div className="px-4 pt-2 text-[10px] font-semibold uppercase tracking-wider text-stone-400 truncate">{detalhe.url}</div>
              <div className="grid grid-cols-1 xl:grid-cols-2">
                {[
                  ['Envio', detalhe.envio],
                  ['Retorno', detalhe.retorno],
                ].map(([titulo, texto], i) => (
                  <div key={titulo} className={i === 0 ? 'xl:border-r border-stone-200 dark:border-stone-800' : ''}>
                    <div className="px-4 pt-2 text-[10px] font-semibold uppercase tracking-wider text-stone-400">{titulo}</div>
                    <pre className="px-4 py-2 text-[10px] font-mono whitespace-pre-wrap break-all max-h-56 overflow-auto text-stone-700 dark:text-stone-300">
                      {texto || '—'}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          )
        }
      />
      <div className="px-4 py-2 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/40 text-[11px] text-stone-500 dark:text-stone-400 shrink-0">
        Clique numa chamada para ver o que foi enviado ao banco e a resposta logo abaixo dela (segredos e tokens mascarados).
      </div>
      {erro && <AvisoErro mensagem={erro} onFechar={() => setErro(null)} />}
    </div>
  );
}
