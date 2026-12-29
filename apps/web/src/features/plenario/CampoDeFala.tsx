import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { Botao, classes, Recusa } from '../../lib/ui.tsx';
import { useLoja } from '../../sessao/usar-loja.ts';

/**
 * O campo em que a defesa fala: pergunta, explicação e debate. O texto mora no store, que sabe qual comando
 * enviar e o envia sozinho perto do prazo. No M6 a voz entra aqui.
 */
export function CampoDeFala({
  rotulo,
  exemplo,
  linhas,
  enviarCom,
  botao,
  bloqueio = null,
  aviso = null,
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
  /** Aviso urgente, no lugar da dica de teclas. */
  aviso?: string | null;
  encerrar?: { rotulo: string; acao: () => void };
  /** Leva o foco para o campo quando ele aparece. */
  focar?: boolean;
  children?: ReactNode;
}) {
  const id = useId();
  const campo = useRef<HTMLTextAreaElement>(null);
  const { rascunho, noLimite, enviando, recusa, focosPedidos, escrever, enviarRascunho, avisar } = useLoja(
    (s) => s,
  );
  const vazio = !rascunho.trim();
  const travado = enviando || bloqueio !== null;
  const soLeitura = bloqueio !== null || noLimite;
  const urgente = noLimite ? (vazio ? 'O tempo acabou.' : 'O tempo acabou. Enviando o seu texto…') : aviso;

  useEffect(() => {
    if (focar) campo.current?.focus();
  }, [focar]);

  // Uma citação entra no fim do texto: o cursor vai junto, para a pessoa continuar a frase.
  useEffect(() => {
    const el = campo.current;
    if (!el || focosPedidos === 0) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.scrollTop = el.scrollHeight;
  }, [focosPedidos]);

  const enviar = async () => {
    if (vazio || travado) return;
    await enviarRascunho();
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
            <span role="status" className="font-medium text-alerta">
              {bloqueio === null && urgente}
            </span>
            {bloqueio ??
              (!urgente &&
                (enviarCom === 'ENTER'
                  ? 'Enter envia · Shift+Enter quebra a linha'
                  : 'Ctrl+Enter envia · Enter quebra a linha'))}
          </span>
        </div>
        <textarea
          ref={campo}
          id={id}
          aria-describedby={`${id}-ajuda`}
          rows={linhas}
          value={rascunho}
          readOnly={soLeitura}
          placeholder={bloqueio ? '' : exemplo}
          onChange={(e) => escrever(e.target.value)}
          onKeyDown={aoTeclar}
          className={classes(
            'block w-full resize-none rounded-lg border border-[#465061] bg-fundo px-3 py-2 text-base leading-snug placeholder:text-[#8f8a80]',
            // O foco continua aqui, mas sem o contorno forte: ele faria o campo parecer aberto.
            soLeitura && 'cursor-not-allowed opacity-60 focus-visible:outline-1 focus-visible:outline-suave',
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
        <Botao type="submit" estilo="primario" disabled={travado || vazio}>
          {botao}
        </Botao>
        {encerrar && (
          <Botao
            disabled={travado}
            onClick={() =>
              vazio
                ? encerrar.acao()
                : avisar('Você tem um texto não enviado. Envie ou apague antes de encerrar.')
            }
          >
            {encerrar.rotulo}
          </Botao>
        )}
      </div>
    </form>
  );
}
