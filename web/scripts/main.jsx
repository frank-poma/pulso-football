import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  ArrowRight,
  Star,
  Search,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  CalendarDays,
  ChartNoAxesCombined,
  TrendingUp,
  CircleHelp,
  X,
  Zap,
  MapPin,
  Info,
  Shield,
  LayoutGrid,
  ListFilter,
  Check,
  ChartColumnIncreasing,
  Radio,
  Clock3,
  UserRound,
  Calculator,
  ClipboardList,
  Layers,
  CirclePlay,
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "../styles/style.css";
import {
  MarketTools,
  MarketButton,
  Countdown,
  ComboButton,
  useMarketClock,
  theoreticalPrice,
  decimalQuote,
} from "./MarketTools";
import "../styles/markets.css";
import Consultation from "./Consultation.jsx";
import OddsComparison from "./OddsComparison.jsx";
import "../styles/expanded.css";
import "../styles/daily.css";
import { ActionPitch, Replay } from "./ActionPitch";
import { localDay, dayGroups, eligibleDates, levels, proposals } from "./daily";
import { liveRanking, minPrice, minProbability } from "./liveMarkets";
import { options, filterMarkets, compatible } from "./options";

const comps = {
  "eng.1": "Premier League",
  "esp.1": "LaLiga",
  "ger.1": "Bundesliga",
  "ita.1": "Serie A",
  "uefa.champions": "Champions League",
};
const tabs = ["Partidos", "Pronósticos", "Combinadas", "Favoritos"];
const icons = [CalendarDays, ChartNoAxesCombined, Layers, Star];
let teams = {};
const teamName = (t) =>
  ({
    360: "Manchester United",
    367: "Tottenham",
    382: "Manchester City",
    132: "Bayern Múnich",
    110: "Inter",
    331: "Brighton",
    349: "Bournemouth",
    122: "Colonia",
    127: "Hamburgo",
    268: "Mönchengladbach",
    10388: "Elversberg",
    3307: "Paderborn",
    7911: "Hoffenheim",
    598: "Union Berlin",
    393: "Nott. Forest",
    142: "Feyenoord",
    139: "Ajax",
    93: "Athletic Club",
    90: "Deportivo",
    437: "Oporto",
    2980: "Bodø/Glimt",
    124: "Dortmund",
  })[t] ||
  teams[t]?.[0] ||
  "";
const short = (t) =>
  ({
    360: "Man. United",
    367: "Tottenham",
    132: "Bayern",
    110: "Inter",
    382: "Man. City",
    90: "Deportivo",
    244: "Betis",
    1068: "Atlético",
    124: "Dortmund",
    122: "Colonia",
  })[t] ||
  teams[t]?.[1] ||
  teamName(t);
const fmt = (d, opts) =>
  new Date(d).toLocaleString("es-ES", opts).replaceAll(".", "");
const time = (m) =>
  m.timeValid
    ? fmt(m.date, { hour: "2-digit", minute: "2-digit", hour12: false })
    : "Por definir";
const day = (d) => fmt(d, { day: "numeric", month: "short" });
const key = localDay;
function when(d) {
  let b = new Date();
  if (key(d) === key(b)) return "Hoy";
  b.setDate(b.getDate() + 1);
  if (key(d) === key(b)) return "Mañana";
  return day(d);
}
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const longDay = (d) =>
  title(
    fmt(d, { weekday: "short", day: "numeric", month: "short" }).replace(
      ",",
      "",
    ),
  );
