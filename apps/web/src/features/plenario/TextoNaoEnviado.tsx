import { Botao } from '../../lib/ui.tsx';
import type { NaoEnviado } from '../../sessao/rascunho.ts';

const DO_QUE: Record<NaoEnviado['tipo'], string> = {
  PERGUNTA: 'A sua pergunta',
  EXPLICACAO: 'A sua explicação do pedido',
  DEFESA: 'O último trecho da sua defesa',
};

/** O texto que não chegou a tempo. Não entrou na ata, mas o aluno pode ler e copiar. */
export function TextosNaoEnviados({
  textos,
  aoDispensar,
}: {
  textos: readonly NaoEnviado[];
  aoDispensar: (chave: string) => void;
}) {
  if (textos.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {textos.map(({ chave, tipo, texto }) => (
        <section
          key={chave}
          aria-label="Texto não enviado"
          className="flex flex-1 basis-96 flex-wrap items-end gap-x-4 gap-y-2 rounded-lg border border-alerta bg-painel px-3 py-2"
        >
          <div className="min-w-0 flex-1 basis-72">
            <p role="alert" className="text-sm font-medium text-alerta">
              {DO_QUE[tipo]} não chegou a tempo e não entrou na ata.
            </p>
            <textarea
              readOnly
              rows={2}
              value={texto}
              aria-label="Texto que não foi enviado"
              className="mt-1 block w-full resize-none rounded-md bg-fundo px-2.5 py-1.5 text-sm leading-snug"
            />
          </div>
          <Botao tamanho="pequeno" onClick={() => aoDispensar(chave)}>
            Entendi
          </Botao>
        </section>
      ))}
    </div>
  );
}
