import type { ReactNode } from 'react';
import { Luz, Rua, Vulto } from '../conversa/Cenarios.tsx';

/**
 * As cenas das capas, em 1600 x 900. O cartão fechado mostra só a faixa de x = 900 a 1406, então quem é o
 * principal fica no meio dela. Aberto, aparece a esquerda: os outros ficam acima de y = 430, e o texto do
 * cartão cobre o que estiver abaixo.
 */
const DESENHOS: Record<string, () => ReactNode> = {
  '01-bar-da-esquina': BarDaEsquina,
  '02-festa-na-praia': Praia,
  '03-motorista-do-aplicativo': Carro,
  '04-vigia-da-fabrica': Fabrica,
  '05-carta-de-ultima-hora': Carta,
};

/** O fundo da capa. Caso sem desenho fica só com a cor. */
export function CenaDaCapa({ casoId }: { casoId: string }) {
  const Desenho = DESENHOS[casoId];
  return (
    <div className="absolute inset-0 bg-[radial-gradient(60%_90%_at_72%_40%,#4a3216_0%,#241a10_50%,var(--color-plenario)_100%)]">
      {Desenho && (
        <svg viewBox="0 0 1600 900" role="presentation" className="size-full">
          <Desenho />
        </svg>
      )}
    </div>
  );
}

const PRINCIPAL = { x: 1150, y: 330, escala: 2.2 };

/** O que diferencia uma silhueta da outra. O centro da cabeça é o ponto 0,0, como no `Vulto`. */
const CABECA = {
  despenteado:
    'M-38 6C-48-6-50-26-42-36C-46-46-36-58-26-56C-20-68-4-66 0-62C10-70 24-66 28-56C40-56 48-44 42-34C50-24 48-6 38 6C36-8 32-18 24-24H-24C-32-18-36-8-38 6Z',
  bone: 'M-37-12C-42-44-24-60 0-60C24-60 42-44 37-12C46-10 54-4 56 2C34-8-22-10-40-6Z',
  quepe:
    'M-36-20L-50-44C-50-60-26-70 0-70C26-70 50-60 50-44L36-20C44-16 44-8 38-6C20-14-20-14-38-6C-44-8-44-16-36-20Z',
  cabeloLongo: 'M0-56C36-56 48-30 45 6C44 34 50 56 60 74H-60C-50 56-44 34-45 6C-48-30-36-56 0-56Z',
};

/** A silhueta principal, com um fio de luz no contorno para se destacar do fundo. */
function Principal({ cabeca, luz }: { cabeca: keyof typeof CABECA; luz: string }) {
  const { x, y, escala } = PRINCIPAL;
  return [
    { cor: luz, lado: -5 },
    { cor: '#07080c', lado: 0 },
  ].map(({ cor, lado }) => (
    <g key={cor} transform={`translate(${x + lado} ${y}) scale(${escala})`}>
      <path d={CABECA[cabeca]} fill={cor} />
      <Vulto x={0} y={0} cor={cor} />
    </g>
  ));
}

/** A rua da conversa com o cliente, com o letreiro do bar acima das cabeças. */
function BarDaEsquina() {
  return (
    <g transform="translate(0 -240) scale(1.28)">
      <Rua />
    </g>
  );
}

const LAMPADAS = [
  { x: 90, y: 118 },
  { x: 230, y: 158 },
  { x: 370, y: 176 },
  { x: 510, y: 172 },
  { x: 650, y: 148 },
  { x: 930, y: 118 },
  { x: 1070, y: 142 },
  { x: 1210, y: 144 },
  { x: 1350, y: 122 },
  { x: 1490, y: 82 },
];

