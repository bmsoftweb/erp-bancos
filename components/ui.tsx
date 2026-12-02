import React from 'react';
import { Loader2 } from 'lucide-react';
import { HINT_CLASS, INPUT_CLASS as INPUT_FORM, LABEL_CLASS } from '@/components/FormCrm';

/** O do FormCrm sem o w-full: a largura vem de quem usa (filtros da barra da lista: w-32, w-56…) */
const INPUT_CLASS = INPUT_FORM.replace('w-full ', '');
import { ConfirmDialog } from '@/components/ConfirmDialog';

const FIELD_CLASS = 'flex flex-col gap-1';

/** Altura comum a campos e botões, para que fiquem alinhados lado a lado */
export const ALTURA_CONTROLE = 'h-[34px]';

// ---------------------------------------------------------------------------
// Campos
// ---------------------------------------------------------------------------

interface CampoProps {
  rotulo: string;
  children: React.ReactNode;
  dica?: string;
  className?: string;
}

export const Campo: React.FC<CampoProps> = ({ rotulo, children, dica, className = '' }) => (
  <div className={`${FIELD_CLASS} ${className}`}>
    <label className={LABEL_CLASS}>{rotulo}</label>
    {children}
    {dica && <span className={HINT_CLASS}>{dica}</span>}
  </div>
);

/*
 * Com rótulo, o className vai para o bloco rótulo + campo, que é quem ocupa a
 * célula da grade (lg:col-span-*, flex-1, w-24...). No <input> ele não tinha
 * efeito nenhum e todo campo ficava com uma coluna só.
 *
 * Por isso o className é só de layout. Fonte não se muda por ali — o rótulo
 * herdaria junto. E nem é para mudar: todo campo tem a mesma família, o mesmo
 * tamanho e o mesmo peso, sem destaque para data, número ou código.
 */

type TextoProps = React.InputHTMLAttributes<HTMLInputElement> & { rotulo?: string; dica?: string };

export const Texto: React.FC<TextoProps> = ({ rotulo, dica, className = '', ...props }) => {
  const estilo = `${INPUT_CLASS} ${ALTURA_CONTROLE} w-full`;
  if (!rotulo) {
    return <input {...props} className={`${estilo} ${className}`} />;
  }
  return (
    <Campo rotulo={rotulo} dica={dica} className={className}>
      <input {...props} className={estilo} />
    </Campo>
  );
};

type AreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { rotulo?: string; dica?: string };

export const Area: React.FC<AreaProps> = ({ rotulo, dica, className = '', ...props }) => {
  // Textarea é a exceção da regra de selecionar tudo ao focar
  if (!rotulo) {
    return <textarea {...props} className={`${INPUT_CLASS} w-full resize-y ${className}`} />;
  }
  return (
    <Campo rotulo={rotulo} dica={dica} className={className}>
      <textarea {...props} className={`${INPUT_CLASS} w-full resize-y`} />
    </Campo>
  );
};

type SelecaoProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  rotulo?: string;
  dica?: string;
  opcoes: { valor: string | number; rotulo: string }[];
};

export const Selecao: React.FC<SelecaoProps> = ({ rotulo, dica, opcoes, className = '', ...props }) => {
  const opcoesRenderizadas = opcoes.map((o) => (
    <option key={String(o.valor)} value={o.valor}>
      {o.rotulo}
    </option>
  ));

  if (!rotulo) {
    return (
      <select {...props} className={`${INPUT_CLASS} ${ALTURA_CONTROLE} cursor-pointer shrink-0 ${className || 'w-full'}`}>
        {opcoesRenderizadas}
      </select>
    );
  }
  return (
    <Campo rotulo={rotulo} dica={dica} className={className}>
      <select {...props} className={`${INPUT_CLASS} ${ALTURA_CONTROLE} w-full cursor-pointer`}>
        {opcoesRenderizadas}
      </select>
    </Campo>
  );
};