const clean = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const full = (m) => short(m.h) + " vs " + short(m.a);
const open = (m) => {
  location.hash = "partido/" + m.id;
};
const pct = (n) => n + "%";
const markets = [
  "Gana local",
  "Empate",
  "Gana visitante",
  "Ambos anotan",
  "Más de 2,5 goles",
  "Menos de 2,5 goles",
  "No marcan ambos",
];
const values = (m) => [...m.p, m.btts, m.over, 100 - m.over, 100 - m.btts];
function pick(m, k = -1) {
  if (typeof k === "string")
    return options(m)[k] || { k, prob: 0, label: "Resuelto" };
  const v = values(m);
  if (k == -1)
    k = v.reduce(
      (best, n, i) => (openMarket(m, i) && n > v[best] ? i : best),
      0,
    );
  return {
    k,
    prob: v[k],
    label:
      k === 0
        ? "Gana " + short(m.h)
        : k === 2
          ? "Gana " + short(m.a)
          : markets[k],
  };
}
const enough = (m) => Math.min(...m.samples) >= 3;
const range = (m, n) => Date.parse(m.date) < Date.now() + 86400000 * n;
function Logo({ id, size = 30 }) {
  const [error, set] = state(false);
  return error ? (
    <Shield size={size} />
  ) : (
    <img
      className={"shield " + (comps[id] ? "comp " + id.split(".")[0] : "")}
      width={size}
      height={size}
      src={"/logos/" + id + ".png"}
      onError={() => set(true)}
      alt=""
    />
  );
}
function League({ id, size = 18 }) {
  return (
    <span className="league">
      <Logo id={id} size={size} />
      {comps[id]}
    </span>
  );
}
function Mark({ m, saved, toggle }) {
  const active = saved.includes(m.id),
    label =
      (active ? "Quitar de favoritos" : "Añadir a favoritos") + " · " + full(m);
  return (
    <button
      aria-label={label}
      title={label}
      className={"mark " + (active ? "active" : "")}
      onClick={(e) => {
        e.stopPropagation();
        toggle(m.id);
      }}
    >
      <Star size={19} fill={active ? "currentColor" : "none"} />
    </button>
  );
}
function Dialog({ close, children }) {
  const dialog = ref();
  effect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="dialogBody">
        <button className="square close" aria-label="Cerrar" onClick={close}>
          <X size={19} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
function Validation({ v }) {
  if (!v) return null;
  const format = (n) => n.toFixed(1).replace(".", ",") + "%";
  return (
    <>
      <h3>
        Prueba histórica · {v.season}/{v.season + 1}
      </h3>
      <p>
        Recalculamos {v.total} encuentros usando solo resultados anteriores a
        cada partido, con al menos tres partidos previos por club en la
        competición. Comparamos el porcentaje medio estimado con la frecuencia
        observada.
      </p>
      <div className="validation">
        {[
          "Mercado",
          "Opción más probable",
          "Favorito 1X2",
          "Ambos anotan",
          "Más de 2,5 goles",
        ].map((label, i) => (
          <div key={i}>
            <span>{label}</span>
            <span>{i ? format(v.rows[i - 1].expected) : "Estimado"}</span>
            <b>
              {i ? format((100 * v.rows[i - 1].hits) / v.total) : "Observado"}
            </b>
          </div>
        ))}
      </div>
      {v.comparison && (
        <>
          <h3>Comparación de modelos</h3>
          <p>
            El error de Brier mide cuánto se alejan las probabilidades de los
            resultados reales. Cuanto menor, mejor. El acierto del favorito mide
            cuántas veces se cumplió la opción más probable del 1X2.
          </p>
          <div className="validation">
            {[
              "Mercado",
              "Error 1X2",
              "Error ambos anotan",
              "Error más de 2,5",
              "Acierto del favorito",
            ].map((label, i) => {
              const metric = (key) =>
                i === 4
                  ? format(v.comparison[key][3] * 100)
                  : v.comparison[key][i - 1].toFixed(4).replace(".", ",");
              return (
                <div key={i}>
                  <span>{label}</span>
                  <span>{i ? metric("baseline") : "Goles"}</span>
                  <b>{i ? metric("current") : "Goles y tiros"}</b>
                </div>
              );
            })}
          </div>
        </>
      )}
      <p>
        La fila «Opción más probable» toma el porcentaje más alto de los siete
        mercados de cada partido. El resultado histórico no mide rentabilidad ni
        asegura aciertos futuros.
      </p>
    </>
  );
}
function About({ close, data }) {
  return (
    <Dialog close={close}>
      <h2>Cómo funciona Pulso</h2>
      <p>
        Los porcentajes estiman la probabilidad de un resultado en 90 minutos.
        Una cifra alta no garantiza que ocurra. Sin comparar las cuotas, tampoco
        indica si una apuesta tiene valor.
      </p>
      <h3>Cuenta atrás y cuotas</h3>
      <p>
        El reloj de cada liga indica el tiempo hasta su siguiente encuentro. Las
        horas se calculan con el reloj de tu dispositivo. Cuando el horario está
        por confirmar, omitimos la cuenta atrás.
      </p>
      <p>
        Al tocar un porcentaje puedes introducir un importe en tu moneda y una
        cuota decimal. Si existe una cuota previa de DraftKings publicada en
        ESPN, la convertimos a decimal y mostramos la hora de consulta.
        Verifícala antes de usarla. En directo debes introducirla manualmente.
      </p>
      <p>
        El cobro si aciertas es el importe multiplicado por la cuota. La
        ganancia neta descuenta el importe inicial, sin comisiones ni impuestos.
        La probabilidad implícita es 100 dividido entre la cuota, sin ajustar el
        margen de la casa. La cuota teórica se obtiene dividiendo 100 entre el
        porcentaje de Pulso y sirve para simular.
      </p>
      <h3>Simples y combinadas</h3>
      <p>
        En Simple, el importe se aplica a cada selección por separado. En
        Combinada, se apuesta un único importe y deben acertarse todas.
        Multiplicamos las cuotas de partidos distintos. Si eliges varios
        mercados del mismo encuentro, introduce la cuota conjunta de tu casa
        porque los resultados pueden estar relacionados.
      </p>
      <p>
        Desde Mercados puedes explorar hándicaps, doble oportunidad, goles,
        portería a cero, par o impar y marcadores exactos. En Alineaciones,
        pulsa un jugador para consultar hasta cinco apariciones anteriores en
        las competiciones de Pulso.
      </p>
      <h3>Combinadas del día</h3>
      <p>
        Se agrupan los partidos según la fecha local de inicio. Se exige horario
        confirmado y al menos tres encuentros previos por equipo. La primera
        propuesta busca doble oportunidad y totales de 1,5 o 3,5. La segunda
        combina resultados, ambos anotan y goles. La tercera considera también
        hándicaps, goles por equipo y porterías a cero con una probabilidad
        individual de hasta el 55 %.
      </p>
      <p>
        En cada grupo se priorizan los porcentajes más altos. Se toma una
        selección por partido y se evita repetirla en las demás propuestas. Se
        ordenan por la probabilidad de acertar toda la combinada, estimada
        multiplicando probabilidades individuales bajo el supuesto de
        independencia. El riesgo es relativo entre propuestas.
      </p>
      <h3>Modelo de goles</h3>
      <p>
        Usamos las medias de goles de locales y visitantes de la competición y
        hasta 15 partidos previos por equipo en la misma temporada y torneo.
        Pesan más los encuentros recientes y los jugados en la misma condición
        de local o visitante.
      </p>
      <p>
        Al estimar ataque y defensa combinamos goles (50 %) y volumen de tiro
        (50 %). El índice de tiro pondera los tiros a puerta al 70 % y los
        totales al 30 %, comparados con la media previa del torneo. Si faltan
        datos se usan los goles.
      </p>
      <p>
        Ajustamos el ataque y la defensa hacia la media para moderar las
        muestras pequeñas. Dos distribuciones de Poisson independientes estiman
        los goles y las probabilidades. 1 significa victoria local, X empate y 2
        victoria visitante. Más de 2,5 goles requiere al menos tres.
      </p>
      <h3>Cómo cambia el directo</h3>
      <p>
        Cuando hay partidos en juego, el servidor consulta ESPN cada 15
        segundos. El proveedor puede tener retrasos. El modelo parte del
        marcador y reduce la previsión de goles según el tiempo restante hasta
        el 90′. A partir del minuto 10 ajusta el ritmo esperado con los tiros y
        tiros a puerta disponibles. También tiene en cuenta las expulsiones
        publicadas. El campo muestra la última jugada con coordenadas de ESPN.
        Las líneas indican origen y destino registrados de un tiro. El minuto de
        la jugada puede ser anterior al del marcador.
      </p>
      <p>
        Se excluyen del top los mercados resueltos. Los cambios en puntos
        porcentuales (pp) se comparan con la previa. El cálculo se pausa sin un
        minuto fiable, si se pierde la actualización o desde el 90′. No se
        modelan el añadido, la prórroga ni los penaltis. La prueba histórica
        corresponde solo a la previa.
      </p>
      <Validation v={data.validation} />
      <h3>Alcance de las estimaciones</h3>
      <p>
        El modelo no incorpora bajas, cambios de técnico, cuotas ni alineaciones
        futuras. Las tácticas y los goleadores aportan contexto adicional. Las
        probabilidades no se han calibrado en una muestra independiente. Los
        pronósticos se actualizan con nuevos resultados.
      </p>
      <h3>Datos y actualización</h3>
      <p>
        Calendarios, escudos, resultados, onces y estadísticas de{" "}
        <a href="https://www.espn.com/soccer/" target="_blank" rel="noreferrer">
          ESPN
        </a>
        . Técnicos y retratos de{" "}
        <a href="https://www.fotmob.com/" target="_blank" rel="noreferrer">
          FotMob
        </a>
        . Última consulta del calendario el{" "}
        {new Date(data.updated).toLocaleString("es-ES")}. Horas de tu
        dispositivo ({Intl.DateTimeFormat().resolvedOptions().timeZone}).
      </p>
      <p>
        Solo mayores de edad. Juega con responsabilidad y nunca arriesgues
        dinero que necesites.
      </p>
    </Dialog>
  );
}
function Header({ page, go, search, help }) {
  return (
    <header>
      <div className="wrap head">
        <button className="brand" onClick={() => go(0)}>
          <img src="/pulso.svg" alt="" />
          Pulso
        </button>
        <nav>
          {tabs.map((t, i) => {
            const Icon = icons[i];
            return (
              <button
                key={i}
                className={i === page ? "current" : ""}
                onClick={() => go(i)}
              >
                <Icon size={18} />
                {t}
              </button>
            );
          })}
        </nav>
        <div className="actions">
          <button
            className="search"
            aria-label="Buscar partidos"
            onClick={search}
          >
            <Search size={18} />
            <span>Buscar equipo...</span>
            <kbd>/</kbd>
          </button>
          <button
            aria-label="Cómo funciona"
            title="Cómo funciona"
            className="question"
            onClick={help}
          >
            <CircleHelp size={21} />
          </button>
        </div>
      </div>
    </header>
  );
}
function SearchBox({ close, events }) {
  const [q, set] = state("");
  effect(() => {
    document.querySelector(".query")?.focus();
  }, []);
  const matches = events
    .filter((m) =>
      clean(
        [teamName(m.h), teamName(m.a), full(m), comps[m.l]].join(" "),
      ).includes(clean(q.trim())),
    )
    .slice(0, 10);
  return (
    <Dialog close={close}>
      <h2>Buscar partido</h2>
      <input
        autoFocus
        className="query"
        placeholder="Equipo o competición"
        value={q}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches.length) {
            close();
            open(matches[0]);
          }
        }}
      />
      {matches.map((m) => (
        <button
          className="result"
          onClick={() => {
            close();
            open(m);
          }}
          key={m.id}
        >
          <Logo id={m.h} size={22} />
          <Logo id={m.a} size={22} />
          <b>{full(m)}</b>
          <small>
            {active(m) ? (
              m.live.label + " · " + m.live.score.join("–")
            ) : (
              <>
                {day(m.date)} <Countdown match={m} />
              </>
            )}
          </small>
          <ChevronRight size={15} />
        </button>
      ))}
      {!matches.length && <p>No hay partidos programados para esa búsqueda.</p>}
    </Dialog>
  );
}
function Feature({ events }) {
  const [idx, set] = state(0);
  const top = [
    "359",
    "360",
    "86",
    "83",
    "132",
    "364",
    "367",
    "363",
    "382",
    "111",
    "103",
    "110",
    "124",
    "104",
    "1068",
    "160",
  ];
  const games = events.filter((m) => range(m, 8) && canPredict(m));
  const featured = [...(games.length ? games : events.slice(0, 20))]
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 5);
  function rank(m) {
    return [m.h, m.a].reduce(
      (sum, t) => sum + (top.includes(t) ? 30 - top.indexOf(t) : 0),
      0,
    );
  }
  const m = featured[idx % featured.length];
  if (!m) return null;
  return (
    <section className="hero" aria-label="Partidos destacados">
      <div className="herotop">
        <span className="tag">
          <Zap size={14} fill="currentColor" /> Partido destacado
        </span>
        <div className="arrows">
          {[-1, 1].map((i) => (
            <button
              key={i}
              aria-label={
                i === 1 ? "Destacado siguiente" : "Destacado anterior"
              }
              onClick={() => set((idx + i + featured.length) % featured.length)}
            >
              {i === 1 ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            </button>
          ))}
        </div>
      </div>
      <div className="heroEvent" key={m.id}>
        <League id={m.l} size={21} />
        <div className="versus">
          {[m.h, null, m.a].map((t) =>
            t ? (
              <div className="crest" key={t}>
                <Logo id={t} size={88} />
                <strong>{teamName(t)}</strong>
              </div>
            ) : (
              <div key="time" className="kick">
                <b>{time(m)}</b>
                <span>{longDay(m.date)}</span>
                <Countdown match={m} />
              </div>
            ),
          )}
        </div>
        <button className="primary" onClick={() => open(m)}>
          Ver análisis <ArrowRight size={17} />
        </button>
      </div>
      <div className="dots">
        {featured.map((f, i) => (
          <button
            key={f.id}
            aria-label={"Ver " + full(f)}
            className={m === f ? "on" : ""}
            onClick={() => set(i)}
          />
        ))}
      </div>
    </section>
  );
}
function Ring({ n }) {
  return (
    <span className="ring">
      <svg viewBox="0 0 48 48">
        <circle
          cx="24"
          cy="24"
          r="21"
          fill="none"
          strokeWidth="3.5"
          stroke="var(--track)"
        />
        <circle
          cx="24"
          cy="24"
          r="21"
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray={n + " 100"}
          stroke="currentColor"
        />
      </svg>
      {n}
      <small>%</small>
    </span>
  );
}
function Picks({ events, go }) {
  const eligible = events.filter(
    (m) => enough(m) && canPredict(m) && range(m, 7),
  );
  const pool = eligible.length
    ? eligible
    : events.filter((m) => enough(m) && canPredict(m)).slice(0, 30);
  const picks = [];
  for (const options of [[0, 2], [3], [4, 5]]) {
    const top = pool
      .filter((m) => !picks.some((p) => p.m === m))
      .map((m) => ({
        m,
        ...pick(
          m,
          options.reduce((a, b) => (values(m)[a] > values(m)[b] ? a : b)),
        ),
      }))
      .sort((a, b) => b.prob - a.prob)[0];
    if (top) picks.push(top);
  }
  return (
    <section className="picks card">
      <h2>
        <TrendingUp size={22} />
        Pronósticos destacados
      </h2>
      <div className="picklist">
        {picks.map(({ m, prob, label, k }) => (
          <div className="pick" key={m.id}>
            <button className="matchLink" onClick={() => open(m)}>
              <span className="pair">
                <Logo id={m.h} size={27} />
                <Logo id={m.a} size={27} />
              </span>
              <span className="picktext">
                <strong>{label}</strong>
                <small>{full(m)}</small>
              </span>
            </button>
            <MarketButton m={m} p={{ k, prob, label }}>
              <Ring n={prob} />
            </MarketButton>
          </div>
        ))}
        {!picks.length && (
          <p>Faltan partidos previos para calcular los destacados.</p>
        )}
      </div>
      <button className="allpicks" onClick={() => go(1)}>
        Ver todos los pronósticos <ArrowRight size={16} />
      </button>
    </section>
  );
}
function Menu({ label, children, icon, active = false }) {
  const node = ref();
  effect(() => {
    function hide(e) {
      if (!node.current?.contains(e.target) || e.key === "Escape")
        node.current?.removeAttribute("open");
    }
    document.addEventListener("pointerdown", hide);
    document.addEventListener("keydown", hide);
    return () => {
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("keydown", hide);
    };
  }, []);
  return (
    <details ref={node} className={active ? "menu filtered" : "menu"}>
      <summary>
        {icon}
        {label}
        <ChevronDown size={15} />
      </summary>
      <div
        className="options"
        onClick={() => node.current.removeAttribute("open")}
      >
        {children}
      </div>
    </details>
  );
}
function FixtureRow({ m, page, market, ...favorites }) {
  const p = pick(m, market);
  return (
    <article className="fixture row" onClick={() => open(m)}>
      <div className="when">
        <b>{m.live ? m.live.score.join(" – ") : time(m)}</b>
        <small className={m.live ? "green" : ""}>
          {m.live?.label || when(m.date)}
        </small>
        <Countdown match={m} />
      </div>
      <button className="duel" aria-label={"Analizar " + full(m)}>
        <span>
          {teamName(m.h)}
          <Logo id={m.h} />
        </span>
        <small>vs</small>
        <span>
          <Logo id={m.a} />
          {teamName(m.a)}
        </span>
      </button>
      <div className="odds">
        {m.p.map((v, i) => (
          <MarketButton
            m={m}
            p={pick(m, i)}
            disabled={!enough(m) || !canPredict(m)}
            key={i}
            className={v === Math.max(...m.p) ? "highest" : ""}
          >
            {enough(m) && canPredict(m) ? shownPct(m, v) : "—"}
          </MarketButton>
        ))}
      </div>
      <MarketButton
        className="prediction"
        m={m}
        p={p}
        disabled={!enough(m) || !canPredict(m) || !openMarket(m, p.k)}
      >
        {!canPredict(m) ? (
          "En espera"
        ) : !openMarket(m, market) ? (
          "Resuelto"
        ) : enough(m) ? (
          <>
            <span>{p.label}</span>
            <b>{shownPct(m, p.prob)}</b>
          </>
        ) : (
          "Pocos datos"
        )}
      </MarketButton>
      <div className="ends">
        <Mark m={m} {...favorites} />
        <ChevronRight size={17} />
      </div>
    </article>
  );
}
const shiftDay = (date, n) => {
  const d = new Date(date + "T12:00");
  d.setDate(d.getDate() + n);
  return localDay(d);
};
function dailyLabel(m, k) {
  if (k === "dc:1X") return short(m.h) + " o empate";
  if (k === "dc:X2") return short(m.a) + " o empate";
  const label = pick(m, k).label;
  if (typeof k === "number") return label;
  if (k.startsWith("hcp:"))
    return "Hándicap " + short(k.includes(":home:") ? m.h : m.a) + " −1,5";
  return label
    .replace(/^Local\b/, () => short(m.h))
    .replace(/^Visitante\b/, () => short(m.a));
}
function ComboCard({ card, index, day }) {
  const level = levels[index];
  if (!card)
    return (
      <article className={"dailyCard tier" + index}>
        <div className="riskHead">
          <h2>{level.name}</h2>
        </div>
        <p className="comboUnavailable">
          {level.rule && <strong>{level.rule}. </strong>}
          No hay una combinada disponible para este nivel. Prueba otra fecha o
          liga.
        </p>
      </article>
    );
  const { probability, price, simulate } = card;
  const legs = card.legs.map((p) => ({
    ...p,
    label: dailyLabel(p.m, p.k),
  }));
  const percent = (probability * 100).toLocaleString("es-ES", {
    maximumFractionDigits: 1,
  });
  return (
    <article className={"dailyCard tier" + index}>
      <div className="riskHead">
        <div>
          <div className="levelName">
            <span className="levelMeter" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <i key={i} className={index >= i ? "on" : ""} />
              ))}
            </span>
            {level.name}
          </div>
          <h2>{legs.length} partidos</h2>
          <small>Probabilidad conjunta</small>
          {level.rule && <small className="comboRule">{level.rule}</small>}
        </div>
        <div
          className="comboPercent"
          aria-label={percent + "% de probabilidad conjunta"}
        >
          <svg viewBox="0 0 88 88" aria-hidden="true">
            <circle cx="44" cy="44" r="40" stroke="var(--track)" />
            <circle
              cx="44"
              cy="44"
              r="40"
              stroke="currentColor"
              pathLength="100"
              strokeDasharray={probability * 100 + " 100"}
            />
          </svg>
          {percent}
          <span>%</span>
        </div>
      </div>
      <div className="comboLegs">
        {legs.map(({ m, k, label, prob }) => (
          <button
            key={m.id}
            className="comboLeg"
            onClick={() => open(m)}
            title={"Ver análisis de " + full(m)}
          >
            <span className="comboMeta">
              <Logo id={m.l} size={15} />
              {comps[m.l]}
              <time dateTime={m.date}>{time(m)}</time>
            </span>
            <span className="comboFixture">
              <span className="comboCrests">
                <Logo id={m.h} size={23} />
                <Logo id={m.a} size={23} />
              </span>
              {full(m)}
              <ChevronRight size={14} />
            </span>
            <span className="comboMarket">
              <span>{label}</span>
              <b>{shownPct(m, prob)}</b>
            </span>
          </button>
        ))}
      </div>
      <div className="comboAction">
        <div className="spaced">
          <span>
            {simulate ? "Cuota teórica" : "Cuota · " + legs[0].m.offer.source}
          </span>
          <strong>× {decimalQuote(price)}</strong>
        </div>
        <ComboButton
          key={JSON.stringify(legs.map((p) => [p.m.id, p.k]))}
          legs={legs}
          day={day}
          simulate={simulate}
        />
      </div>
    </article>
  );
}
function Daily({ events }) {
  const now = useMarketClock();
  const today = localDay(now);
  const [league, setLeague] = state("");
  const days = dayGroups(events, now, league);
  const available = eligibleDates(days);
  const [selected, setSelected] = state(() => available[0] || today);
  const preferredDay = ref(selected);
  function select(d) {
    preferredDay.current = d;
    setSelected(d);
  }
  const date = selected < today ? today : selected;
  const fixtures = days.get(date) || [];
  const cards = proposals(fixtures, now);
  const last = [today, date, ...days.keys()].sort().at(-1);
  const start = [today, shiftDay(date, -3)].sort().at(-1);
  const next = available.find((d) => d > date) || available[0];
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
  function switchLeague(id) {
    if (id === league) return;
    const dates = eligibleDates(dayGroups(events, now, id));
    setLeague(id);
    // Automatic jumps (e.g. to the next Champions League round) should
    // not advance the user's preferred date in every other league.
    setSelected(
      dates.find((d) => d >= preferredDay.current) || dates[0] || date,
    );
  }
  return (
    <section className="daily">
      <div className="dailyHead">
        <div>
          <h1>Combinadas del día</h1>
          <p>De mayor a menor probabilidad de acertar todas las selecciones.</p>
        </div>
        <label className="dayPicker">
          <CalendarDays size={17} />
          {longDay(date + "T12:00")} · {date.slice(0, 4)}
          <ChevronDown size={15} />
          <input
            type="date"
            min={today}
            max={last}
            aria-label="Fecha de las combinadas"
            value={date}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch {}
            }}
            onChange={(e) => {
              const d = e.target.value;
              if (d >= today && d <= last) select(d);
            }}
          />
        </label>
      </div>
      <div
        className="chips dailyLeagues"
        role="group"
        aria-label="Liga de las combinadas"
      >
        {["", ...Object.keys(comps)].map((id) => (
          <button
            key={id}
            className={league === id ? "selected" : ""}
            aria-pressed={league === id}
            onClick={() => switchLeague(id)}
          >
            {id ? <Logo id={id} size={20} /> : <LayoutGrid size={16} />}
            {comps[id] || "Todas las ligas"}
          </button>
        ))}
      </div>
      <div className="dailyWeek" aria-label="Fechas">
        <button
          aria-label="Día anterior"
          disabled={date <= today}
          onClick={() => select(shiftDay(date, -1))}
        >
          <ChevronLeft size={19} />
        </button>
        {week.map((d) => {
          const count = days.get(d)?.length || 0;
          const noon = d + "T12:00";
          return (
            <button
              key={d}
              className="dayChoice"
              aria-pressed={date === d}
              disabled={d > last}
              onClick={() => select(d)}
              aria-label={
                longDay(noon) +
                " · " +
                count +
                (count === 1 ? " partido" : " partidos")
              }
              title={longDay(noon) + " · " + count + " partidos"}
            >
              <span>
                {d === today
                  ? "Hoy"
                  : d === shiftDay(today, 1)
                    ? "Mañana"
                    : title(fmt(noon, { weekday: "short" }))}
              </span>
              <b>{Number(d.slice(-2))}</b>
              <small className={count >= 2 ? "hasGames" : ""}>
                {count} {count === 1 ? "partido" : "partidos"}
              </small>
            </button>
          );
        })}
        <button
          aria-label="Día siguiente"
          disabled={date >= last}
          onClick={() => select(shiftDay(date, 1))}
        >
          <ChevronRight size={19} />
        </button>
      </div>
      <div className="daySummary" aria-live="polite">
        <strong>
          {title(
            fmt(date + "T12:00", {
              weekday: "long",
              day: "numeric",
              month: "long",
            }),
          )}
        </strong>
        <span>
          <Clock3 size={14} />
          {league ? comps[league] + " · " : ""}Hora local · {fixtures.length}{" "}
          {fixtures.length === 1
            ? "partido disponible"
            : "partidos disponibles"}
        </span>
      </div>
      {cards.length ? (
        <div className="dailyGrid">
          {levels.map((level, i) => (
            <ComboCard
              key={level.name}
              card={cards.find((card) => card.index === i)}
              index={i}
              day={date}
            />
          ))}
        </div>
      ) : (
        <div className="card empty">
          <CalendarDays size={30} />
          <h2>
            {fixtures.length
              ? "Solo queda un partido disponible"
              : "No hay combinadas para esta fecha"}
          </h2>
          <p>
            Se necesitan al menos dos partidos
            {league ? " de " + comps[league] : ""} del mismo día con horario
            confirmado, datos suficientes y pendientes de inicio.
          </p>
          {league && !next && (
            <button className="primary" onClick={() => switchLeague("")}>
              Ver todas las ligas <ArrowRight size={16} />
            </button>
          )}
          {next && (
            <button className="primary" onClick={() => select(next)}>
              Ver combinadas del {day(next + "T12:00")} <ArrowRight size={16} />
            </button>
          )}
        </div>
      )}
      <div className="comboNote">
        <Info size={16} />
        <div>
          El riesgo se compara entre las propuestas del día. Multiplicamos los
          porcentajes de partidos distintos suponiendo que son independientes.
          Ningún resultado está garantizado.
          {cards.length > 0 &&
            " Si falta alguna cuota publicada, el boleto simula todas las selecciones con cuotas teóricas. Puedes editarlas."}
        </div>
      </div>
    </section>
  );
}

