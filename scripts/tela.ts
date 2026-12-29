import { randomInt } from 'node:crypto';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createServer, type ViteDevServer } from 'vite';
import { carregarAmbiente } from '../apps/api/src/config/ambiente.ts';
import { criarLlmAlternavel, ErroDeConfiguracao, lerModoIa } from '../apps/api/src/llm/fabrica.ts';
import { contasDoDia } from '../apps/api/src/llm/historico.ts';
import { orcamentoDoAmbiente } from '../apps/api/src/llm/orcamento.ts';
import { RelogioReal } from '../apps/api/src/orquestrador/relogio.ts';
import { criarServidorLocal, type ServidorLocal } from './servidor-local.ts';

const AJUDA = `Uso: pnpm tela [--ia fake|real] [--velocidade N]

  --ia          Sem ele, vale a IA de LLM_PROVEDOR, em apps/api/.env. Se estiver vazio, fake.
                fake: respostas gravadas, sem rede e sem custo.
                real: a IA de LLM_PROVEDOR (sem ele, anthropic), com a chave de apps/api/.env.
                É só como o jogo começa: no painel técnico (/painel) dá para trocar a qualquer hora.
  --velocidade  Acelera o relógio do jogo (20 = um minuto em 3 segundos). Padrão 1.`;

const PORTA_DA_TELA = 5173;

/** Sobe o servidor local e o Vite no mesmo processo: um Ctrl+C encerra os dois, no Windows e no Linux. */
async function principal(): Promise<void> {
  const { values } = parseArgs({
    options: {
      ia: { type: 'string' },
      velocidade: { type: 'string', default: '1' },
      ajuda: { type: 'boolean', short: 'h' },
    },
  });
  if (values.ajuda) {
    console.log(AJUDA);
    return;
  }
  const velocidade = Number(values.velocidade);
  if (!Number.isFinite(velocidade) || velocidade <= 0)
    throw new Error('--velocidade precisa ser um número positivo');

  carregarAmbiente();
  const modo = lerModoIa(values.ia, process.env);
  const { historico, ...contas } = contasDoDia({
    origem: 'jogo',
    limiteUsd: orcamentoDoAmbiente(),
    registro: { guardarConteudo: true },
  });
  // Com --ia real, sem chave ou com perfil errado, para aqui, antes de abrir a tela.
  const montado = criarLlmAlternavel({ modo, ...contas });
  const servidor = criarServidorLocal({
    llm: montado.llm,
    registro: montado.registro,
    modo,
    painel: { ...montado, historico },
    relogio: new RelogioReal(velocidade),
    velocidade,
    semente: () => randomInt(1, 1_000_000),
    log: (m) => console.log(m),
  });
  const vite = await abrirTela(servidor);

  const endereco = vite.resolvedUrls?.local[0] ?? '';
  console.log(`\n⚖️  Pela Ordem em ${endereco}`);
  console.log(`   Painel técnico em ${endereco}painel (custo, chamadas de IA, gabarito e troca da IA)`);
  console.log(
    `   IA ${modo === 'real' ? `real (${montado.modelos.join(', ')}): cada partida gasta crédito ou cota` : 'gravada, sem custo'} · velocidade ${velocidade} · Ctrl+C encerra`,
  );
  const encerrar = () => {
    Promise.allSettled([vite.close(), servidor.fechar()]).finally(() => process.exit(0));
  };
  process.once('SIGINT', encerrar);
  process.once('SIGTERM', encerrar);
}

async function abrirTela(servidor: ServidorLocal): Promise<ViteDevServer> {
  const porta = await servidor.ouvir();
  const vite = await createServer({
    root: join(import.meta.dirname, '..', 'apps', 'web'),
    logLevel: 'warn',
    clearScreen: false,
    server: {
      host: '127.0.0.1',
      port: PORTA_DA_TELA,
      strictPort: true,
      open: true,
      cors: false,
      proxy: {
        '/api': { target: `http://127.0.0.1:${porta}`, rewrite: (c) => c.replace(/^\/api/, '') },
      },
    },
  });
  try {
    return await vite.listen();
  } catch (e) {
    await Promise.allSettled([vite.close(), servidor.fechar()]);
    if (/already in use/i.test((e as Error).message))
      throw new Error(
        `a porta ${PORTA_DA_TELA} está ocupada. Feche o programa que a usa (talvez outro "pnpm tela" aberto) e tente de novo.`,
      );
    throw e;
  }
}

principal().catch((e: unknown) => {
  console.error(e instanceof ErroDeConfiguracao ? e.message : `Erro: ${(e as Error).message}`);
  process.exit(1);
});