function Praia() {
  return (
    <>
      <defs>
        <linearGradient id="praia-ceu" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#151a3a" />
          <stop offset="1" stopColor="#5a3a5c" />
        </linearGradient>
        <radialGradient id="praia-fogo">
          <stop offset="0" stopColor="#ff9d4a" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ff9d4a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="470" fill="url(#praia-ceu)" />
      <circle cx="1335" cy="236" r="44" fill="#f0e6d2" opacity="0.9" />
      <rect y="430" width="1600" height="150" fill="#1c2547" />
      <path
        d="M1290 442H1384M1306 456H1368M330 444H450M610 442H740"
        stroke="#8d93bd"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.6"
      />
      {/* Coqueiro. */}
      <path d="M96 900C120 700 130 480 96 262L122 258C164 470 166 700 158 900Z" fill="#0b0a14" />
      <path
        d="M108 262C60 196-10 190-60 232C-6 226 50 236 108 262C40 262-10 300-30 356C20 310 60 284 108 262C100 320 116 360 150 396C146 340 136 300 108 262C170 270 220 300 246 350C240 290 190 250 108 262C160 210 230 204 282 236C240 180 160 176 108 262Z"
        fill="#0b0a14"
      />
      {/* Cordão de luzes. */}
      <path
        d="M0 84C220 206 560 206 800 92C1040 176 1340 176 1600 40"
        fill="none"
        stroke="#0b0a14"
        strokeWidth="5"
      />
      <g className="motion-safe:animate-tremular">
        {LAMPADAS.map(({ x, y }) => (
          <circle key={x} cx={x} cy={y} r="11" fill="#ffd58a" />
        ))}
      </g>
      {/* As três testemunhas, em volta da fogueira. */}
      <circle cx="620" cy="420" r="430" fill="url(#praia-fogo)" className="motion-safe:animate-tremular" />
      <Vulto x={400} y={306} escala={0.95} cor="#0f0b14" />
      <Vulto x={612} y={266} escala={0.9} cor="#0f0b14" />
      <Vulto x={818} y={310} escala={0.95} cor="#0f0b14" />
      <path d="M0 486C300 458 620 474 900 466C1180 458 1400 478 1600 466V900H0Z" fill="#3a2a30" />
      <g className="motion-safe:animate-tremular">
        <path
          d="M612 352C628 392 668 412 668 462C668 500 644 516 612 516C580 516 556 500 556 462C556 434 574 424 578 396C590 404 596 414 598 426C610 406 616 380 612 352Z"
          fill="#ff9440"
        />
        <path
          d="M614 418C622 444 642 456 642 482C642 504 630 514 612 514C594 514 582 504 582 482C582 466 592 460 596 446C602 450 606 456 606 462C614 450 616 434 614 418Z"
          fill="#ffd98a"
        />
      </g>
      <path d="M540 530L684 502M540 502L684 530" stroke="#140d0c" strokeWidth="15" strokeLinecap="round" />
      <Principal cabeca="despenteado" luz="#e88f4c" />
    </>
  );
}

/** Luzes da cidade, desfocadas, atrás do carro. */
const CIDADE = [
  { x: 380, y: 262, r: 26, cor: '#e0a458' },
  { x: 470, y: 212, r: 18, cor: '#e5735c' },
  { x: 720, y: 236, r: 30, cor: '#6f93c9' },
  { x: 800, y: 300, r: 20, cor: '#e0a458' },
  { x: 890, y: 226, r: 24, cor: '#e5735c' },
  { x: 985, y: 286, r: 28, cor: '#e0a458' },
  { x: 1310, y: 262, r: 30, cor: '#6f93c9' },
  { x: 1372, y: 330, r: 20, cor: '#e0a458' },
];

function Carro() {
  return (
    <>
      <defs>
        <linearGradient id="carro-vidro" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#24344f" />
          <stop offset="1" stopColor="#141b29" />
        </linearGradient>
        <radialGradient id="carro-tela">
          <stop offset="0" stopColor="#6cc4a8" stopOpacity="0.55" />
          <stop offset="1" stopColor="#6cc4a8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="#090c12" />
      {/* Para-brisa e, lá atrás, o vidro traseiro. */}
      <path d="M210 90C560 30 1040 30 1390 90L1560 900H40Z" fill="#101622" />
      <path d="M330 150C620 110 980 110 1420 150L1470 470H270Z" fill="url(#carro-vidro)" />
      {CIDADE.map(({ x, y, r, cor }) => (
        <circle key={x} cx={x} cy={y} r={r} fill={cor} opacity="0.5" />
      ))}
      {/* O passageiro, no banco de trás. */}
      <path d="M430 330C430 300 730 300 730 330V900H430Z" fill="#0b0f18" />
      <Vulto x={580} y={300} escala={1.15} cor="#05070b" />
      {/* Retrovisor, com a câmera ligada. */}
      <path d="M940 40H962V96H940Z" fill="#05070b" />
      <rect x="846" y="88" width="210" height="66" rx="24" fill="#05070b" />
      <rect x="858" y="98" width="186" height="46" rx="16" fill="#2d3d58" />
      <circle cx="1022" cy="121" r="9" fill="#ff5a4a" className="motion-safe:animate-tremular" />
      <Principal cabeca="bone" luz="#5fa992" />
      {/* O celular com o trajeto. */}
      <circle cx="912" cy="500" r="260" fill="url(#carro-tela)" />
      <g transform="rotate(-6 912 500)">
        <rect x="846" y="384" width="132" height="236" rx="18" fill="#05070b" />
        <rect x="856" y="396" width="112" height="212" rx="10" fill="#1d3a3a" />
        <path d="M856 470H968M900 396V608M856 550H968" stroke="#2f5653" strokeWidth="7" />
        <path d="M880 590V548H902V470H944V420" fill="none" stroke="#8ff0d0" strokeWidth="9" />
        <circle cx="944" cy="420" r="11" fill="#ff7a5c" />
      </g>
    </>
  );
}