// ---------------------------------------------------------------------------
// Botões
// ---------------------------------------------------------------------------

interface BotaoProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'primario' | 'neutro' | 'perigo' | 'sucesso';
  icone?: React.ReactNode;
  carregando?: boolean;
}

const VARIANTES: Record<string, string> = {
  primario: 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600',
  neutro:
    'bg-white hover:bg-stone-100 text-stone-700 border-stone-300 dark:bg-stone-800 dark:hover:bg-stone-700 dark:text-stone-200 dark:border-stone-700',
  perigo: 'bg-red-600 hover:bg-red-700 text-white border-red-600',
  sucesso: 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600',
};

export const Botao: React.FC<BotaoProps> = ({
  variante = 'neutro',
  icone,
  carregando,
  children,
  className = '',
  disabled,
  ...props
}) => (
  <button
    type="button"
    {...props}
    disabled={disabled || carregando}
    className={`${ALTURA_CONTROLE} inline-flex items-center justify-center gap-2 px-3 border rounded-lg
      text-xs font-semibold transition-colors cursor-pointer shrink-0
      disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTES[variante]} ${className}`}
  >
    {carregando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : icone}
    {children}
  </button>
);

// ---------------------------------------------------------------------------
// Blocos de tela
// ---------------------------------------------------------------------------

/**
 * Bloco de conteúdo de uma tela.
 *
 * `chapado` (padrão) segue as telas do b2b admin: sem caixa, sem canto arredondado e
 * sem sombra — o bloco encosta nas bordas da área útil e se separa do próximo por uma
 * linha, com o título num rótulo pequeno em maiúsculas, como os grupos do RecordForm.
 * `cartao` é o visual de cartão, reservado ao painel.
 */
export const Secao: React.FC<{
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
  acoes?: React.ReactNode;
  variante?: 'chapado' | 'cartao';
}> = ({ titulo, descricao, children, acoes, variante = 'chapado' }) => {
  if (variante === 'cartao') {
    return (
      <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
        <header className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-sm font-bold text-stone-800 dark:text-stone-100">{titulo}</h2>
            {descricao && <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">{descricao}</p>}
          </div>
          {acoes && <div className="flex items-center gap-2 flex-wrap">{acoes}</div>}
        </header>
        <div className="p-4">{children}</div>
      </section>
    );
  }

  return (
    <section className="bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800">
      <header className="px-4 pt-3 pb-2 flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h2 className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">{titulo}</h2>
          {descricao && <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">{descricao}</p>}
        </div>
        {acoes && <div className="flex items-center gap-2 flex-wrap">{acoes}</div>}
      </header>
      <div className="px-4 pb-4">{children}</div>
    </section>
  );
};

/** Atalho do ConfirmDialog para as telas que controlam o diálogo por `aberto` */
export const Confirmacao: React.FC<{
  aberto: boolean;
  titulo: string;
  mensagem: React.ReactNode;
  rotuloConfirmar?: string;
  perigo?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}> = ({ aberto, titulo, mensagem, rotuloConfirmar = 'Confirmar', perigo = true, onConfirmar, onCancelar }) =>
  aberto ? (
    <ConfirmDialog titulo={titulo} mensagem={mensagem} confirmar={rotuloConfirmar} tom={perigo ? 'perigo' : 'normal'} onConfirmar={onConfirmar} onCancelar={onCancelar} />
  ) : null;

export const Vazio: React.FC<{ mensagem: string; icone?: React.ReactNode }> = ({ mensagem, icone }) => (
  <div className="py-12 text-center text-xs text-stone-500 dark:text-stone-400 flex flex-col items-center gap-2">
    {icone}
    <span>{mensagem}</span>
  </div>
);

export const Etiqueta: React.FC<{ texto: string; classe: string }> = ({ texto, classe }) => (
  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${classe}`}>
    {texto}
  </span>
);
