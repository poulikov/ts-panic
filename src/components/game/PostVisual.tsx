import { useId } from "react";
import type { RuleId } from "@/game/types";
import { GameIcon } from "./GameIcons";

interface Palette {
  bg: string;
  grid: string;
  main: string;
  accent: string;
  ink: string;
  label: string;
}

const PALETTES: Record<RuleId, Palette> = {
  scam: { bg: "#2d1823", grid: "#472536", main: "#ff5f64", accent: "#ffc857", ink: "#fff4e4", label: "СХЕМА · 1000%" },
  clean: { bg: "#d8f3e6", grid: "#bde6d3", main: "#53c994", accent: "#ff8d5c", ink: "#183329", label: "ПУШИСТЫЙ КОНТЕНТ" },
  crisis: { bg: "#2a2118", grid: "#433425", main: "#ffc857", accent: "#ff5f64", ink: "#fff4d6", label: "КРИЗИСНЫЙ СИГНАЛ" },
  danger: { bg: "#3a1d1c", grid: "#552927", main: "#ff6b52", accent: "#ffc857", ink: "#fff2df", label: "НЕ ПОВТОРЯТЬ" },
  context: { bg: "#172d3a", grid: "#244454", main: "#4dd6e5", accent: "#53e6a5", ink: "#eef9ff", label: "КОНТЕКСТ · КАДР" },
  privacy: { bg: "#291d35", grid: "#3e2c50", main: "#d393ff", accent: "#ff5f64", ink: "#f8eeff", label: "ЧУЖИЕ ДАННЫЕ" },
  legal: { bg: "#1d2c3a", grid: "#2b4054", main: "#8dc7ff", accent: "#ffc857", ink: "#f0f7ff", label: "ОФИЦИАЛЬНО · ПЕЧАТЬ" },
  satire: { bg: "#36203c", grid: "#4f2e57", main: "#ff92cf", accent: "#53e6a5", ink: "#fff1fb", label: "ПАРОДИЯ 100%" },
  health: { bg: "#13323a", grid: "#1d4852", main: "#53e6a5", accent: "#ff6b72", ink: "#eafff6", label: "ПРОВЕРКА МИФОВ" },
  copyright: { bg: "#252936", grid: "#373c4e", main: "#7eb6ff", accent: "#ffc857", ink: "#f1f4ff", label: "АВТОРСКОЕ ПРАВО" },
};

const RULE_ICONS: Record<RuleId, string> = {
  scam: "ShieldAlert",
  clean: "MessageSquareHeart",
  crisis: "Siren",
  danger: "Flame",
  context: "Clapperboard",
  privacy: "MapPinOff",
  legal: "Scale",
  satire: "Drama",
  health: "HeartPulse",
  copyright: "Copyright",
};

const LABEL_VARIANTS: Record<RuleId, [string, string, string]> = {
  scam: ["СХЕМА · 1000%", "ЛЁГКИЕ ДЕНЬГИ?", "СРОЧНЫЙ БОНУС"],
  clean: ["ПУШИСТЫЙ КОНТЕНТ", "УЮТНАЯ ЛЕНТА", "ДОБРЫЙ ПОСТ"],
  crisis: ["КРИЗИСНЫЙ СИГНАЛ", "ТРЕВОЖНЫЙ СИГНАЛ", "КРАСНАЯ ЗОНА"],
  danger: ["НЕ ПОВТОРЯТЬ", "ЭКСТРИМ-КЛИП", "ОПАСНЫЙ ТРЮК"],
  context: ["КОНТЕКСТ · КАДР", "ИЗ АРХИВА", "РЕПОРТАЖ · КАДР"],
  privacy: ["ЧУЖИЕ ДАННЫЕ", "ЛИЧНОЕ · ЗАКРЫТО", "ПУБЛИКАЦИЯ ДОКОВ"],
  legal: ["ОФИЦИАЛЬНО · ПЕЧАТЬ", "ВХОДЯЩИЙ ЗАПРОС", "ДОКУМЕНТ · №404"],
  satire: ["ПАРОДИЯ 100%", "ЮМОР · БЕЗ ПАНИКИ", "САТИРА БРЕНДА"],
  health: ["ПРОВЕРКА МИФОВ", "МЕД-ЛЕНТА", "ФАКТ ИЛИ МИФ?"],
  copyright: ["АВТОРСКОЕ ПРАВО", "КОПИРАЙТ · СИГНАЛ", "ЦИТАТА ИЛИ ПИРАТ?"],
};

