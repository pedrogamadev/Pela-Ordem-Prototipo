import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Botao, classes, Recusa } from '../../lib/ui.tsx';
import { useLoja } from '../../sessao/usar-loja.ts';

/**
 * O campo em que a defesa fala: pergunta, explicação e debate. O texto só sai do campo depois que o servidor
 * aceita. No M6 a voz entra aqui.
 */
export function CampoDeFala({
  rotulo,
  exemplo,
  linhas,
  enviarCom,
  botao,
  bloqueio = null,
  aoEnviar,
  encerrar,
  focar = false,
  children,
}: {
  rotulo: ReactNode;
  exemplo: string;
  linhas: number;
  enviarCom: 'ENTER' | 'CTRL_ENTER';
  botao: string;
  /** Por que não dá para escrever agora. O campo continua com o foco, só não aceita texto. */
  bloqueio?: string | null;
  aoEnviar: (texto: string) => Promise<boolean>;
  encerrar?: { rotulo: string; acao: () => void };
  /** Leva o foco para o campo quando ele aparece. */
  focar?: boolean;
  children?: ReactNode;
}) {
  const id = useId();
  const campo = useRef<HTMLTextAreaElement>(null);
  const [texto, setTexto] = useState('');
  const { enviando, recusa, avisar } = useLoja((s) => s);
  const travado = enviando || bloqueio !== null;

  useEffect(() => {
    if (focar) campo.current?.focus();
  }, [focar]);

  const enviar = async () => {
    const pronto = texto.trim();
    if (!pronto || travado) return;
    // Quem continuou digitando durante o envio não perde o que veio depois.
    if (await aoEnviar(pronto))
      setTexto((agora) => (agora.startsWith(texto) ? agora.slice(texto.length).trimStart() : agora));
    campo.current?.focus();
  };

  const aoTeclar = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    const envia = enviarCom === 'ENTER' ? !e.shiftKey : e.ctrlKey || e.metaKey;
    if (!envia) return;
    e.preventDefault();
    void enviar();
  };

  return (
    <form
      className="flex items-stretch gap-4 max-sm:flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4">
          <label htmlFor={id} className="text-sm font-semibold">
            {rotulo}
          </label>
          <span id={`${id}-ajuda`} className="text-xs text-suave">
            {bloqueio ??
              (enviarCom === 'ENTER'
                ? 'Enter envia · Shift+Enter quebra a linha'
                : 'Ctrl+Enter envia · Enter quebra a linha')}
          </span>
        </div>
        <textarea
          ref={campo}
          id={id}
          aria-describedby={`${id}-ajuda`}
          rows={linhas}
          value={texto}
          readOnly={bloqueio !== null}
          placeholder={bloqueio ? '' : exemplo}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={aoTeclar}
          className={classes(
            'block w-full resize-none rounded-lg border border-[#465061] bg-fundo px-3 py-2 text-base leading-snug placeholder:text-[#8f8a80]',
            bloqueio !== null && 'cursor-not-allowed opacity-60',
          )}
        />
        {recusa && (
          <div className="mt-1.5">
            <Recusa>{recusa}</Recusa>
          </div>
        )}
      </div>
      <div className="flex w-48 flex-col justify-end gap-2 max-sm:w-full">
        {children}
        <Botao type="submit" estilo="primario" disabled={travado || !texto.trim()}>
          {botao}
        </Botao>
        {encerrar && (
          <Botao
            disabled={travado}
            onClick={() =>
              texto.trim()
                ? avisar('Você tem um texto não enviado. Envie ou apague antes de encerrar.')
                : encerrar.acao()
            }
          >
            {encerrar.rotulo}
          </Botao>
        )}
      </div>
    </form>
  );
}