function Board({ page, events, saved, toggle, go }) {
  const [league, setLeague] = state(""),
    [date, setDate] = state(""),
    [market, setMarket] = state(-1),
    [limit, setLimit] = state(15);
  const scheduled = events.filter((m) => m.status === "pre");
  const all =
    page === 3
      ? events.filter((m) => saved.includes(m.id))
      : page === 0
        ? scheduled
        : events;
  const byLeague = all.filter((m) => !league || league === m.l);
  const dates = [...new Set(byLeague.map((m) => key(m.date)))];
  let rows = byLeague.filter((m) => !date || key(m.date) === date);
  if (page === 1)
    rows = rows
      .filter((m) => enough(m) && canPredict(m) && openMarket(m, market))
      .sort(
        (a, b) =>
          Math.floor((Date.parse(a.date) - Date.now()) / 604800000) -
            Math.floor((Date.parse(b.date) - Date.now()) / 604800000) ||
          pick(b, market).prob - pick(a, market).prob,
      );
  function reset() {
    setLimit(15);
    setDate("");
    setLeague("");
    setMarket(-1);
  }
  return (
    <>
      {page === 0 && (
        <LiveRail
          matches={events.filter(
            (m) => active(m) && (!league || league === m.l),
          )}
        />
      )}
      {page === 0 && scheduled.length > 0 && (
        <div className="lead">
          <Feature events={scheduled} />
          <Picks go={go} events={scheduled} />
        </div>
      )}
      <section className={"board " + (page === 0 ? "" : "solo")}>
        <div className="boardhead">
          <h1>{page === 0 ? "Próximos partidos" : tabs[page]}</h1>
          <div className="filters">
            <Menu
              label={date ? longDay(date + "T12:00") : "Todas las fechas"}
              active={!!date}
              icon={<CalendarDays size={16} />}
            >
              {["", ...dates].map((d) => (
                <button
                  key={d}
                  onClick={() => {
                    setLimit(15);
                    setDate(d);
                  }}
                >
                  {d ? longDay(d + "T12:00") : "Todas las fechas"}
                  {date === d && <Check size={15} />}
                </button>
              ))}
            </Menu>
            <Menu
              label={
                market === -1
                  ? "Mercados"
                  : markets[market] ||
                    filterMarkets.find(([k]) => k === market)?.[1]
              }
              active={market !== -1}
              icon={<ListFilter size={17} />}
            >
              {[
                ...["Mejor pronóstico", ...markets].map((label, i) => [
                  i - 1,
                  label,
                ]),
                ...filterMarkets,
              ].map(([i, v]) => (
                <button
                  key={i}
                  onClick={() => {
                    setLimit(15);
                    setMarket(i);
                  }}
                >
                  {v}
                  {market === i && <Check size={15} />}
                </button>
              ))}
            </Menu>
          </div>
        </div>
        {page === 1 && (
          <p className="muted">
            Ordenados por probabilidad en bloques de siete días. Elige un
            mercado para comparar los partidos.
          </p>
        )}
        <div className="chips">
          {["", ...Object.keys(comps)].map((id) => (
            <button
              key={id}
              className={league === id ? "selected" : ""}
              onClick={() => {
                setLeague(id);
                setDate("");
                setLimit(15);
              }}
            >
              {id ? (
                <>
                  <Logo id={id} size={22} />
                  <span className="chipText">
                    {comps[id]}
                    <Countdown
                      league
                      match={scheduled.find(
                        (m) => m.l === id && Date.parse(m.date) > Date.now(),
                      )}
                    />
                  </span>
                </>
              ) : (
                <>
                  <LayoutGrid size={16} />
                  Todas
                </>
              )}
            </button>
          ))}
        </div>
        {rows.length ? (
          <>
            <div className="card table">
              <div className="thead row">
                <span>Hora</span>
                <span>Partido</span>
                <div className="odds">
                  <span>1</span>
                  <span>X</span>
                  <span>2</span>
                </div>
                <span className="predictTitle">
                  Pronóstico <Calculator size={13} />
                </span>
              </div>
              {rows.slice(0, limit).map((m) => (
                <div className="entry" key={m.id}>
                  <div className="leagueicon" title={comps[m.l]}>
                    <Logo id={m.l} size={20} />
                  </div>
                  <FixtureRow {...{ m, page, saved, toggle, market }} />
                </div>
              ))}
            </div>
            {rows.length > limit && (
              <button className="more" onClick={() => setLimit(limit + 15)}>
                Ver más partidos <ChevronDown size={16} />
              </button>
            )}
          </>
        ) : (
          <div className="card empty">
            <Star size={30} />
            <h2>
              {page === 3 && !all.length
                ? "Aún no tienes favoritos"
                : "Sin partidos para mostrar"}
            </h2>
            <p>
              {page === 3 && !all.length
                ? "Marca una estrella para guardar tus próximos partidos en este dispositivo."
                : "Prueba con otra competición o fecha."}
            </p>
            <button
              className="primary"
              onClick={() => {
                reset();
                if (!all.length) go(0);
              }}
            >
              Ver todos los partidos
            </button>
          </div>
        )}
      </section>
    </>
  );
}
const outcome = (g, t) => {
  const n = (g.hg - g.ag) * (g.h === t ? 1 : -1);
  return n > 0 ? "V" : n === 0 ? "E" : "D";
};
function Form({ s }) {
  return (
    <div className="form">
      {s.form.map((g) => (
        <span
          className={outcome(g, s.team)}
          key={g.id}
          title={
            day(g.date) +
            " · " +
            teamName(g.h) +
            " " +
            g.hg +
            "–" +
            g.ag +
            " " +
            teamName(g.a)
          }
        >
          {outcome(g, s.team)}
        </span>
      ))}
    </div>
  );
}
function Club({ t }) {
  return (
    <h3 className="club">
      <Logo id={t} size={29} />
      {teamName(t)}
    </h3>
  );
}
const outdated = (m) =>
  !!m.live &&
  m.status === "in" &&
  Date.now() - Date.parse(m.live.checked) > 95000;