export function PostVisual({
  ruleId,
  hue,
  sponsor,
  variant = 0,
}: {
  ruleId: RuleId;
  hue: number;
  sponsor: boolean;
  variant?: number;
}) {
  const p = PALETTES[ruleId];
  const uid = useId().replace(/:/g, "");
  const v = Math.abs(variant) % 3;
  const label = LABEL_VARIANTS[ruleId][v];
  const shiftX = (v - 1) * 18;
  return (
    <div className={`post-visual post-visual-${ruleId}`} style={{ background: p.bg }}>
      <svg viewBox="0 0 640 180" className="post-visual-svg" aria-hidden="true">
        <defs>
          <pattern id={`grid-${uid}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M24 0H0V24" fill="none" stroke={p.grid} strokeWidth="2" />
          </pattern>
        </defs>
        <rect width="640" height="180" fill={`url(#grid-${uid})`} />
        <circle cx={70 + ((hue + v * 110) % 480)} cy={36 + v * 6} r={64 + v * 8} fill={p.main} opacity="0.09" />
        <g transform={`translate(${shiftX} 0)`}>

        {ruleId === "scam" && (
          <g>
            <rect x="58" y="32" width="128" height="124" rx="18" fill={p.ink} opacity="0.14" stroke={p.main} strokeWidth="4" />
            <rect x="74" y="50" width="96" height="14" rx="7" fill={p.main} />
            <circle cx="106" cy="96" r="22" fill={p.accent} />
            <text x="106" y="106" textAnchor="middle" fill="#2b1b12" fontWeight="900" fontSize="26">₽</text>
            <circle cx="146" cy="116" r="16" fill={p.accent} opacity="0.8" />
            <path d="M360 144 L420 42 L446 84 L478 28 L506 130" fill="none" stroke={p.accent} strokeWidth="8" strokeLinecap="round" />
            <g transform="translate(468 78) rotate(18)">
              <path d="M0 0 C18 -38 48 -48 68 -42 C72 -20 60 10 24 28 Z" fill={p.main} />
              <circle cx="44" cy="-10" r="10" fill={p.ink} />
              <path d="M6 28 L-8 48 L22 38" fill={p.accent} />
            </g>
          </g>
        )}

        {ruleId === "clean" && (
          <g>
            <rect x="58" y="74" width="150" height="78" rx="10" fill="#1d3340" />
            <rect x="70" y="85" width="126" height="52" rx="5" fill="#8ce8c3" />
            <path d="M98 88 L106 66 L124 80 L146 80 L164 66 L172 88 Z" fill="#ff9f66" />
            <circle cx="124" cy="96" r="4" fill="#183329" />
            <circle cx="146" cy="96" r="4" fill="#183329" />
            <rect x="456" y="80" width="46" height="62" rx="8" fill="#f3f0e4" />
            <path d="M502 92 C522 92 522 120 502 120" fill="none" stroke="#f3f0e4" strokeWidth="8" />
            <path d="M468 66 C458 52 478 46 468 32 M486 66 C476 52 496 46 486 32" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
          </g>
        )}

        {ruleId === "crisis" && (
          <g>
            <circle cx="320" cy="90" r="74" fill="none" stroke={p.main} strokeWidth="2" opacity="0.35" />
            <circle cx="320" cy="90" r="50" fill="none" stroke={p.main} strokeWidth="2" opacity="0.55" />
            <circle cx="320" cy="90" r="24" fill="none" stroke={p.main} strokeWidth="3" />
            <path d="M320 20 L320 160 M250 90 L390 90" stroke={p.main} strokeWidth="2" opacity="0.45" />
            <circle cx="352" cy="62" r="12" fill={p.accent} />
            <circle cx="352" cy="62" r="24" fill={p.accent} opacity="0.2" />
            <path d="M88 136 L126 56 L164 136 Z" fill={p.main} opacity="0.85" />
            <rect x="122" y="82" width="8" height="28" rx="4" fill="#2a2118" />
            <circle cx="126" cy="121" r="5" fill="#2a2118" />
          </g>
        )}

        {ruleId === "danger" && (
          <g>
            <path d="M40 146 L540 146" stroke={p.ink} strokeWidth="6" opacity="0.35" />
            <path d="M70 146 L170 96 L210 96 L260 146" fill="none" stroke={p.main} strokeWidth="10" strokeLinejoin="round" />
            <rect x="340" y="108" width="96" height="14" rx="7" fill={p.accent} transform="rotate(-18 388 115)" />
            <circle cx="354" cy="132" r="11" fill={p.ink} />
            <circle cx="420" cy="110" r="11" fill={p.ink} />
            <g transform="translate(520 90)">
              {[0, 1, 2].map((n) => (
                <path key={n} d={`M${n * 22} -22 L${n * 22 + 18} 0 L${n * 22} 22`} fill="none" stroke={p.accent} strokeWidth="7" />
              ))}
            </g>
          </g>
        )}

        {ruleId === "context" && (
          <g>
            <rect x="72" y="44" width="190" height="112" rx="14" fill={p.ink} opacity="0.12" stroke={p.main} strokeWidth="4" />
            <path d="M72 74 L262 62" stroke={p.main} strokeWidth="12" />
            <circle cx="162" cy="120" r="22" fill="none" stroke={p.accent} strokeWidth="5" />
            <path d="M178 136 L200 154" stroke={p.accent} strokeWidth="8" strokeLinecap="round" />
            <rect x="430" y="36" width="136" height="106" rx="10" fill={p.main} opacity="0.9" />
            <path d="M452 36 L464 62 L486 62 L474 36 M492 36 L504 62 L526 62 L514 36" fill="#172d3a" />
            <path d="M484 82 L526 102 L484 122 Z" fill="#172d3a" />
          </g>
        )}

        {ruleId === "privacy" && (
          <g>
            <rect x="74" y="42" width="186" height="114" rx="14" fill={p.ink} opacity="0.14" stroke={p.main} strokeWidth="3" />
            <circle cx="118" cy="84" r="20" fill={p.main} />
            <rect x="150" y="72" width="90" height="10" rx="5" fill={p.ink} opacity="0.7" />
            <rect x="150" y="94" width="68" height="8" rx="4" fill={p.ink} opacity="0.45" />
            <rect x="98" y="120" width="138" height="12" rx="6" fill={p.accent} />
            <path d="M474 34 C438 34 424 58 424 82 C424 116 474 152 474 152 C474 152 524 116 524 82 C524 58 510 34 474 34 Z" fill={p.accent} />
            <circle cx="474" cy="80" r="16" fill={p.bg} />
            <path d="M462 114 L486 114" stroke={p.bg} strokeWidth="7" strokeLinecap="round" />
          </g>
        )}

        {ruleId === "legal" && (
          <g>
            <path d="M60 144 H254 M72 132 H242" stroke={p.main} strokeWidth="8" strokeLinecap="round" />
            {[88, 128, 168, 208].map((x) => (
              <rect key={x} x={x} y="68" width="18" height="62" rx="4" fill={p.main} opacity="0.85" />
            ))}
            <path d="M60 64 L157 28 L254 64 Z" fill={p.main} />
            <line x1="454" y1="40" x2="454" y2="140" stroke={p.accent} strokeWidth="8" />
            <line x1="386" y1="62" x2="522" y2="62" stroke={p.accent} strokeWidth="7" strokeLinecap="round" />
            <path d="M368 110 Q390 134 412 110 L402 68 H378 Z" fill={p.main} opacity="0.8" />
            <path d="M496 110 Q518 134 540 110 L530 68 H506 Z" fill={p.main} opacity="0.8" />
          </g>
        )}

        {ruleId === "satire" && (
          <g>
            <g transform="translate(90 38) rotate(-10)">
              <path d="M0 0 Q52 -12 104 0 L100 66 Q52 118 4 66 Z" fill={p.accent} />
              <circle cx="34" cy="40" r="8" fill={p.bg} />
              <circle cx="70" cy="40" r="8" fill={p.bg} />
              <path d="M30 76 Q52 58 74 76" fill="none" stroke={p.bg} strokeWidth="6" />
            </g>
            <g transform="translate(402 38) rotate(10)">
              <path d="M0 0 Q52 -12 104 0 L100 66 Q52 118 4 66 Z" fill={p.main} />
              <path d="M26 38 Q34 28 42 38 M62 38 Q70 28 78 38" fill="none" stroke={p.bg} strokeWidth="6" />
              <path d="M30 64 Q52 88 74 64" fill="none" stroke={p.bg} strokeWidth="7" />
            </g>
          </g>
        )}

        {ruleId === "health" && (
          <g>
            <path d="M104 36 H164 L154 76 L194 136 Q202 152 182 152 H86 Q66 152 74 136 L114 76 Z" fill={p.main} opacity="0.85" />
            <path d="M86 118 H182" stroke={p.bg} strokeWidth="5" />
            <circle cx="118" cy="134" r="7" fill={p.bg} />
            <circle cx="146" cy="128" r="5" fill={p.bg} />
            <rect x="426" y="42" width="94" height="94" rx="22" fill={p.ink} opacity="0.14" stroke={p.ink} strokeWidth="3" />
            <rect x="463" y="60" width="20" height="58" rx="4" fill={p.accent} />
            <rect x="444" y="79" width="58" height="20" rx="4" fill={p.accent} />
          </g>
        )}

        {ruleId === "copyright" && (
          <g>
            <circle cx="152" cy="88" r="58" fill={p.main} opacity="0.88" />
            <circle cx="152" cy="88" r="14" fill={p.bg} />
            {[0, 72, 144, 216, 288].map((deg) => (
              <circle
                key={deg}
                cx={152 + Math.cos((deg * Math.PI) / 180) * 34}
                cy={88 + Math.sin((deg * Math.PI) / 180) * 34}
                r="10"
                fill={p.bg}
              />
            ))}
            <rect x="388" y="40" width="156" height="104" rx="14" fill={p.ink} opacity="0.14" stroke={p.accent} strokeWidth="4" />
            <text x="466" y="120" textAnchor="middle" fontSize="76" fontWeight="900" fill={p.accent}>©</text>
          </g>
        )}

        </g>
        <rect x="214" y="12" width="212" height="32" rx="16" fill="#101923" opacity="0.72" />
        <text x="320" y="33" textAnchor="middle" fill={p.ink} fontSize="13.5" fontWeight="800" letterSpacing="1">
          {label}
        </text>
      </svg>
      <div className="post-visual-icon" style={{ color: p.main }}>
        <GameIcon name={RULE_ICONS[ruleId]} size={22} />
      </div>
      {sponsor && <div className="post-visual-sponsored">SPONSORED</div>}
    </div>
  );
}