function Fabrica() {
  const TIJOLO = 'fabrica-tijolo';
  return (
    <>
      <defs>
        <pattern id={TIJOLO} width="120" height="60" patternUnits="userSpaceOnUse">
          <path d="M0 0H120M0 30H120M30 0V30M90 30V60" stroke="#1a212e" strokeWidth="3" />
        </pattern>
        <linearGradient id="fabrica-horizonte" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b7099" stopOpacity="0" />
          <stop offset="1" stopColor="#5b7099" stopOpacity="0.75" />
        </linearGradient>
        <linearGradient id="fabrica-facho" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#fff0c4" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff0c4" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="#1a2338" />
      <circle cx="250" cy="150" r="46" fill="#cdd7ea" opacity="0.85" />
      <rect y="180" width="1600" height="250" fill="url(#fabrica-horizonte)" />
      {/* Galpões, chaminés e as janelas acesas. */}
      <path d="M1290 40H1350V320H1290ZM1390 90H1440V320H1390Z" fill="#0f1524" />
      <path
        d="M620 330V250L760 180V250L900 180V250L1040 180V250L1180 180V250L1320 180V250L1600 180V460H620Z"
        fill="#0f1524"
      />
      <path
        d="M940 290H990V330H940ZM1020 290H1070V330H1020ZM1360 290H1410V330H1360Z"
        fill="#d9a65a"
        opacity="0.75"
      />
      {/* Quem pulou o muro, da cintura para cima. */}
      <Vulto x={520} y={282} escala={0.95} cor="#070a11" />
      <path d="M440 380L372 408V432H470ZM600 380L668 408V432H570Z" fill="#070a11" />
      <rect y="420" width="1600" height="480" fill="#2b3446" />
      <rect y="420" width="1600" height="480" fill={`url(#${TIJOLO})`} />
      <rect y="410" width="1600" height="20" fill="#39445a" />
      {/* O arame, aberto onde alguém passou. */}
      <path
        d="M0 392C30 360 60 360 90 392S150 424 180 392S240 360 270 392M770 392C800 360 830 360 860 392S920 424 950 392S1010 360 1040 392S1100 424 1130 392S1190 360 1220 392S1280 424 1310 392S1370 360 1400 392S1460 424 1490 392S1550 360 1580 392"
        fill="none"
        stroke="#0b101b"
        strokeWidth="6"
      />
      {/* A lanterna do vigia. */}
      <path d="M930 556L330 150V470Z" fill="url(#fabrica-facho)" opacity="0.7" />
      <Principal cabeca="quepe" luz="#a9b6d3" />
      <path d="M922 536L990 552L984 588L916 580Z" fill="#07080c" />
      <circle cx="922" cy="558" r="17" fill="#fff0c4" />
    </>
  );
}

const LIVROS = ['#5a3a2a', '#2f4a44', '#6a4a2c', '#3a3f5c', '#5c2f2f', '#4a4a33'];

function Carta() {
  return (
    <>
      <defs>
        <Luz id="carta-luz" cor="#ffdf9e" forca={0.6} />
      </defs>
      <rect width="1600" height="900" fill="#231913" />
      {/* Estante. */}
      {[70, 236].map((y, fileira) => (
        <g key={y}>
          {Array.from({ length: 17 }, (_, i) => 880 + i * 40).map((x, i) => (
            <rect
              key={x}
              x={x}
              y={y + ((i * 7) % 4) * 7}
              width="34"
              height={132 - ((i * 7) % 4) * 7}
              fill={LIVROS[(i + fileira * 2) % LIVROS.length]}
            />
          ))}
          <rect x="864" y={y + 132} width="736" height="14" fill="#120b07" />
        </g>
      ))}
      {/* Relógio, quase meia-noite. */}
      <circle cx="230" cy="190" r="84" fill="#120b07" />
      <circle cx="230" cy="190" r="70" fill="#d8ccb0" />
      <path d="M230 190L216 134M230 190L204 152" stroke="#120b07" strokeWidth="8" strokeLinecap="round" />
      {/* Luminária e a mesa. */}
      <path d="M600 0V96" stroke="#0b0705" strokeWidth="6" />
      <path d="M560 110L300 640H900L640 110Z" fill="url(#carta-luz)" />
      <path d="M540 118C540 76 660 76 660 118Z" fill="#0b0705" />
      <path d="M0 440H1600V900H0Z" fill="#3a2416" />
      <path d="M0 440H1600V456H0Z" fill="#51331f" />
      {/* A carta, com o lacre aberto. */}
      <g transform="rotate(-7 600 350)">
        <path d="M452 262H748V446H452Z" fill="#b9a982" />
        <path d="M476 214H724V400H476Z" fill="#f3ead2" />
        <path d="M504 250H696M504 280H696M504 310H660M504 340H684" stroke="#8d8063" strokeWidth="7" />
        <path d="M452 446V330L600 410L748 330V446Z" fill="#cbbb93" />
        <circle cx="600" cy="414" r="24" fill="#a8372c" />
      </g>
      <Principal cabeca="cabeloLongo" luz="#c98f4a" />
    </>
  );
}
