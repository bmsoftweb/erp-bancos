import React from 'react';
import { FlaskConical } from 'lucide-react';

/**
 * Dados de teste que a API Cobrança do BB exige em homologação
 * (apoio.developers.bb.com.br › Cobranças › Especificações e testes): com outro convênio ou pagador o banco recusa.
 */
export const HOMOLOGACAO_BB = {
  convenio: '3128557',
  carteira: '17',
  variacao: '35',
  pagador: {
    documento: '97965940132',
    nome: 'Odorico Paraguassu',
    cep: '77458000',
    logradouro: 'Avenida Dias Gomes',
    numero: '1970',
    complemento: '',
    bairro: 'Centro',
    cidade: 'Sucupira',
    uf: 'TO',
    email: 'testes@bb.com.br',
  },
};

export const emHomologacaoBB = (c?: { banco_codigo?: string; ambiente?: number | string }) => c?.banco_codigo === '001' && Number(c.ambiente) === 2;

/** Botão da barra do formulário (mesma altura do Cancelar) que preenche os dados de teste do BB */
export const BotaoHomologacaoBB: React.FC<{ onClick: () => void; dica: string }> = ({ onClick, dica }) => (
  <button
    type="button"
    onClick={onClick}
    title="Dados de homologação"
    data-dica-desc={dica}
    className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
  >
    <FlaskConical className="w-3.5 h-3.5" />
    <span>Dados de homologação</span>
  </button>
);
