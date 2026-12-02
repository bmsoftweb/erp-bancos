import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import * as api from '@/lib/api';
import { Conta } from '@/lib/types';
import { Etiqueta, Selecao } from './ui';
import { useRefreshDaTela } from '@/components/LayoutApp';
import { HINT_CLASS, SecaoCrm } from '@/components/FormCrm';

/** Seção das telas de formulário (TelaCheia), com a explicação opcional abaixo do título */
export const Bloco: React.FC<{ titulo: string; descricao?: string; children: React.ReactNode }> = ({ titulo, descricao, children }) => (
  <SecaoCrm titulo={titulo}>
    {descricao && <p className={`${HINT_CLASS} -mt-1 mb-2`}>{descricao}</p>}
    {children}
  </SecaoCrm>
);

/** Quantas linhas uma lista traz do servidor; busca, ordem e páginas ficam no ListaCrm */
const LIMITE_LINHAS = 1000;

/**
 * Linhas de uma lista: o servidor aplica os filtros da tela e devolve as mais recentes (até LIMITE_LINHAS).
 * Recarrega quando os filtros mudam e pelo botão do cabeçalho. `corte` avisa quando ficou registro de fora.
 */
export function useLinhas<T>(carregar: (c: api.ConsultaGrade, f?: api.Filtros) => Promise<api.PaginaGrade<T>>, ordem: string, filtros: api.Filtros = {}) {
  const [linhas, setLinhas] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const chave = JSON.stringify(filtros);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    try {
      const r = await carregar({ pagina: 1, porPagina: LIMITE_LINHAS, busca: '', ordem, direcao: 'desc' }, JSON.parse(chave));
      setLinhas(r.data);
      setTotal(r.total);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, [carregar, ordem, chave]);
  useEffect(() => void recarregar(), [recarregar]);
  useRefreshDaTela(recarregar);

  const corte =
    total > linhas.length ? (
      <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap" title="Use os filtros para achar os registros mais antigos">
        Mostrando os {linhas.length} mais recentes de {total}
      </span>
    ) : null;
  return { linhas, total, carregando, erro, setErro, recarregar, corte };
}

/** "3 ocorrência(s) nova(s), 1 já conhecida(s)." do retorno por arquivo ou pela API */
export const resumoOcorrencias = (r: { novas: number; repetidas: number; semBoleto: number }) =>
  `${r.novas} ocorrência(s) nova(s)` + (r.repetidas ? `, ${r.repetidas} já conhecida(s)` : '') + (r.semBoleto ? `, ${r.semBoleto} sem boleto` : '') + '.';

/** Contas de cobrança da empresa, para os seletores das telas */
export function useContas(versao = 0) {
  const [contas, setContas] = useState<Conta[]>([]);
  useEffect(() => {
    api.listarContas().then(setContas).catch(() => setContas([]));
  }, [versao]);
  return contas;
}

export const nomeConta = (c: Conta) => `${c.descricao} (${c.banco_codigo})`;

/** Select de conta; `todas` acrescenta a opção vazia de filtro */
export const SeletorConta: React.FC<{
  contas: Conta[];
  valor: number | '';
  onTrocar: (id: number | '') => void;
  todas?: string;
  rotulo?: string;
  className?: string;
}> = ({ contas, valor, onTrocar, todas, rotulo, className = 'w-56' }) => (
  <Selecao
    rotulo={rotulo}
    className={className}
    value={valor}
    onChange={(e) => onTrocar(e.target.value ? Number(e.target.value) : '')}
    opcoes={[
      ...(todas ? [{ valor: '', rotulo: todas }] : []),
      ...contas.filter((c) => c.ativo || c.id === valor).map((c) => ({ valor: c.id, rotulo: nomeConta(c) })),
    ]}
  />
);

/** Etiqueta colorida a partir de um mapa (situação, tipo...) */
export const etiqueta = (mapa: Record<string, { rotulo: string; classe: string }>, valor: string) => {
  const e = mapa[valor] || { rotulo: valor, classe: 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300' };
  return <Etiqueta texto={e.rotulo} classe={e.classe} />;
};

/** Janela modal das ações (Esc e X fecham, menos enquanto `ocupado`) */
export const Dialogo: React.FC<{
  titulo: string;
  descricao?: React.ReactNode;
  children?: React.ReactNode;
  rodape: React.ReactNode;
  onFechar: () => void;
  ocupado?: boolean;
  largura?: string;
}> = ({ titulo, descricao, children, rodape, onFechar, ocupado, largura = 'max-w-lg' }) => {
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && !ocupado && fechar.current();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [ocupado]);

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className={`bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl w-full ${largura} max-h-[90vh] flex flex-col`}>
        <div className="px-5 py-4 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-stone-800 dark:text-stone-100">{titulo}</h3>
            {descricao && <div className="text-xs text-stone-600 dark:text-stone-300 mt-1">{descricao}</div>}
          </div>
          <button type="button" onClick={onFechar} disabled={ocupado} className="text-stone-400 hover:text-stone-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {children && <div className="px-5 pb-4 flex flex-col gap-3 overflow-y-auto">{children}</div>}
        <div className="px-5 py-3 border-t border-stone-200 dark:border-stone-800 flex justify-end gap-2 shrink-0">{rodape}</div>
      </div>
    </div>
  );
};

/** Botão que abre o seletor de arquivo do sistema e devolve o escolhido */
export const EscolherArquivo: React.FC<{
  aceitar: string;
  onEscolher: (arquivo: File) => void;
  children: (abrir: () => void) => React.ReactNode;
}> = ({ aceitar, onEscolher, children }) => {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={aceitar}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onEscolher(f);
        }}
      />
      {children(() => input.current?.click())}
    </>
  );
};

/** Ação com erro no canto e sucesso no toast: { ocupado, erro, feito, executar } */
export function useAcao() {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const executar = async (chave: string, acao: () => Promise<string | void>) => {
    setOcupado(chave);
    setErro(null);
    try {
      const msg = await acao();
      if (msg) setFeito(msg);
      return true;
    } catch (err: any) {
      setErro(err.message || String(err));
      return false;
    } finally {
      setOcupado(null);
    }
  };
  return { ocupado, erro, setErro, feito, setFeito, executar };
}
