import type { PerfilId } from './porta.ts';
import { ProvedorFake } from './provedores/fake/fake.ts';
import { RegistroLlm } from './registro.ts';
import { type ConfigDeChamada, LlmServico } from './servico.ts';

const CONFIG_FAKE: ConfigDeChamada = { temperatura: 0, maxTokens: 2000, timeoutMs: 5_000 };

/** Serviço com o provedor fake: cada perfil responde como `fake:<perfil>`. */
export function criarLlmFake(registro = new RegistroLlm()): {
  llm: LlmServico<PerfilId>;
  registro: RegistroLlm;
} {
  const llm = new LlmServico<PerfilId>({
    provedores: [new ProvedorFake()],
    resolverModelo: (perfil) => `fake:${perfil}`,
    configDoPerfil: () => CONFIG_FAKE,
    registro,
  });
  return { llm, registro };
}
