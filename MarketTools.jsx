import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
} from "react";
import { Clock3, Calculator, X, RotateCcw } from "lucide-react";
import { remaining, calculate } from "./calculation";

const Select = createContext(null);
const Clock = createContext(0);
const dec = (n) =>
  n.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const display = (n) => (n == null ? "—" : dec(n));

export function Countdown({ match: m, league = false }) {
  const now = useContext(Clock);
  if (!m || m.status !== "pre" || (!m.timeValid && !league)) return null;
  const text = m.timeValid ? remaining(m.date, now) : "Por definir";
  return (
    <time
      dateTime={m.date}
      className="countdown"
      title={
        (league ? "Próximo partido · " : "") +
        new Date(m.date).toLocaleString("es-ES")
      }
    >
      <Clock3 size={12} />
      {text}
    </time>
  );
}

function getQuote(m, k, now) {
  const offer = m.offer;
  if (
    m.status !== "pre" ||
    !offer ||
    !Number.isFinite(Date.parse(offer.checked)) ||
    Date.parse(m.date) <= now ||
    now - Date.parse(offer.checked) > 3600000
  )
    return null;
  return offer.prices[k] || null;
}

export function MarketButton({
  m,
  p,
  label,
  children,
  className = "",
  showPrice = false,
  disabled = false,
}) {
  const choose = useContext(Select);
  const now = useContext(Clock);
  const price = getQuote(m, p.k, now);
  const caption = label || p.label;
  const locked =
    disabled ||
    m.status === "post" ||
    (m.status === "pre" && Date.parse(m.date) <= now);
  const title =
    "Calcular · " +
    caption +
    (price ? " · Cuota " + dec(price) : " · Introducir cuota");
  return (
    <button
      type="button"
      className={"marketBtn " + className}
      disabled={locked}
      title={locked ? undefined : title}
      aria-label={locked ? undefined : title + " · " + p.prob + "%"}
      onClick={(ev) => {
        ev.stopPropagation();
        choose({
          id: m.id,
          status: m.status,
          score: m.live?.score.join("-"),
          name: caption,
          k: p.k,
          probability: p.prob,
          trigger: ev.currentTarget,
        });
      }}
    >
      {children}
      {showPrice && !locked && (
        <span className="quoted">
          {price ? dec(price) : <Calculator size={14} />}
        </span>
      )}
    </button>
  );
}

