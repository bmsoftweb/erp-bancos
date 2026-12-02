import { buscarConfigListas, gravarConfigListas } from '@/lib/api';

// Preferências de listas e formulários (sys_usuarios.config_listas, chave bancos_listas), lidas uma vez
// e gravadas por chave. Se a leitura falhar, nada é gravado: um PUT só com uma chave apagaria as demais.
let cache: Promise<Record<string, any>> | null = null;

export function lerConfigListas(): Promise<Record<string, any>> {
  cache ??= buscarConfigListas().catch((e) => {
    cache = null;
    throw e;
  });
  return cache;
}

export async function gravarConfigLista(chave: string, valor: unknown) {
  const novo = { ...(await lerConfigListas()), [chave]: valor };
  await gravarConfigListas(novo);
  cache = Promise.resolve(novo);
}

/** As preferências são do usuário: esquecidas ao sair ou trocar de sessão */
export function limparConfigListas() {
  cache = null;
}