const active = (m) => m.status === "in" && m.live;
const canPredict = (m) =>
  m.status === "pre"
    ? Date.parse(m.date) > Date.now()
    : !!active(m) && m.live.available && !outdated(m);
const openMarket = (m, k) =>
  typeof k === "string" && !k.startsWith("player-")
    ? Boolean(options(m)[k])
    : !m.live ||
      !(
        ([3, 6].includes(k) && m.hg > 0 && m.ag > 0) ||
        ([4, 5].includes(k) && m.hg + m.ag >= 3)
      );
const shownPct = (m, v) =>
  v === 100 ? ">99%" : v === 0 ? "<1%" : pct(String(v).replace(".", ","));
function ranking(m, now) {
  if (!enough(m) || !canPredict(m)) return [];
  const groups = [
    ["Resultado final", [0, 1, 2]],
    ["Ambos equipos", [3, 6]],
    ["Goles totales", [4, 5]],
  ];
  const candidates = groups.flatMap(([group, options]) =>
    options
      .filter((k) => openMarket(m, k))
      .map((k) => ({ ...pick(m, k), group })),
  );
  if (active(m)) return liveRanking(m, candidates, now);
  const ranked = [];
  for (const option of candidates.sort((a, b) => b.prob - a.prob)) {
    if (ranked.some((p) => p.group === option.group)) continue;
    if (
      !compatible(
        m,
        [...ranked, option].map((p) => p.k),
      )
    )
      continue;
    ranked.push(option);
    if (ranked.length === 3) break;
  }
  return ranked;
}
function TopMarkets({ m }) {
  const now = useMarketClock();
  const top = ranking(m, now);
  if (!top.length && !active(m)) return null;
  const live = !!active(m);
  const priced = top.some((p) => p.price);
  return (
    <div className="ranking">
      <h2>
        <Zap size={21} />
        {m.live ? "Top de apuestas en vivo" : "Top de apuestas"}
      </h2>
      {live && (
        <div className="liveCriteria">
          <span>Probabilidad ≥ {minProbability}%</span>
          <span>Cuota ≥ {minPrice.toFixed(2).replace(".", ",")}</span>
        </div>
      )}
      <div className="rankList">
        {top.map((p, index) => {
          const delta =
            live && p.k < 7 ? p.prob - values(m.live.pre)[p.k] : null;
          const label = p.label
            .replace(/^Local\b/, () => short(m.h))
            .replace(/^Visitante\b/, () => short(m.a));
          const caption = p.group === "Hándicap" ? "Hándicap " + label : label;
          return (
            <MarketButton
              m={m}
              p={p}
              label={caption}
              className="rank"
              key={p.k}
            >
              <span className="place">{index + 1}</span>
              <div className="choice">
                <strong>{label}</strong>
                <small>
                  {p.group}
                  {p.price && (
                    <em className="priceEdge">
                      {p.edge < 0.1
                        ? "Menos de 0,1"
                        : "+" + p.edge.toFixed(1).replace(".", ",")}{" "}
                      pp sobre la probabilidad implícita
                    </em>
                  )}
                  {!p.price && delta != null && delta !== 0 && (
                    <em className={delta < 0 ? "minus" : ""}>
                      {" "}
                      · {delta > 0 ? "+" : ""}
                      {delta} pp vs. previa
                    </em>
                  )}
                </small>
              </div>
              <div className="rankValue">
                <strong className="rate">{shownPct(m, p.prob)}</strong>
                {live && (
                  <small className={p.price ? "livePrice" : ""}>
                    {p.price
                      ? "Cuota " + decimalQuote(p.price)
                      : "Teórica " + decimalQuote(theoreticalPrice(p.prob))}
                  </small>
                )}
              </div>
              <Calculator size={15} />
            </MarketButton>
          );
        })}
      </div>
      {!top.length ? (
        <p className="rankEmpty">
          Por ahora ningún mercado cumple ambos criterios. El top se actualizará
          con la próxima jugada.
        </p>
      ) : live ? (
        <small>
          {priced && (
            <>
              Cuotas de {m.offer.source} ·{" "}
              {fmt(m.offer.checked, {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
              .{" "}
            </>
          )}
          {top.some((p) => !p.price) &&
            "La cuota teórica es una referencia de Pulso. "}
          Toca una opción para revisar la cuota en el boleto.
        </small>
      ) : (
        <small>
          Toca una opción para calcular el cobro y la ganancia neta.
        </small>
      )}
    </div>
  );
}
function Face({ id, name, num }) {
  const [failed, fail] = state(false);
  return (
    <div className="face">
      {id && !failed ? (
        <img
          src={"/api/portrait/" + id}
          alt={name}
          onError={() => fail(true)}
        />
      ) : (
        <UserRound size={28} />
      )}
      <b>{num}</b>
    </div>
  );
}
function LiveBadge({ m }) {
  if (m.status === "post")
    return <span className="liveBadge ended">Final</span>;
  return (
    <span className={"liveBadge " + (outdated(m) ? "ended" : "")}>
      <i />
      {outdated(m) ? "Sin actualizar" : m.live?.label || "En juego"}
    </span>
  );
}
function LiveRail({ matches }) {
  if (!matches.length) return null;
  return (
    <section className="rail">
      <h2>
        <Radio size={20} />
        En vivo <small>{matches.length}</small>
      </h2>
      <div className="liveCards">
        {matches.map((m) => (
          <button key={m.id} className="liveCard card" onClick={() => open(m)}>
            <div className="spaced">
              <League id={m.l} size={16} />
              <LiveBadge m={m} />
            </div>
            {[m.h, m.a].map((t, i) => (
              <div className="liveTeam" key={t}>
                <Logo id={t} size={24} />
                {teamName(t)}
                <b>{m.live.score[i]}</b>
              </div>
            ))}
            <div className="spaced liveLink">
              Campo en vivo y pronósticos <ArrowRight size={15} />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
function MatchStats({ m }) {
  const labels = {
    possessionPct: "Posesión",
    totalShots: "Tiros",
    shotsOnTarget: "Tiros a puerta",
    wonCorners: "Córners",
    yellowCards: "Amarillas",
    redCards: "Rojas",
    foulsCommitted: "Faltas",
    saves: "Paradas",
    totalPasses: "Pases",
    offsides: "Fueras de juego",
  };
  const entries = Object.entries(labels).filter(([k]) =>
    m.live.stats.some((t) => t[k] != null),
  );
  return (
    <div className="card padded comparison liveStats">
      <div className="spaced">
        <h2>
          <ChartColumnIncreasing size={20} />
          Estadísticas del partido
        </h2>
        <LiveBadge m={m} />
      </div>
      <div className="spaced">
        {[m.h, m.a].map((t) => (
          <Club key={t} t={t} />
        ))}
      </div>
      {!entries.length && (
        <p>ESPN aún no ha publicado las estadísticas del encuentro.</p>
      )}
      {entries.map(([k, label]) => {
        const [a, b] = m.live.stats.map((s) => s[k]);
        const show = (n) =>
          n == null ? "—" : n + (k === "possessionPct" ? "%" : "");
        return (
          <div className="metric" key={k}>
            <div className="spaced">
              <b>{show(a)}</b>
              {label}
              <b>{show(b)}</b>
            </div>
            <div className="bar">
              {a != null && b != null && a + b > 0 && (
                <>
                  <div style={{ width: (100 * a) / (a + b) + "%" }} />
                  <div style={{ flex: 1 }} />
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
function LiveNote({ m }) {
  return (
    <p className="liveNote">
      {m.status === "post"
        ? "Marcador final. Los pronósticos del partido están cerrados."
        : outdated(m)
          ? "Se interrumpió la actualización. Las estimaciones están en pausa."
          : !m.live.available
            ? "Pronósticos en pausa. Solo se calculan con un minuto confirmado antes del 90′."
            : !enough(m)
              ? "Faltan partidos previos para calcular porcentajes."
              : null}
    </p>
  );
}
function LiveView({ m, help }) {
  return (
    <div className="columns inGame">
      <div className="matchColumn">
        <ActionPitch
          m={m}
          names={{ [m.h]: short(m.h), [m.a]: short(m.a) }}
          actions={m.live.actions}
          stale={outdated(m)}
        />
        <MatchStats m={m} />
      </div>
      <div>
        <section className="card padded">
          {canPredict(m) && enough(m) ? (
            <>
              <TopMarkets m={m} />
              <div className="remaining">
                <h3>Lo que queda del partido</h3>
                {[
                  "Al menos un gol más",
                  "Marca " + short(m.h),
                  "Marca " + short(m.a),
                ].map((name, i) => (
                  <MarketButton
                    key={name}
                    m={m}
                    p={{
                      k: [7, 9, 11][i],
                      label: name,
                      prob: [m.extra, m.homeMore, m.awayMore][i],
                    }}
                    className="spaced"
                  >
                    {name}
                    <b>{shownPct(m, [m.extra, m.homeMore, m.awayMore][i])}</b>
                  </MarketButton>
                ))}
              </div>
              <button className="textbtn" onClick={help}>
                <Info size={16} />
                Cómo se actualizan los porcentajes
              </button>
            </>
          ) : (
            <LiveNote m={m} />
          )}
        </section>
        {m.live.moments.length > 0 && (
          <section className="card padded gap incidents">
            <h2>
              <Clock3 size={19} />
              Momentos del partido
            </h2>
            {m.live.moments.map((evt, i) => (
              <div key={i}>
                <b>{evt.clock}</b>
                {evt.team && teams[evt.team] ? (
                  <Logo id={evt.team} size={21} />
                ) : (
                  <Shield size={19} />
                )}
                <span>{evt.name}</span>
                <small>{evt.label}</small>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

function Overview({ m, sides, help, more }) {
  if (!m.live && !canPredict(m))
    return (
      <div className="card padded">
        Esperando confirmación del marcador de ESPN.
      </div>
    );
  if (m.live && !canPredict(m))
    return (
      <div className="card padded">
        <LiveNote m={m} />
      </div>
    );

  if (!enough(m))
    return (
      <div className="card padded">
        Se requieren tres encuentros de cada equipo en esta competición para
        mostrar un pronóstico.
      </div>
    );
  const bars = [...m.p];
  const data = [3, 4, 5, 6];
  return (
    <div className="columns">
      <div className="card padded">
        <h2>
          <ChartNoAxesCombined />
          Resultado del partido
        </h2>
        <div className="quoteLegend">
          <Calculator size={14} />
          Selecciona un mercado para calcular
          {m.offer &&
          !m.live &&
          Date.now() - Date.parse(m.offer.checked) < 3600000
            ? " · Cuotas de " + m.offer.source
            : ""}
        </div>
        <div className="percentages">
          {["1 · Local", "X · Empate", "2 · Visitante"].map((label, i) => (
            <MarketButton key={label} m={m} p={pick(m, i)} showPrice>
              <small>{label}</small>
              <strong>{shownPct(m, bars[i])}</strong>
            </MarketButton>
          ))}
        </div>
        <div className="bar">
          {bars.map((p, i) => (
            <div key={i} style={{ width: p + "%" }} />
          ))}
        </div>
        <div className="metrics">
          {data.map((k) => (
            <MarketButton
              key={k}
              m={m}
              p={pick(m, k)}
              disabled={!openMarket(m, k)}
              showPrice
            >
              {markets[k]}
              <b>{openMarket(m, k) ? shownPct(m, values(m)[k]) : "Resuelto"}</b>
            </MarketButton>
          ))}
        </div>
        <button className="moreMarkets" onClick={more}>
          Hándicap y más mercados <ArrowRight size={15} />
        </button>
        <button className="textbtn" onClick={help}>
          <Info size={16} /> Cómo se calculan los porcentajes
        </button>
        {m.status === "pre" && <OddsComparison key={m.id} match={m} />}
      </div>
      <div className="card padded insight">
        <TopMarkets m={m} />
        {m.live ? (
          <p>
            Para el tiempo restante se estiman {m.goals[0].toFixed(2)} goles de{" "}
            {short(m.h)} y {m.goals[1].toFixed(2)} de {short(m.a)}. Los cambios
            se expresan en puntos porcentuales (pp) respecto a la previa.
          </p>
        ) : (
          <p>
            El modelo de goles y tiros estima {m.goals[0].toFixed(2)} goles para{" "}
            {teamName(m.h)} y {m.goals[1].toFixed(2)} para {teamName(m.a)}, con{" "}
            {m.samples[0]} y {m.samples[1]} partidos previos en {comps[m.l]},
            respectivamente.
          </p>
        )}
        <h3>Forma reciente</h3>
        {sides.map((s) => (
          <div key={s.team} className="formrow">
            <Club t={s.team} />
            <Form s={s} />
          </div>
        ))}
        <small>
          Del más reciente al más antiguo · V victoria, E empate, D derrota.
        </small>
      </div>
    </div>
  );
}
function Stats({ sides, h2h, m }) {
  const labels = {
    gf: "Goles a favor",
    ga: "Goles en contra",
    possessionPct: "Posesión (%)",
    totalShots: "Tiros",
    shotsOnTarget: "Tiros a puerta",
    wonCorners: "Córners",
    totalPasses: "Pases",
    saves: "Paradas",
    foulsCommitted: "Faltas",
    yellowCards: "Tarjetas amarillas",
  };
  return (
    <>
      {m.live && (
        <div className="statsNow">
          <MatchStats m={m} />
        </div>
      )}
      <div className="card padded comparison">
        <h2>
          <ChartColumnIncreasing />
          Promedios por partido
        </h2>
        <p>
          Últimos cinco partidos disponibles de cada club en esta competición.
        </p>
        <div className="spaced">
          {sides.map((s) => (
            <Club t={s.team} key={s.team} />
          ))}
        </div>
        {Object.entries(labels).map(([k, label]) => {
          const [a, b] = sides.map((s) => s.metrics[k]);
          return (
            <div key={k} className="metric">
              <div className="spaced">
                <b>{a ?? "—"}</b>
                {label}
                <b>{b ?? "—"}</b>
              </div>
              <div className="bar">
                <div style={{ width: ((100 * a) / (a + b) || 50) + "%" }} />
                <div style={{ flex: 1 }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="columns gap">
        {sides.map((s) => (
          <div className="card padded" key={s.team}>
            <Club t={s.team} />
            <Games games={s.form} />
          </div>
        ))}
      </div>
      <div className="card padded gap">
        <h2>Enfrentamientos directos</h2>
        <Games games={h2h} />
      </div>
    </>
  );
}
function Games({ games }) {
  const [replay, show] = state(null);
  return games.length ? (
    <>
      <small className="replayHint">
        <CirclePlay size={14} /> Pulsa un partido para ver las jugadas
      </small>
      {games.map((g) => (
        <button key={g.id} className="game historyGame" onClick={() => show(g)}>
          <small>{new Date(g.date).toLocaleDateString("es-ES")}</small>
          <span>{short(g.h)}</span>
          <b>
            {g.hg} – {g.ag}
          </b>
          <span>{short(g.a)}</span>
          <CirclePlay size={16} />
        </button>
      ))}
      {replay && (
        <Dialog close={() => show(null)}>
          <div className="replayDialog">
            <h2>
              {short(replay.h)} {replay.hg} – {replay.ag} {short(replay.a)}
            </h2>
            <p>
              {comps[replay.l]} ·{" "}
              {new Date(replay.date).toLocaleDateString("es-ES")} · Repetición
            </p>
            <Replay
              game={replay}
              names={{
                [replay.h]: short(replay.h),
                [replay.a]: short(replay.a),
              }}
            />
          </div>
        </Dialog>
      )}
    </>
  ) : (
    <p>Sin encuentros en el historial disponible.</p>
  );
}
// ESPN lists positions by role. formationPlace numbers are not spatial coordinates.
const roleOrder = {
  "4-2-3-1": "3124679508",
  "3-4-2-1": "2136457908",
  "3-4-3": "2136457980",
  "5-3-2": "4213568790",
  "4-4-2": "3124756890",
  "4-4-1-1": "3124756809",
  "3-5-2": "2137465890",
  "4-3-2-1": "3124657908",
  "4-1-3-2": "4125376890",
  "4-3-3": "3124657980",
  "3-1-4-2": "2134756890",
  "4-1-4-1": "4125386790",
  "5-4-1": "4213586790",
  "3-4-1-2": "2137458690",
  "4-5-1": "3124857690",
  "4-1-2-1-2": "4125378690",
  "3-5-1-1": "2137465809",
  "3-2-4-1": "2134569078",
  "4-2-2-2": "3124569078",
};
const statLabels = {
  totalGoals: "Goles",
  goalAssists: "Asistencias",
  totalShots: "Tiros",
  shotsOnTarget: "Tiros a puerta",
  offsides: "Fueras de juego",
  foulsCommitted: "Faltas cometidas",
  foulsSuffered: "Faltas recibidas",
  yellowCards: "Amarillas",
  redCards: "Rojas",
  ownGoals: "Autogoles",
  saves: "Paradas",
  shotsFaced: "Tiros recibidos",
  goalsConceded: "Goles encajados",
  subIns: "Entradas de suplente",
  appearances: "Apariciones",
};
function PlayerProfile({ profile, close }) {
  const {
    player: [id, name, num],
    side,
  } = profile;
  const games = side.recentPlayers?.[id] || [];
  const sum = (key) => games.reduce((n, g) => n + (g.stats[key] || 0), 0);
  return (
    <Dialog close={close}>
      <section className="profile">
        <div className="profileHeader">
          <Face name={name} num={num} id={side.faces?.[id]} />
          <div>
            <h2>{name}</h2>
            <Club t={side.team} />
          </div>
        </div>
        <div className="profileTotals">
          {[
            ["Partidos", games.length],
            ["Goles", sum("totalGoals")],
            ["Asistencias", sum("goalAssists")],
            ["Tiros", sum("totalShots")],
          ].map(([k, v]) => (
            <div key={k}>
              <b>{v}</b>
              <small>{k}</small>
            </div>
          ))}
        </div>
        <h3>Últimas cinco apariciones</h3>
        <p>Pulsa cada partido para ver el detalle · Temporada actual</p>
        {!games.length && <p>Sin apariciones registradas.</p>}
        {games.map((g) => {
          const home = g.team === g.home,
            opponent = home ? g.away : g.home;
          const [x, y] = home ? g.result : [...g.result].reverse();
          const stats = g.stats;
          return (
            <details className="appearance" key={g.id}>
              <summary>
                <Logo id={opponent} size={27} />
                <div className="opponent">
                  <b>
                    {short(opponent)} · {home ? "L" : "V"}
                  </b>
                  <small>
                    {day(g.date)} · {comps[g.competition]}
                  </small>
                </div>
                <div className="badges">
                  {stats.totalGoals > 0 && (
                    <span
                      title="Goles"
                      aria-label={stats.totalGoals + " goles"}
                    >
                      ⚽ {stats.totalGoals}
                    </span>
                  )}
                  {stats.goalAssists > 0 && (
                    <span
                      title="Asistencias"
                      aria-label={stats.goalAssists + " asistencias"}
                    >
                      👟 {stats.goalAssists}
                    </span>
                  )}
                </div>
                <span
                  className={
                    "resultTag " + (x > y ? "win" : x < y ? "loss" : "")
                  }
                >
                  {x}–{y}
                </span>
                <ChevronDown size={14} />
              </summary>
              <div className="roleInfo">
                {g.starter ? "Titular" : "Suplente"} ·{" "}
                {g.minutes == null
                  ? "Minutos sin confirmar"
                  : g.minutes === 0
                    ? "<1 min"
                    : g.minutes + " min"}{" "}
                {g.changes.length > 0 && " · Cambio " + g.changes.join(" / ")}
                {g.sentOff.length > 0 &&
                  " · Expulsión " + g.sentOff.join(" / ")}
              </div>
              <dl>
                {Object.entries(statLabels)
                  .filter(
                    ([k]) =>
                      stats[k] != null && (k !== "shotsFaced" || stats[k] > 0),
                  )
                  .map(([k, label]) => (
                    <div key={k}>
                      <dt>{label}</dt>
                      <dd>{stats[k]}</dd>
                    </div>
                  ))}
              </dl>
            </details>
          );
        })}
        <small className="profileKey">
          ⚽ Gol · 👟 Asistencia · L local · V visitante. El marcador muestra
          primero al equipo del jugador. Minutos estimados sin añadido, según
          sustituciones y expulsiones de ESPN.
        </small>
      </section>
    </Dialog>
  );
}
function ExtraMarkets({ m }) {
  const [group, change] = state("Hándicap");
  if (!canPredict(m) || !enough(m))
    return (
      <div className="card padded">
        Mercados en pausa o con datos insuficientes.
      </div>
    );
  const all = Object.values(options(m));
  const groups = [...new Set(["Hándicap", ...all.map((p) => p.group)])];
  const current = groups.includes(group) ? group : groups[0];
  const explanations = {
    Hándicap:
      "Suma la ventaja o desventaja al marcador final. Con −1,5 el equipo debe ganar por al menos dos goles. Con +1,5 puede perder por uno.",
    "Doble oportunidad":
      "Aciertas si se cumple cualquiera de los dos resultados elegidos.",
    "Marcador exacto":
      "Los doce marcadores con mayor probabilidad. El equipo local aparece primero.",
    "Goles totales":
      "Goles entre los dos equipos. Más de 3,5 requiere al menos cuatro.",
    "Goles por equipo": "Solo cuentan los goles del equipo elegido.",
    "Portería a cero": "El equipo seleccionado termina sin encajar goles.",
    "Par o impar":
      "Se suman los goles de los dos equipos. El cero cuenta como par.",
  };
  return (
    <div className="card padded expandedMarkets">
      <div className="spaced">
        <h2>
          <ListFilter /> Mercados del partido
        </h2>
        <small>90 min</small>
      </div>
      <div className="marketTabs">
        {groups.map((g) => (
          <button
            className={g === current ? "chosen" : ""}
            key={g}
            aria-pressed={g === current}
            onClick={() => change(g)}
          >
            {g}
          </button>
        ))}
      </div>
      <p>{explanations[current]}</p>
      <div className="spaced marketClubs">
        <Club t={m.h} />
        <Club t={m.a} />
      </div>
      <div
        className={"catalog " + (current === "Marcador exacto" ? "exact" : "")}
      >
        {all
          .filter((p) => p.group === current)
          .map((p) => (
            <MarketButton key={p.k} m={m} p={p} showPrice>
              <span>{p.label}</span>
              <b>{shownPct(m, p.prob)}</b>
            </MarketButton>
          ))}
      </div>
      <small>
        El porcentaje es una estimación de Pulso. El icono de calculadora indica
        que puedes introducir tu cuota.
      </small>
    </div>
  );
}

function Lineups({ sides }) {
  const [profile, selectPlayer] = state(null);
  return (
    <>
      {profile && (
        <PlayerProfile profile={profile} close={() => selectPlayer(null)} />
      )}
      <p className="playerHint">
        <UserRound size={15} /> Pulsa un jugador para ver sus últimos cinco
        partidos.
      </p>

      <div className="columns">
        {sides.map((s) => {
          const { lineup: l, confirmed, reference: r } = s;
          const roster = (l?.players || []).filter((p) => p[3]);
          const order = roleOrder[l?.shape];
          const players =
            order && roster.length === 11
              ? [
                  roster[0],
                  ...Array.from(order, (n) => roster[Number(n) || 10]),
                ]
              : roster;
          const lines = [1, ...(l?.shape || "").split("-").map(Number)];
          const valid =
            players.length === 11 && lines.reduce((a, b) => a + b) === 11;
          let start = 0;
          return (
            <div key={s.team} className="card padded">
              <div className="spaced">
                <Club t={s.team} />
                <b className="green">{l?.shape}</b>
              </div>
              {!l ? (
                <p>Alineación pendiente de publicación.</p>
              ) : (
                <>
                  <p>
                    {confirmed ? (
                      "Once publicado por ESPN"
                    ) : (
                      <>
                        Último once, {day(r.date)} ante{" "}
                        {short(r.h === s.team ? r.a : r.h)}.{" "}
                        <b>Sin confirmar para este partido.</b>
                      </>
                    )}
                  </p>
                  {valid ? (
                    <div className="pitch">
                      {lines.map((n, i) => (
                        <div className="line" key={i}>
                          {players
                            .slice(start, (start += n))
                            .map(([id, name, num]) => (
                              <button
                                className="player"
                                title={name}
                                key={id}
                                aria-label={"Estadísticas de " + name}
                                onClick={() =>
                                  selectPlayer({
                                    player: [id, name, num],
                                    side: s,
                                  })
                                }
                              >
                                <Face
                                  key={s.faces?.[id] || id}
                                  id={s.faces?.[id]}
                                  name={name}
                                  num={num}
                                />
                                <span>{name.split(" ").slice(-1)}</span>
                              </button>
                            ))}
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <details className="squad" open={!valid}>
                    <summary>
                      Nombres completos <ChevronDown size={16} />
                    </summary>
                    {players.map((p) => (
                      <button
                        key={p[0]}
                        onClick={() => selectPlayer({ player: p, side: s })}
                      >
                        {p[2]} · {p[1]}
                      </button>
                    ))}
                  </details>
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
function Scorers({ sides, m }) {
  return (
    <>
      <div className="columns">
        {sides.map((s) => (
          <div className="card padded" key={s.team}>
            <Club t={s.team} />
            <p>
              {comps[m.l]} · {s.coverage} partidos del equipo con ficha{" "}
              {m.live && " · Datos previos al encuentro"}
            </p>
            <div className="scorers">
              <div>
                <span>Jugador</span>
                <span>PJ</span>
                <span>Goles</span>
                <span>Últ. 5</span>
                <span>Tiros</span>
                <span>Marca</span>
              </div>
              {s.players.map((p) => (
                <div key={p.name}>
                  <strong>{p.name}</strong>
                  <span>{p.games}</span>
                  <b>{p.goals}</b>
                  <span>{p.recent}</span>
                  <span>{p.shots}</span>
                  <b className="green">
                    {p.chance != null && enough(m) ? (
                      m.live ? (
                        pct(p.chance)
                      ) : (
                        <MarketButton
                          m={m}
                          p={{
                            k:
                              "player-" +
                              (s.team === m.h ? "home:" : "away:") +
                              p.name,
                            label: "Marca " + p.name + " si juega",
                            prob: p.chance,
                          }}
                        >
                          {pct(p.chance)}
                        </MarketButton>
                      )
                    ) : (
                      "—"
                    )}
                  </b>
                </div>
              ))}
            </div>
            {!s.players.length && <p>Sin datos individuales disponibles.</p>}
          </div>
        ))}
      </div>
      <div className="card padded gap">
        <h3>Probabilidad de marcar si juega {m.live && " · Previa"}</h3>
        {m.live && (
          <p>
            Las estimaciones de jugadores se calcularon antes del inicio. No
            reflejan goles ni cambios de este partido.
          </p>
        )}
        <p>
          «Últ. 5» cuenta goles en los últimos cinco partidos del equipo.
          «Marca» estima al menos un gol si participa. Usamos goles por
          aparición, suavizados con cuatro apariciones a 0,12 goles cada una, y
          ajustamos por los goles previstos para el equipo. No considera
          minutos, lesiones ni titularidad. El guion indica menos de tres
          apariciones, ausencia en los tres últimos encuentros o datos
          insuficientes.
        </p>
      </div>
    </>
  );
}
const shapeRows = (s) =>
  Object.entries(s.shapes)
    .map(([shape, [w, d, l, f, a]]) => ({
      shape,
      w,
      d,
      l,
      f,
      a,
      n: w + d + l,
      pts: (3 * w + d) / (w + d + l),
    }))
    .sort((a, b) => b.n - a.n);
function Coaches({ sides }) {
  const main = sides.map((s) => shapeRows(s)[0]);
  const best = main[0]?.pts > main[1]?.pts ? 0 : 1;
  return (
    <>
      <div className="columns">
        {sides.map((s) => {
          const c = s.coach,
            r = c?.record;
          return (
            <div key={s.team} className="card padded coach">
              <Club t={s.team} />
              <h2>{c?.name || "Técnico sin confirmar"}</h2>
              <p>
                {c && c.source !== "Plantilla" ? c.source + " · " : ""}
                {r
                  ? comps[
                      {
                        47: "eng.1",
                        87: "esp.1",
                        54: "ger.1",
                        55: "ita.1",
                        42: "uefa.champions",
                      }[r.leagueId]
                    ] +
                    " " +
                    r.season +
                    " · " +
                    r.win +
                    " V · " +
                    r.draw +
                    " E · " +
                    r.loss +
                    " D"
                  : "Sin balance individual en estas ligas"}
              </p>
              <h3>Sistemas del equipo</h3>
              <div className="scorers tactics">
                <div>
                  <span>Formación</span>
                  <span>PJ</span>
                  <span>V</span>
                  <span>E</span>
                  <span>D</span>
                  <span>Pts/PJ</span>
                </div>
                {shapeRows(s).map((v) => (
                  <div key={v.shape}>
                    <b>{v.shape}</b>
                    <span>{v.n}</span>
                    <span>{v.w}</span>
                    <span>{v.d}</span>
                    <span>{v.l}</span>
                    <b className="green">{v.pts.toFixed(2)}</b>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="card padded gap">
        <h2>
          <ClipboardList />
          Comparación táctica
        </h2>
        {main.every((v) => v?.n >= 3) ? (
          <p>
            {main
              .map(
                (v, i) =>
                  teamName(sides[i].team) +
                  " ha usado el " +
                  v.shape +
                  " en " +
                  v.n +
                  " partidos, con " +
                  v.f +
                  " goles a favor y " +
                  v.a +
                  " en contra. ",
              )
              .join("")}
            {main[0].pts === main[1].pts
              ? "Los dos sistemas más usados tienen el mismo promedio de puntos."
              : teamName(sides[best].team) +
                " obtiene más puntos por partido con su sistema habitual (" +
                main[best].pts.toFixed(2) +
                " frente a " +
                main[1 - best].pts.toFixed(2) +
                ")."}{" "}
          </p>
        ) : (
          <p>Faltan partidos para comparar ambos sistemas habituales.</p>
        )}
        <p>
          Las formaciones corresponden al club en esta competición, incluso si
          cambió de entrenador. El balance individual indica la liga que
          registra FotMob. V, E y D representan victorias, empates y derrotas.
          Los resultados dependen también de los rivales y de los jugadores
          disponibles. No prueban la superioridad de una táctica.
        </p>
      </div>
    </>
  );
}
const sections = [
  "Pronósticos",
  "Alineaciones",
  "Estadísticas",
  "Goleadores",
  "Entrenadores",
  "Mercados",
];
const contents = [Overview, Lineups, Stats, Scorers, Coaches, ExtraMarkets];
function Detail({ m, back, help, ...props }) {
  const [tab, set] = state(m.live ? -1 : 0),
    [details, load] = state(),
    [err, error] = state(false);
  effect(() => {
    let stale = false;
    async function update() {
      try {
        let r = await fetch("/api/fixtures/" + m.id);
        if (!r.ok) throw Error();
        let d = await r.json();
        if (!stale) {
          load(d);
          error(false);
        }
      } catch {
        if (!stale) error(true);
      }
    }
    update();
    let timer = setInterval(update, m.live ? 45000 : 90000);
    return () => {
      stale = true;
      clearInterval(timer);
    };
  }, [m.id, m.status]);
  const wasLive = ref(!!m.live);
  effect(() => {
    if (!wasLive.current && m.live && tab === 0) set(-1);
    if (!m.live && tab === -1) set(0);
    wasLive.current = !!m.live;
  }, [!!m.live]);
  const Content = tab === -1 && m.live ? LiveView : contents[Math.max(0, tab)];
  return (
    <section className="detail">
      <div className="spaced back">
        <button onClick={back}>
          <ArrowLeft size={18} />
          Volver
        </button>
        <Mark m={m} {...props} />
      </div>
      <div className="hero smallhero">
        <League id={m.l} size={21} />
        <div className="versus">
          <div className="crest">
            <Logo id={m.h} size={76} />
            <strong>{teamName(m.h)}</strong>
          </div>
          <div className="kick">
            {m.live ? (
              <>
                <b className="score">{m.live.score.join(" – ")}</b>
                <LiveBadge m={m} />
              </>
            ) : (
              <>
                <b>{time(m)}</b>
                <span>{longDay(m.date)}</span>
                <Countdown match={m} />
              </>
            )}
          </div>
          <div className="crest">
            <Logo id={m.a} size={76} />
            <strong>{teamName(m.a)}</strong>
          </div>
        </div>
        {m.stadium && (
          <span className="stadium">
            <MapPin size={14} />
            {m.stadium}
          </span>
        )}
      </div>
      {m.live && (
        <div className="freshness" aria-live="polite">
          {outdated(m)
            ? "Sin conexión al directo · Último dato"
            : "ESPN · Última consulta"}{" "}
          {new Date(m.live.checked).toLocaleTimeString("es-ES")}{" "}
          {m.status === "in" ? " · Puede haber retrasos" : ""}
        </div>
      )}
      <div className="subnav">
        {m.live && (
          <button
            className={tab === -1 ? "current" : ""}
            onClick={() => set(-1)}
          >
            <Radio size={16} />
            {m.status === "post" ? "Resumen" : "En vivo"}
          </button>
        )}
        {sections.map((v, i) => (
          <button
            key={v}
            className={tab === i ? "current" : ""}
            onClick={(ev) => {
              set(i);
              ev.currentTarget.scrollIntoView({
                block: "nearest",
                inline: "nearest",
              });
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {err && !details && tab !== -1 ? (
        <div className="card padded">
          No se pudo actualizar la ficha.{" "}
          <button className="textbtn" onClick={() => location.reload()}>
            Reintentar
          </button>
        </div>
      ) : details || tab === -1 ? (
        <Content {...details} m={m} help={help} more={() => set(5)} />
      ) : (
        <p>Consultando la ficha…</p>
      )}
    </section>
  );
}
const dailyHash = "#combinadas";
const matchHash = () => (location.hash === dailyHash ? "" : location.hash);
function App() {
  const [data, load] = state(),
    [err, error] = state(false),
    [page, setPage] = state(location.hash === dailyHash ? 2 : 0),
    [modal, setModal] = state(""),
    [route, setRoute] = state(matchHash),
    [saved, save] = state(() => {
      try {
        return JSON.parse(localStorage.pulso || "[]");
      } catch {
        return [];
      }
    });
  const scroll = ref(0),
    fromList = ref(false);
  effect(() => {
    let alive = true,
      fetching = false;
    async function update() {
      if (fetching) return;
      fetching = true;
      try {
        let r = await fetch("/api/fixtures", {
          signal: AbortSignal.timeout(15000),
        });
        if (!r.ok) throw Error();
        let d = await r.json();
        if (alive) {
          teams = d.teams;
          load(d);
          error(false);
        }
      } catch {
        if (alive) {
          error(true);
          load((last) => (last ? { ...last } : last));
        }
      } finally {
        fetching = false;
      }
    }
    update();
    const timer = setInterval(update, 12000);
    window.addEventListener("focus", update);
    function keys(e) {
      if (
        e.key === "/" &&
        !e.target.closest("input, textarea, select, [contenteditable]") &&
        !document.querySelector("dialog")
      ) {
        e.preventDefault();
        setModal("search");
      }
    }
    function change() {
      if (location.hash === dailyHash) setPage(2);
      else if (!location.hash) setPage((p) => (p === 2 ? 0 : p));
      if (matchHash() && !document.querySelector(".detail")) {
        scroll.current = window.scrollY;
        fromList.current = true;
      }
      setRoute(matchHash());
      requestAnimationFrame(() =>
        window.scrollTo(0, matchHash() ? 0 : scroll.current),
      );
    }
    window.addEventListener("hashchange", change);
    window.addEventListener("keydown", keys);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("hashchange", change);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  const go = (i) => {
    const hash = i === 2 ? dailyHash : "";
    if (location.hash !== hash)
      history.pushState(null, "", location.pathname + location.search + hash);
    setRoute("");
    setPage(i);
    window.scrollTo(0, 0);
  };
  const close = () => setModal("");
  const help = () => setModal("help");
  const toggle = (id) => {
    const next = saved.includes(id)
      ? saved.filter((k) => k !== id)
      : [...saved, id];
    save(next);
    try {
      localStorage.pulso = JSON.stringify(next);
    } catch {}
  };
  const props = { saved, toggle, go, page, help };
  if (!data)
    return (
      <main className="wrap loading">
        {err ? (
          <button onClick={() => location.reload()}>
            No se pudo cargar la agenda. Reintentar
          </button>
        ) : (
          "Cargando partidos…"
        )}
      </main>
    );
  const events = data.events.filter(
    (m) =>
      active(m) ||
      (m.status === "pre" && Date.parse(m.date) > Date.now() - 600000),
  );
  const current = data.events.find((m) => route === "#partido/" + m.id);
  return (
    <MarketTools
      page={page}
      route={route}
      events={data.events}
      describe={full}
      values={values}
      canPredict={canPredict}
      openMarket={openMarket}
      renderConsultation={(ticket) => (
        <Consultation
          {...ticket}
          events={data.events}
          teams={data.teams}
          route={route}
          describe={full}
          values={values}
          canPredict={canPredict}
          openMarket={openMarket}
        />
      )}
    >
      <Header {...props} search={() => setModal("search")} />
      <main className="wrap">
        {(err || Date.now() - Date.parse(data.updated) > 3 * 3600000) && (
          <p className="warning">
            La agenda puede estar desactualizada. Última consulta el{" "}
            {new Date(data.updated).toLocaleString("es-ES")}.
          </p>
        )}
        <div hidden={!!route}>
          {page === 2 ? (
            <Daily events={events} />
          ) : (
            <Board key={page} {...props} events={events} />
          )}
        </div>
        {route &&
          (current ? (
            <Detail
              key={current.id}
              m={current}
              {...props}
              back={() => {
                if (fromList.current) {
                  history.pushState(
                    null,
                    "",
                    location.pathname +
                      location.search +
                      (page === 2 ? dailyHash : ""),
                  );
                  setRoute("");
                  requestAnimationFrame(() =>
                    window.scrollTo(0, scroll.current),
                  );
                } else go(page);
              }}
            />
          ) : (
            <div className="archivedGame">
              {/^#partido\/\d+$/.test(route) ? (
                <Replay
                  key={route}
                  game={{ id: route.split("/")[1] }}
                  clubName={short}
                />
              ) : (
                <p>Este partido ya no está en la agenda.</p>
              )}
              <button className="primary" onClick={() => go(0)}>
                Ver próximos partidos
              </button>
            </div>
          ))}
        <footer>
          <span>Datos de ESPN y FotMob · Horarios locales · +18</span>
          <button onClick={help}>
            <Info size={15} />
            Probabilidades estimadas, sin garantía de acierto
          </button>
        </footer>
      </main>
      {modal === "help" && <About close={close} data={data} />}
      {modal === "search" && <SearchBox events={events} close={close} />}
    </MarketTools>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
