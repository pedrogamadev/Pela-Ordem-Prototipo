import { classes } from '../../lib/ui.tsx';
import type { PontoDaLinha } from '../../sessao/linha-do-tempo.ts';

/** A noite do crime, montada pelos documentos que o aluno abriu. */
export function LinhaDoTempo({
  pontos,
  aberto,
  aoEscolher,
  aoAbrir,
  compacto = false,
}: {
  pontos: PontoDaLinha[];
  /** O horário com os trechos à mostra. */
  aberto: string | null;
  aoEscolher: (quando: string | null) => void;
  aoAbrir: (documentoId: string) => void;
  compacto?: boolean;
}) {
  const ponto = pontos.find((p) => p.quando === aberto);
  // Só escreve o dia quando há mais de um.
  const variosDias = new Set(pontos.map((p) => p.dia)).size > 1;
  return (
    <section
      aria-label="Linha do tempo"
      className={classes(
        'relative shrink-0 rounded-xl border border-borda-quente bg-plenario px-4',
        compacto ? 'py-1.5' : 'py-2.5',
      )}
    >
      <h2 className="font-sans text-xs font-semibold tracking-wider text-suave uppercase">
        Linha do tempo
        <span className="ml-2 font-normal tracking-normal normal-case">
          {pontos.length > 0
            ? 'os horários citados nos documentos que você abriu'
            : 'abra um documento, e os horários que ele cita aparecem aqui'}
        </span>
      </h2>
      {pontos.length > 0 ? (
        <ol className={classes('flex overflow-x-auto', compacto ? 'pt-1' : 'pt-2')}>
          {pontos.map((p) => (
            <li
              key={p.quando}
              className="min-w-34 flex-1 basis-0 border-t-2 border-[#5a4526] motion-safe:animate-fixar"
            >
              <button
                type="button"
                aria-expanded={p.quando === aberto}
                onClick={() => aoEscolher(p.quando === aberto ? null : p.quando)}
                className={classes(
                  'relative w-full rounded-b-lg px-2.5 pt-1.5 text-left before:absolute before:-top-[7px] before:left-2.5 before:size-3 before:rounded-full before:border-2 before:border-plenario before:bg-destaque',
                  compacto ? 'pb-1' : 'pb-1.5',
                  p.quando === aberto ? 'bg-[#3a2c17]' : 'hover:bg-[#2a221a]',
                )}
              >
                <span className="flex items-baseline gap-2">
                  <strong className="font-serif text-lg leading-tight tabular-nums">{p.hora}</strong>
                  {variosDias && <span className="text-xs text-suave">{p.dia}</span>}
                  {/* A chave refaz a animação quando mais um documento cita o mesmo horário. */}
                  <span
                    key={p.citacoes.length}
                    className="text-xs whitespace-nowrap text-destaque motion-safe:animate-fixar"
                  >
                    {p.citacoes.length === 1 ? '1 documento' : `${p.citacoes.length} documentos`}
                  </span>
                </span>
                {!compacto && (
                  <span className="line-clamp-1 text-[0.8125rem] text-[#d6d0c4]">{p.citacoes[0]?.texto}</span>
                )}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p
          aria-hidden
          className={classes('mt-3 border-t-2 border-dashed border-[#3a3024]', !compacto && 'mb-9')}
        />
      )}

      {ponto && (
        <div
          className={classes(
            'absolute inset-x-0 bottom-full z-20 mb-2 overflow-y-auto rounded-xl border border-destaque bg-plenario p-4 shadow-[0_8px_40px_rgb(0_0_0/0.6)] motion-safe:animate-surgir',
            // No plenário, não cobre o botão que fecha os autos.
            compacto ? 'max-h-[38vh]' : 'max-h-[min(24rem,50vh)]',
          )}
        >
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="text-lg">{ponto.hora} · o que os documentos dizem</h3>
            <button type="button" className="text-sm text-suave underline" onClick={() => aoEscolher(null)}>
              Fechar
            </button>
          </div>
          <ul className="mt-2 space-y-2">
            {ponto.citacoes.map((c) => (
              <li key={`${c.documentoId}-${c.rotulo}`} className="border-l-2 border-[#5a4526] pl-3 text-sm">
                <p className="text-[0.9375rem]">{c.texto}</p>
                <p className="text-suave">
                  “{c.rotulo}” ·{' '}
                  <button
                    type="button"
                    className="text-left text-destaque underline"
                    onClick={() => aoAbrir(c.documentoId)}
                  >
                    {c.titulo}
                  </button>
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