export function MarketTools({
  page,
  route,
  events,
  describe,
  values,
  canPredict,
  openMarket,
  children,
}) {
  const [selection, select] = useState(null);
  const [stake, setStake] = useState("");
  useEffect(() => select(null), [page, route]);
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const update = () => tick(Date.now());
    const timer = setInterval(update, 5000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  const match = selection && events.find((m) => m.id === selection.id);
  const close = () => {
    selection.trigger?.focus({ preventScroll: true });
    select(null);
  };
  return (
    <Clock.Provider value={now}>
      <Select.Provider value={select}>
        {children}
        {match && (
          <Ticket
            key={[
              match.id,
              selection.k,
              selection.status,
              selection.score,
            ].join("/")}
            {...{
              selection,
              match,
              close,
              stake,
              setStake,
              now,
              describe,
              values,
              canPredict,
              openMarket,
            }}
          />
        )}
      </Select.Provider>
    </Clock.Provider>
  );
}

function Ticket({
  selection: s,
  match: m,
  close,
  stake,
  setStake,
  now,
  describe,
  values,
  canPredict,
  openMarket,
}) {
  const [manual, setManual] = useState(null);
  const [model, setModel] = useState(false);
  const panel = useRef(null);
  useEffect(() => {
    panel.current.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const handler = (e) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        close();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [close]);
  const valid =
    m.status === s.status &&
    canPredict(m) &&
    openMarket(m, s.k) &&
    (!m.live || m.live.score.join("-") === s.score);
  const prob =
    typeof s.k === "number"
      ? [
          ...values(m),
          m.extra,
          100 - m.extra,
          m.homeMore,
          100 - m.homeMore,
          m.awayMore,
          100 - m.awayMore,
        ][s.k]
      : s.probability;
  const fair = prob > 0 && prob < 100 ? 100 / prob : null;
  const quote = getQuote(m, s.k, now);
  const input = manual ?? (model && fair ? dec(fair) : quote ? dec(quote) : "");
  const { priceOK, stakeOK, payout, profit, implied } = calculate(stake, input);
  const restore = () => {
    setManual(null);
    setModel(false);
  };
  const timed =
    m.offer &&
    new Date(m.offer.checked).toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    });
  return (
    <aside
      tabIndex={-1}
      ref={panel}
      className="ticket"
      role="dialog"
      aria-label="Calculadora de apuestas"
    >
      <div className="spaced">
        <h2>
          <Calculator size={19} />
          Calculadora de cuota
        </h2>
        <button
          className="square"
          aria-label="Cerrar calculadora"
          onClick={close}
        >
          <X size={17} />
        </button>
      </div>
      <div className="pickSummary">
        <small>
          {describe(m)}
          {m.live ? " · " + m.live.label : ""}
        </small>
        <div className="spaced">
          <strong>{s.name}</strong>
          {valid && (
            <b className="green">
              {prob === 100 ? ">99" : prob === 0 ? "<1" : prob}%
            </b>
          )}
        </div>
      </div>
      {!valid ? (
        <p>
          El estado del partido ha cambiado. Selecciona una opción actualizada.
        </p>
      ) : (
        <>
          <div className="ticketInputs">
            <label>
              Importe
              <input
                placeholder="0,00"
                inputMode="decimal"
                autoComplete="off"
                maxLength={11}
                value={stake}
                onChange={(e) => setStake(e.target.value)}
              />
            </label>
            <label>
              Cuota decimal
              <input
                placeholder="Ej. 1,85"
                inputMode="decimal"
                autoComplete="off"
                maxLength={10}
                value={input}
                onChange={(e) => {
                  setManual(e.target.value);
                  setModel(false);
                }}
              />
            </label>
          </div>
          <div className="quoteInfo">
            {manual !== null
              ? "Cuota manual"
              : model
                ? "Simulación con cuota teórica"
                : quote
                  ? m.offer.source + " vía ESPN · Consulta " + timed
                  : "Sin cuota publicada. Ingresa la de tu casa."}
            {(manual !== null || model) && (
              <button
                onClick={restore}
                title="Restablecer cuota"
                aria-label="Restablecer cuota"
              >
                <RotateCcw size={14} />
              </button>
            )}
          </div>
          {((input && !priceOK) || (stake && !stakeOK)) && (
            <div className="invalid">
              {input && !priceOK
                ? "Cuota mayor que 1, hasta 100.000 y tres decimales."
                : "Importe positivo de hasta 10 millones y dos decimales."}
            </div>
          )}
          <div className="ticketStats">
            <div className="spaced">
              Probabilidad implícita
              <b>{implied == null ? "—" : dec(implied) + "%"}</b>
            </div>
            <div className="spaced">
              Cuota teórica de Pulso
              {fair ? (
                <button
                  onClick={() => {
                    setManual(null);
                    setModel(true);
                  }}
                >
                  Usar {dec(fair)}
                </button>
              ) : (
                "—"
              )}
            </div>
          </div>
          <div className="returns" aria-live="polite">
            <div className="spaced">
              Cobro si aciertas<b>{display(payout)}</b>
            </div>
            <div className="spaced">
              Ganancia neta<b>{display(profit)}</b>
            </div>
          </div>
          <small>
            El cobro incluye tu importe. Si fallas, pierdes lo apostado. Solo
            simulación.
          </small>
        </>
      )}
    </aside>
  );
}
