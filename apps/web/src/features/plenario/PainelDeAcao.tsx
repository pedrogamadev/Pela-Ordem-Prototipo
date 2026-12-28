import type { CasoDoAluno, MetricasFala } from '@pela-ordem/contracts';
import { useState } from 'react';
import { mmss, NOME_DO_INSTRUMENTO } from '../../lib/formato.ts';
import { Botao, classes, Recusa } from '../../lib/ui.tsx';
import { type Acoes, MAXIMO_DE_PERGUNTAS } from '../../sessao/acoes.ts';
import { linhaPorSeq } from '../../sessao/ata.ts';
import { useLoja, useRelogios } from '../../sessao/usar-loja.ts';
import { CampoDeFala } from './CampoDeFala.tsx';

/** O mesmo que o terminal envia para texto digitado. */
const metricasDoTexto = (texto: string): MetricasFala => ({
  origem: 'TEXTO',
  duracaoMs: 0,
  palavras: texto.trim().split(/\s+/).length,
  editadoDepois: false,
});

/** O rodapé do plenário: o que o aluno pode fazer na fase atual. */
export function PainelDeAcao({ acoes, caso }: { acoes: Acoes; caso: CasoDoAluno | null }) {
  const { estado, enviar } = useLoja((s) => s);
  const encerrar = () => void enviar({ tipo: 'ENCERRAR_MINHA_FALA' });

  if (estado.pausa) return <Explicacao acoes={acoes} intervencaoSeq={estado.pausa.intervencaoSeq} />;
  if (estado.fase === 'INQUIRICAO') {
    // A pergunta em curso já conta. Com a testemunha respondendo, é o número dela que aparece.
    const numero = Math.min(estado.perguntas + (acoes.perguntar ? 1 : 0), MAXIMO_DE_PERGUNTAS);
    return (
      <CampoDeFala
        rotulo="Sua pergunta à testemunha"
        exemplo="Ex.: A senhora viu o rosto da pessoa?"
        linhas={2}
        enviarCom="ENTER"
        botao="Perguntar"
        focar
        bloqueio={acoes.perguntar ? null : 'A testemunha está respondendo. Aguarde.'}
        aoEnviar={(texto) => enviar({ tipo: 'PERGUNTAR', texto, metricas: metricasDoTexto(texto) })}
        encerrar={{ rotulo: 'Encerrar inquirição', acao: encerrar }}
      >
        <p className="text-center text-sm text-suave">
          pergunta <strong className="text-texto">{numero}</strong> de {MAXIMO_DE_PERGUNTAS}
        </p>
      </CampoDeFala>
    );
  }
  if (estado.fase === 'ACUSACAO') return <DuranteAAcusacao caso={caso} />;
  if (estado.fase === 'DEFESA')
    return (
      <CampoDeFala
        rotulo="Sua defesa aos jurados"
        exemplo="Senhores jurados…"
        linhas={4}
        enviarCom="CTRL_ENTER"
        botao="Falar aos jurados"
        focar
        bloqueio={acoes.falar ? null : 'A palavra não está com a defesa.'}
        aoEnviar={(texto) => enviar({ tipo: 'FALAR', texto, metricas: metricasDoTexto(texto) })}
        encerrar={{ rotulo: 'Encerrar a defesa', acao: encerrar }}
      />
    );
  return null;
}

function DuranteAAcusacao({ caso }: { caso: CasoDoAluno | null }) {
  const recusa = useLoja((s) => s.recusa);
  const { ultimaContestacao } = useRelogios();
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
      <p>
        <strong className="text-destaque">Pela ordem</strong>{' '}
        <span className="text-suave">quando ele distorce um fato dos autos.</span>
      </p>
      <p>
        <strong className="text-destaque">Protesto</strong>{' '}
        <span className="text-suave">quando ele usa um argumento que a lei proíbe.</span>
      </p>
      {caso && <Dicas dicas={caso.dicas} />}
      {recusa && <Recusa>{recusa}</Recusa>}
      {ultimaContestacao && (
        <p role="timer" className="ml-auto flex items-center gap-2 font-medium">
          Última contestação
          <strong className="font-serif text-2xl leading-none text-alerta tabular-nums">
            {mmss(ultimaContestacao.restanteMs)}
          </strong>
        </p>
      )}
    </div>
  );
}

export function Dicas({ dicas: { modo, itens } }: { dicas: CasoDoAluno['dicas'] }) {
  const [pedida, setPedida] = useState(false);
  if (modo === 'NENHUMA' || itens.length === 0) return null;
  if (modo === 'QUANDO_PEDIR' && !pedida)
    return (
      <Botao tamanho="pequeno" onClick={() => setPedida(true)}>
        Dica
      </Botao>
    );
  return (
    <p role="status" className="rounded-lg bg-[#3a2c17] px-3 py-1.5 text-[#f0bd7c]">
      <span aria-hidden>💡</span> {itens.join(' ')}
    </p>
  );
}

const PRESSA_MS = 15_000;

function Explicacao({ acoes, intervencaoSeq }: { acoes: Acoes; intervencaoSeq: number }) {
  const { estado, eventos, enviar } = useLoja((s) => s);
  const { explicacao } = useRelogios();
  const pedido = estado.intervencoes[intervencaoSeq];
  const linha = pedido && linhaPorSeq(eventos).get(pedido.linhaContestadaSeq);
  const nome = pedido ? NOME_DO_INSTRUMENTO[pedido.intervencao] : '';
  return (
    <div>
      <blockquote className="mb-2 line-clamp-3 rounded-r-lg border-l-4 border-promotor bg-linha px-3 py-1.5 text-sm">
        <span className="text-suave">Você contestou:</span> “{linha?.texto}”
      </blockquote>
      <CampoDeFala
        // Pedido novo, campo novo.
        key={intervencaoSeq}
        rotulo={`${nome}, Excelência: explique ao juiz o que está errado`}
        exemplo="Diga o que o promotor falou de errado e o que consta nos autos ou na lei."
        linhas={2}
        enviarCom="ENTER"
        botao="Enviar explicação"
        focar
        bloqueio={acoes.explicar === null ? 'O juiz está decidindo. Aguarde.' : null}
        aoEnviar={(transcricao) =>
          enviar({
            tipo: 'FUNDAMENTAR_INTERVENCAO',
            intervencaoSeq,
            transcricao,
            metricas: metricasDoTexto(transcricao),
          })
        }
      >
        {explicacao && (
          <p role="timer" className="text-center text-sm text-suave">
            Tempo para explicar
            <strong
              className={classes(
                'block font-serif text-2xl leading-tight tabular-nums',
                explicacao.restanteMs < PRESSA_MS ? 'text-alerta' : 'text-destaque',
              )}
            >
              {mmss(explicacao.restanteMs)}
            </strong>
          </p>
        )}
      </CampoDeFala>
    </div>
  );
}
