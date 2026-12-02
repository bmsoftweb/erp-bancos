import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Pencil, Save, ShieldAlert, ShieldCheck, Trash2, Upload } from 'lucide-react';
import * as api from '@/lib/api';
import { Banco, Conta, ConfigConta } from '@/lib/types';
import { ColunaLista, ListaCrm } from '@/components/ListaCrm';
import { TelaCheia } from '@/components/FormCrm';
import { BotaoAcao } from '@/components/MenuAcoes';
import { Area, Botao, Confirmacao, Selecao, Texto } from '@/components/ui';
import { AvisoErro, AvisoSucesso } from '@/components/AvisoErro';
import { NumberField } from '@/components/NumberField';
import { Toggle } from '@/components/Toggle';
import { useApp, useRefreshDaTela } from '@/components/LayoutApp';
import { BotaoHomologacaoBB, HOMOLOGACAO_BB, emHomologacaoBB } from '@/components/HomologacaoBB';
import { Bloco, Dialogo, EscolherArquivo, useAcao } from '@/components/comum';
import { AMBIENTES, CANAIS, formatarData, formatarDataHora } from '@/lib/formatters';

const ROTULO = 'text-xs font-semibold text-stone-500 dark:text-stone-400';

const CONTA_NOVA: Partial<Conta> = { canal: 'remessa', ambiente: 2, layout_cnab: '240', ativo: 1, config: {}, ultimo_nosso_numero: 0, ultima_remessa: 0 };

const COLUNAS: ColunaLista<Conta>[] = [
  { key: 'descricao', label: 'Descrição', largura: 200, render: (c) => <span className={c.ativo ? '' : 'line-through text-stone-400'}>{c.descricao}</span> },
  { key: 'banco_nome', label: 'Banco', largura: 180, render: (c) => `${c.banco_codigo} — ${c.banco_nome}` },
  { key: 'agencia', label: 'Agência / conta', largura: 140, render: (c) => `${c.agencia}${c.agencia_dv ? `-${c.agencia_dv}` : ''} / ${c.conta}${c.conta_dv ? `-${c.conta_dv}` : ''}` },
  { key: 'convenio', label: 'Convênio / carteira', largura: 150, render: (c) => [c.convenio || c.beneficiario, c.carteira].filter(Boolean).join(' / ') || '—' },
  { key: 'canal', label: 'Registro', alinhar: 'centro', largura: 90, render: (c) => CANAIS[c.canal] },
  { key: 'layout_cnab', label: 'CNAB', alinhar: 'centro', largura: 70, render: (c) => c.layout_cnab || '—' },
  { key: 'ambiente', label: 'Ambiente da API', alinhar: 'centro', largura: 120, render: (c) => AMBIENTES[c.ambiente] },
  { key: 'ultimo_nosso_numero', label: 'Último nosso nº', alinhar: 'numero', largura: 120 },
  { key: 'ultima_remessa', label: 'Última remessa', alinhar: 'numero', largura: 110 },
  {
    key: 'tem_credenciais',
    label: 'API',
    alinhar: 'centro',
    largura: 60,
    render: (c) => (
      <span
        title={
          c.tem_credenciais
            ? `Credenciais cadastradas${c.certificado_validade ? `; certificado vence em ${formatarData(c.certificado_validade)}` : ''}`
            : 'Sem credenciais da API'
        }
      >
        {c.tem_credenciais ? <ShieldCheck className="w-4 h-4 text-emerald-500 inline" /> : <ShieldAlert className="w-4 h-4 text-stone-300 inline" />}
      </span>
    ),
  },
  { key: 'api_consultado_ate', label: 'Retorno API até', alinhar: 'centro', largura: 140, render: (c) => formatarDataHora(c.api_consultado_ate) },
];

/**
 * Contas de cobrança: dados do convênio, padrões do boleto e credenciais da API.
 * Nova conta e edição abrem o formulário no lugar da lista.
 */
