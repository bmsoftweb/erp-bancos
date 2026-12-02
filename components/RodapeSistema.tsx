import React from 'react';

/** Barra de status do pé da tela, igual à do Compras: versão, base, empresa e usuário */
export const RodapeSistema: React.FC<{ base?: string; empresa?: string; usuario?: string }> = ({ base, empresa, usuario }) => (
  <footer className="h-6 shrink-0 px-4 flex items-center gap-4 overflow-hidden whitespace-nowrap border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-[10px] text-stone-500 dark:text-stone-400">
    <span>Versão {__APP_VERSION__}</span>
    {base && <span>Base: {base}</span>}
    {empresa && <span className="truncate">Empresa: {empresa}</span>}
    {usuario && <span className="truncate">Usuário: {usuario}</span>}
  </footer>
);