export default function ContasPage() {
  const { recarregarPainel } = useApp();
  const [linhas, setLinhas] = useState<Conta[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [form, setForm] = useState<Partial<Conta> | null>(null);
  const [bancos, setBancos] = useState<Banco[]>([]);
  const [credenciais, setCredenciais] = useState<Conta | null>(null);
  const [avisos, setAvisos] = useState<string | null>(null);
  const acao = useAcao();

  useEffect(() => {
    api.listarBancos().then(setBancos).catch(() => setBancos([]));
  }, []);

  const recarregar = useCallback(async () => {
    try {
      setLinhas(await api.listarContas());
    } catch (e: any) {
      acao.setErro(e.message);
    } finally {
      setCarregando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => void recarregar(), [recarregar]);
  useRefreshDaTela(recarregar);

  const atualizou = (mensagem: string) => {
    acao.setFeito(mensagem);
    void recarregar();
    recarregarPainel();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {acao.erro && <AvisoErro mensagem={acao.erro} onFechar={() => acao.setErro(null)} />}
      {avisos && <AvisoErro tom="alerta" mensagem={avisos} onFechar={() => setAvisos(null)} />}
      {acao.feito && <AvisoSucesso mensagem={acao.feito} onFechar={() => acao.setFeito(null)} />}

      {form ? (
        <FormConta
          inicial={form}
          bancos={bancos}
          onFechar={() => setForm(null)}
          onGravou={(r) => {
            setForm(null);
            if (r.avisos.length) setAvisos(`Conta gravada, mas confira: ${r.avisos.join(' ')}`);
            atualizou('Conta gravada.');
          }}
        />
      ) : (
        <ListaCrm
          className="flex-1"
          id="contas"
          linhas={linhas}
          carregando={carregando}
          chave={(c) => c.id}
          colunas={COLUNAS}
          onNovo={() => setForm(CONTA_NOVA)}
          rotuloNovo="Nova conta"
          onEditar={setForm}
          vazio="Nenhuma conta de cobrança cadastrada."
          acoes={(c) => (
            <>
              <BotaoAcao icone={KeyRound} titulo="Credenciais da API" rotulo="Credenciais" descricao="client_id, segredo e certificado do banco" onClick={() => setCredenciais(c)} />
              <BotaoAcao icone={Pencil} titulo="Editar" descricao="Dados da conta e padrões do boleto" onClick={() => setForm(c)} />
            </>
          )}
        />
      )}

      {credenciais && (
        <DialogoCredenciais
          conta={credenciais}
          banco={bancos.find((b) => b.codigo === credenciais.banco_codigo)}
          onFechar={() => setCredenciais(null)}
          onGravou={(m) => {
            setCredenciais(null);
            atualizou(m);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cadastro da conta
// ---------------------------------------------------------------------------

const FormConta: React.FC<{
  inicial: Partial<Conta>;
  bancos: Banco[];
  onFechar: () => void;
  onGravou: (r: { avisos: string[] }) => void;
}> = ({ inicial, bancos, onFechar, onGravou }) => {
  const [c, setC] = useState<Partial<Conta>>(inicial);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const cfg: ConfigConta = c.config || {};
  const novo = !inicial.id;
  const banco = bancos.find((b) => b.codigo === c.banco_codigo);
  // Sem banco escolhido mostra o cadastro de boleto; banco só de PIX esconde
  const boleto = !banco || banco.boleto;
  // Cadastro anterior ao campo: ligado se já tinha dias para protesto (como a remessa sempre tratou)
  const protesto = cfg.protestoAutomatico ?? Number(cfg.diasProtesto) > 0;

  const campo = (nome: keyof Conta) => ({
    value: String(c[nome] ?? ''),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setC((x) => ({ ...x, [nome]: e.target.value })),
  });
  const conf = <K extends keyof ConfigConta>(nome: K, valor: ConfigConta[K]) => setC((x) => ({ ...x, config: { ...(x.config || {}), [nome]: valor } }));
  const confTexto = (nome: keyof ConfigConta) => ({
    value: String(cfg[nome] ?? ''),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => conf(nome, e.target.value || undefined),
  });
  const confNumero = (nome: keyof ConfigConta) => ({
    value: cfg[nome] == null ? '' : String(cfg[nome]),
    onChange: (v: string) => conf(nome, v === '' ? undefined : Number(v)),
  });

  const gravar = async () => {
    setEnviando(true);
    setErro(null);
    try {
      const { id, banco_nome, tem_credenciais, certificado_nome, certificado_validade, boletos_remessa, instrucoes_remessa, api_consultado_ate, ...dados } = c as Conta;
      const r = novo ? await api.incluirConta(dados) : await api.gravarConta(id, dados);
      onGravou(r);
    } catch (err: any) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TelaCheia
      onSubmit={gravar}
      onVoltar={onFechar}
      rotuloVoltar="Cancelar"
      rotuloPrincipal="Salvar"
      iconePrincipal={<Save className="w-4 h-4" />}
      salvando={enviando}
      rodape={novo ? 'Nova conta de cobrança' : `Conta #${inicial.id} • ${inicial.descricao}`}
      acoes={
        emHomologacaoBB(c) && (
          <BotaoHomologacaoBB
            dica="Preenche o convênio 3128557, carteira 17, variação 35 e o registro pela API, que a API de testes do BB exige"
            onClick={() =>
              setC((x) => ({
                ...x,
                convenio: HOMOLOGACAO_BB.convenio,
                carteira: HOMOLOGACAO_BB.carteira,
                canal: 'api',
                config: { ...(x.config || {}), variacao: HOMOLOGACAO_BB.variacao },
              }))
            }
          />
        )
      }
    >
      {erro && <AvisoErro mensagem={erro} onFechar={() => setErro(null)} />}
      <Bloco titulo="Conta">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <Texto rotulo="Descrição" required autoFocus={novo} maxLength={60} {...campo('descricao')} className="col-span-2 lg:col-span-3" />
          <Selecao
            rotulo="Banco"
            required
            {...campo('banco_codigo')}
            opcoes={[{ valor: '', rotulo: 'Escolha…' }, ...bancos.map((b) => ({ valor: b.codigo, rotulo: `${b.codigo} — ${b.nome}${b.boleto ? '' : ' (só PIX)'}` }))]}
            className="col-span-2"
          />
          <div className="flex flex-col gap-1 justify-end">
            <Toggle checked={!!Number(c.ativo ?? 1)} onChange={(v) => setC((x) => ({ ...x, ativo: v ? 1 : 0 }))} label="Ativa" />
          </div>
          <Texto rotulo="Agência" required maxLength={5} {...campo('agencia')} />
          <Texto rotulo={c.banco_codigo === '756' ? 'Posto' : 'DV agência'} maxLength={2} {...campo('agencia_dv')} />
          <Texto rotulo="Conta" required maxLength={12} {...campo('conta')} />
          <Texto rotulo="DV conta" maxLength={2} {...campo('conta_dv')} />
          {boleto && (
            <>
              <Texto rotulo={c.banco_codigo === '756' ? 'Código do cliente' : 'Código do beneficiário'} maxLength={20} {...campo('beneficiario')} />
              <Texto rotulo="DV beneficiário" maxLength={2} {...campo('beneficiario_dv')} />
              <Texto rotulo="Convênio" maxLength={20} {...campo('convenio')} />
              <Texto rotulo="Carteira" maxLength={5} {...campo('carteira')} />
            </>
          )}
          {boleto && c.banco_codigo === '001' && <Texto rotulo="Variação da carteira" maxLength={3} {...confTexto('variacao')} />}
          {boleto && c.banco_codigo === '756' && (
            <>
              <Texto rotulo="Modalidade" maxLength={2} {...confTexto('modalidade')} dica="01 = simples com registro" />
              <Texto rotulo="Número do cliente (API)" maxLength={20} {...confTexto('numeroCliente')} />
            </>
          )}
        </div>
      </Bloco>

      {banco?.pix && (
        <Bloco titulo="PIX" descricao="Cobrança no PDV pela API Pix do banco (QR Code na tela e baixa automática)">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <Texto rotulo="Chave PIX" maxLength={77} {...confTexto('chavePix')} className="col-span-2 lg:col-span-3" dica="Recebe as cobranças do PDV. Vazia = a conta não cobra PIX." />
            <Texto
              rotulo="CNPJ da instituição (NFC-e)"
              maxLength={18}
              inputMode="numeric"
              {...confTexto('cnpjPsp')}
              className="col-span-2"
              dica="Vazio = CNPJ do banco. Em cooperativa, o da cooperativa, se o contador pedir."
            />
            {!boleto && (
              <Selecao
                rotulo="Ambiente da API"
                value={String(c.ambiente ?? 2)}
                onChange={(e) => setC((x) => ({ ...x, ambiente: Number(e.target.value) }))}
                opcoes={[{ valor: '2', rotulo: AMBIENTES[2] }, { valor: '1', rotulo: AMBIENTES[1] }]}
              />
            )}
          </div>
        </Bloco>
      )}

      {boleto && (<>
      <Bloco titulo="Registro e numeração">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <Selecao rotulo="Registro padrão" {...campo('canal')} opcoes={Object.entries(CANAIS).map(([valor, rotulo]) => ({ valor, rotulo }))} />
          <Selecao rotulo="Remessa" {...campo('layout_cnab')} opcoes={[{ valor: '', rotulo: 'Não gera' }, { valor: '240', rotulo: 'CNAB 240' }]} />
          <Selecao
            rotulo="Ambiente da API"
            value={String(c.ambiente ?? 2)}
            onChange={(e) => setC((x) => ({ ...x, ambiente: Number(e.target.value) }))}
            opcoes={[{ valor: '2', rotulo: AMBIENTES[2] }, { valor: '1', rotulo: AMBIENTES[1] }]}
          />
          <div className="flex flex-col gap-1">
            <label className={ROTULO}>Último nosso número</label>
            <NumberField value={c.ultimo_nosso_numero ?? 0} onChange={(v) => setC((x) => ({ ...x, ultimo_nosso_numero: Number(v || 0) }))} />
          </div>
          <div className="flex flex-col gap-1">
            <label className={ROTULO}>Última remessa (NSA)</label>
            <NumberField value={c.ultima_remessa ?? 0} onChange={(v) => setC((x) => ({ ...x, ultima_remessa: Number(v || 0) }))} />
          </div>
          <div className="flex flex-col gap-1 justify-end">
            <Toggle checked={!!cfg.pixHibrido} onChange={(v) => conf('pixHibrido', v)} label="PIX no boleto (API)" />
          </div>
        </div>
      </Bloco>

      <Bloco titulo="Padrões do boleto" descricao="Valem quando o módulo do ERP não manda">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <Texto rotulo="Espécie" maxLength={3} {...confTexto('especie')} dica="DM, DS, NP, RC…" />
          <Selecao rotulo="Aceite" {...confTexto('aceite')} opcoes={[{ valor: 'N', rotulo: 'N — não' }, { valor: 'A', rotulo: 'A — sim' }]} />
          <div className="flex flex-col gap-1">
            <label className={ROTULO}>Multa (%)</label>
            <NumberField scale={2} {...confNumero('multaPercentual')} />
          </div>
          <div className="flex flex-col gap-1">
            <label className={ROTULO}>Juros ao mês (%)</label>
            <NumberField scale={2} {...confNumero('jurosMensalPercentual')} />
          </div>
          <div className="flex flex-col gap-1 justify-end">
            <Toggle checked={protesto} onChange={(v) => conf('protestoAutomatico', v)} label="Protestar automático" />
          </div>
          <div className="flex flex-col gap-1">
            <label className={ROTULO}>Dias para protesto</label>
            <NumberField {...confNumero('diasProtesto')} disabled={!protesto} required={protesto} />
          </div>
          <div className="flex flex-col gap-1">
            <label className={ROTULO}>Dias para baixa</label>
            <NumberField {...confNumero('diasBaixa')} />
          </div>
          <Selecao
            rotulo="Modelo de impressão"
            {...confTexto('modeloImpressao')}
            className="col-span-2"
            opcoes={[{ valor: '', rotulo: 'Folha A4 (um boleto por folha)' }, { valor: 'carne', rotulo: 'Carnê (três por folha, com canhoto)' }]}
          />
          <Texto rotulo="Local de pagamento" maxLength={80} {...confTexto('localPagamento')} className="col-span-2 lg:col-span-3" dica="Vazio = Pagável em qualquer banco até o vencimento" />
          <Area rotulo="Instruções impressas" rows={3} {...confTexto('instrucoes')} className="col-span-2 lg:col-span-6" dica="Até 4 linhas" />
        </div>
      </Bloco>
      </>)}

    </TelaCheia>
  );
};

// ---------------------------------------------------------------------------
// Credenciais da API
// ---------------------------------------------------------------------------

const DialogoCredenciais: React.FC<{ conta: Conta; banco?: Banco; onFechar: () => void; onGravou: (mensagem: string) => void }> = ({ conta, banco, onFechar, onGravou }) => {
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [chaveAplicacao, setChaveAplicacao] = useState('');
  /** .pfx (com senha) ou, em PEM, o .crt e o .key (Itaú, Inter) */
  const [certificado, setCertificado] = useState<File | null>(null);
  const [pem, setPem] = useState<File[]>([]);
  const [senha, setSenha] = useState('');
  const escolher = (f: File) => {
    if (/\.(pfx|p12)$/i.test(f.name)) {
      setCertificado(f);
      setPem([]);
    } else {
      setCertificado(null);
      setPem((atual) => [...atual.filter((x) => x.name !== f.name), f].slice(-2));
    }
  };
  const [removendo, setRemovendo] = useState(false);
  const acao = useAcao();
  const tem = !!conta.tem_credenciais;
  const mantem = tem ? 'Vazio mantém o atual' : undefined;

  const gravar = () =>
    acao.executar('gravar', async () => {
      await api.gravarCredenciais(conta.id, {
        clientId,
        clientSecret: clientSecret || undefined,
        chaveAplicacao: chaveAplicacao || undefined,
        ...(certificado ? { certificadoBase64: await api.lerArquivoBase64(certificado), certificadoNome: certificado.name, certificadoSenha: senha } : {}),
        ...(pem.length ? { certificadoPem: (await Promise.all(pem.map((f) => f.text()))).join('\n'), certificadoNome: pem.map((f) => f.name).join(' + ') } : {}),
      });
      onGravou('Credenciais gravadas.');
    });

  return (
    <Dialogo
      titulo={`Credenciais da API — ${conta.descricao}`}
      descricao={
        tem
          ? `Já cadastradas${conta.certificado_nome ? `; certificado ${conta.certificado_nome}, vence em ${formatarData(conta.certificado_validade)}` : ''}. O client_id precisa ser digitado de novo para gravar.`
          : 'Fornecidas pelo banco no portal do desenvolvedor. Os segredos são gravados cifrados.'
      }
      onFechar={onFechar}
      ocupado={!!acao.ocupado}
      rodape={
        <>
          {tem && (
            <Botao variante="perigo" icone={<Trash2 className="w-3.5 h-3.5" />} className="mr-auto" onClick={() => setRemovendo(true)}>
              Remover
            </Botao>
          )}
          <Botao onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" disabled={!clientId.trim() || (!!certificado && !senha)} carregando={acao.ocupado === 'gravar'} onClick={gravar}>
            Gravar
          </Botao>
        </>
      }
    >
      {acao.erro && <AvisoErro mensagem={acao.erro} onFechar={() => acao.setErro(null)} />}
      <Texto rotulo="client_id" required autoFocus value={clientId} onChange={(e) => setClientId(e.target.value)} />
      {banco?.rotuloSegredo !== null && (
        <Texto rotulo={banco?.rotuloSegredo || 'client_secret'} type="password" autoComplete="new-password" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} dica={mantem} />
      )}
      {banco?.rotuloChave && (
        <Texto rotulo={banco.rotuloChave} value={chaveAplicacao} onChange={(e) => setChaveAplicacao(e.target.value)} dica={mantem} />
      )}
      <div className="flex items-end gap-2">
        <EscolherArquivo aceitar=".pfx,.p12,.crt,.cer,.pem,.key" onEscolher={escolher}>
          {(abrir) => (
            <Botao icone={<Upload className="w-3.5 h-3.5" />} onClick={abrir}>
              {certificado ? certificado.name : pem.length ? pem.map((f) => f.name).join(' + ') : 'Certificado (.pfx, ou .crt e .key)'}
            </Botao>
          )}
        </EscolherArquivo>
        {pem.length === 1 && <span className="text-xs text-stone-500 pb-2">Escolha também o outro arquivo (.crt ou .key).</span>}
        {certificado && (
          <Texto rotulo="Senha do certificado" type="password" autoComplete="new-password" required value={senha} onChange={(e) => setSenha(e.target.value)} className="flex-1" />
        )}
      </div>
      <Confirmacao
        aberto={removendo}
        titulo="Remover as credenciais da API?"
        mensagem="A conta deixa de usar a API do banco (boletos e PIX) até que sejam cadastradas de novo."
        rotuloConfirmar="Remover"
        onConfirmar={() => {
          setRemovendo(false);
          acao.executar('remover', async () => {
            await api.removerCredenciais(conta.id);
            onGravou('Credenciais removidas.');
          });
        }}
        onCancelar={() => setRemovendo(false)}
      />
    </Dialogo>
  );
};
