import { localDay } from "./daily";
import { compatible, options } from "./options";
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
} from "react";
import {
  Clock3,
  Calculator,
  Layers,
  CircleDot,
  Banknote,
  ChartNoAxesCombined,
  X,
  RotateCcw,
  Ticket,
  ChevronDown,
  ChevronUp,
  Trash2,
  Plus,
  Info,
} from "lucide-react";
import { remaining, calculate, combined, readNumber } from "./calculation";

const legKey = (id, k) => JSON.stringify([id, k]);
const Select = createContext(null);
const Clock = createContext(0);
const dec = (n) =>
  n.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const decimalQuote = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("es-ES", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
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

export function getQuote(m, k, now) {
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

export function useMarketClock() {
  return useContext(Clock);
}

export const theoreticalPrice = (prob) => Math.round(100000 / prob) / 1000;

export function ComboButton({ legs, day, simulate }) {
  const { selected, loadCombo } = useContext(Select);
  const same =
    legs.length === selected.size &&
    legs.every(({ m, k }) => selected.has(legKey(m.id, k)));
  const [confirm, setConfirm] = useState(false);
  const replace = selected.size > 0 && !same;
  const selectionKey = JSON.stringify([...selected]);
  useEffect(() => setConfirm(false), [selectionKey]);
  if (replace && confirm)
    return (
      <div className="replaceCombo">
        <span>¿Reemplazar las selecciones actuales?</span>
        <div>
          <button onClick={() => setConfirm(false)}>Cancelar</button>
          <button
            onClick={() => {
              setConfirm(false);
              loadCombo(legs, day, simulate);
            }}
          >
            Reemplazar
          </button>
        </div>
      </div>
    );
  return (
    <button
      className="loadCombo"
      onClick={() =>
        replace ? setConfirm(true) : loadCombo(legs, day, simulate)
      }
    >
      <Ticket size={17} />
      {same
        ? "Ver en mi boleto"
        : replace
          ? "Cambiar combinada"
          : "Cargar en mi boleto"}
    </button>
  );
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
  const { choose, selected } = useContext(Select);
  const on = selected.has(legKey(m.id, p.k));
  const now = useContext(Clock);
  const price = getQuote(m, p.k, now);
  const caption = label || p.label;
  const locked =
    disabled ||
    m.status === "post" ||
    (m.status === "pre" && Date.parse(m.date) <= now);
  const title =
    (on ? "Quitar · " : "Añadir al boleto · ") +
    caption +
    (price ? " · Cuota " + dec(price) : " · Introducir cuota");
  return (
    <button
      type="button"
      aria-pressed={on}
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
  const [items, setItems] = useState([]);
  const [stake, setStake] = useState("");
  const [groupPrices, setGroupPrices] = useState({});
  const [mode, setMode] = useState("auto");
  const [expanded, setExpanded] = useState(false);
  const [now, tick] = useState(Date.now);
  const listRef = useRef(null);
  useEffect(() => {
    const update = () => tick(Date.now());
    const timer = setInterval(update, 5000);
    window.addEventListener("focus", update);
    const escape = (e) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        setExpanded(false);
    };
    document.addEventListener("keydown", escape);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  useEffect(() => setExpanded(false), [page, route]);
  const selected = new Set(items.map((i) => i.key));
  const multi = mode === "combo" || (mode === "auto" && items.length > 1);
  function resetJoint(id) {
    setGroupPrices((old) => {
      const next = { ...old };
      delete next[id];
      return next;
    });
  }
  function remove(key) {
    setItems((old) => old.filter((i) => i.key !== key));
    resetJoint(items.find((i) => i.key === key)?.id);
    if (items.length <= 2) setMode("auto");
  }
  function choose(s) {
    const key = legKey(s.id, s.k);
    const previous = items.find((i) => i.key === key);
    if (
      previous &&
      s.status === previous.status &&
      s.score === previous.score
    ) {
      if (expanded) remove(key);
      else setExpanded(true);
      return;
    }
    const match = events.find((x) => x.id === s.id);
    setItems((old) => [
      { ...s, key, fixture: describe(match) },
      ...old.filter((i) => i.key !== key),
    ]);
    resetJoint(s.id);
    setExpanded(true);
    if (listRef.current) listRef.current.scrollTop = 0;
  }
  function loadCombo(picks, day, simulate) {
    const stamp = Date.now();
    if (
      picks.some(
        ({ m }) =>
          Date.parse(m.date) <= stamp ||
          localDay(m.date) !== day ||
          !canPredict(m),
      )
    ) {
      tick(stamp);
      return;
    }
    const next = picks.map(({ m, k, label, prob }) => ({
      id: m.id,
      key: legKey(m.id, k),
      status: m.status,
      k,
      name: label,
      probability: prob,
      fixture: describe(m),
      model: simulate,
    }));
    if (
      items.length !== next.length ||
      !next.every((i) => selected.has(i.key))
    ) {
      setItems(next);
      setGroupPrices({});
    }
    setMode("combo");
    setExpanded(true);
    if (listRef.current) listRef.current.scrollTop = 0;
  }
  function update(key, patch) {
    setItems((old) => old.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }
  const legs = items.map((item) => {
    const m = events.find((x) => x.id === item.id);
    const { k, status, score } = item;
    const valid =
      !!m &&
      m.status === status &&
      canPredict(m) &&
      openMarket(m, k) &&
      (!m.live || m.live.score.join("-") === score);
    const prob = !valid
      ? null
      : typeof k === "number"
        ? [
            ...values(m),
            m.extra,
            100 - m.extra,
            m.homeMore,
            100 - m.homeMore,
            m.awayMore,
            100 - m.awayMore,
          ][k]
        : k.startsWith("player-")
          ? item.probability
          : options(m)[k]?.prob;
    const fair =
      prob > 0 && prob < 100 ? decimalQuote(theoreticalPrice(prob)) : null;
    const quote = valid ? getQuote(m, k, now) : null;
    const input =
      item.manual ?? (item.model ? fair || "" : quote ? dec(quote) : "");
    const source =
      item.manual != null
        ? "Manual"
        : item.model
          ? "Teórica"
          : quote
            ? m.offer.source +
              " · " +
              new Date(m.offer.checked).toLocaleTimeString("es-ES", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "Sin cuota";
    return {
      ...item,
      m,
      prob,
      valid,
      fair,
      input,
      source,
      calc: calculate(stake, input),
    };
  });
  const groups = Array.from(new Set(legs.map((i) => i.id))).map((id) => {
    const members = legs.filter((i) => i.id === id);
    const joint = multi && members.length > 1;
    const keys = members.map((i) => i.k);
    const valid = members.every((i) => i.valid);
    const conflict = valid && joint && !compatible(members[0].m, keys);
    const price = joint ? groupPrices[id] || "" : members[0].input;
    return { id, members, joint, conflict, valid, price };
  });
  const prices = multi ? groups.map((g) => g.price) : legs.map((l) => l.input);
  const ok = groups.every((g) => g.valid && !g.conflict);
  const stakeOK = calculate(stake, "2").stakeOK;
  const stakeTotal = stakeOK
    ? (Math.round(readNumber(stake) * 100) * (multi ? 1 : legs.length)) / 100
    : null;
  const result =
    ok && (multi || legs.length === 1) ? combined(stake, prices) : {};
  const ready = ok && prices.every((p) => calculate(stake, p).priceOK);
  const payout = multi
    ? result.payout
    : ready && stakeOK
      ? legs.reduce((a, l) => a + l.calc.payout, 0)
      : null;
  const profit = multi
    ? result.profit
    : payout != null
      ? payout - stakeTotal
      : null;
  const estimated =
    ok &&
    (multi || legs.length === 1) &&
    legs.length === groups.length &&
    legs.every((l) => l.prob > 0 && l.prob < 100)
      ? legs.reduce((p, l) => (p * l.prob) / 100, 100)
      : null;
  const clear = () => {
    setItems([]);
    setMode("auto");
    setGroupPrices({});
    setStake("");
  };
  const totalLabel = multi
    ? "Cuota combinada"
    : items.length === 1
      ? "Cuota decimal"
      : "Importe total";
  const totalValue =
    multi || items.length === 1
      ? decimalQuote(result.price)
      : display(stakeTotal);
  const unavailable = groups.some((g) => !g.valid || g.conflict);
  return (
    <Clock.Provider value={now}>
      <Select.Provider value={{ choose, selected, loadCombo }}>
        {children}
        {items.length > 0 &&
          (!expanded ? (
            <button className="ticketPill" onClick={() => setExpanded(true)}>
              <Ticket size={18} /> Mi boleto <b>{items.length}</b>
              {(multi || items.length === 1) && result.price && (
                <strong>× {decimalQuote(result.price)}</strong>
              )}
              <ChevronUp size={16} />
            </button>
          ) : (
            <aside className="ticket" role="dialog" aria-label="Mi boleto">
              <div className="ticketTop spaced">
                <h2>
                  <i className="ticketMark">
                    <Ticket size={20} />
                  </i>
                  Mi boleto <span>{legs.length}</span>
                </h2>
                <div>
                  <button
                    title="Vaciar boleto"
                    aria-label="Vaciar boleto"
                    onClick={clear}
                  >
                    <Trash2 size={16} />
                  </button>
                  <button
                    title="Minimizar boleto"
                    aria-label="Minimizar boleto"
                    onClick={() => setExpanded(false)}
                  >
                    <ChevronDown size={21} />
                  </button>
                </div>
              </div>
              <div className="betModes">
                {["Simple", "Combinada"].map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={multi === !!i}
                    onClick={() => setMode(i ? "combo" : "single")}
                  >
                    {i ? <Layers size={15} /> : <CircleDot size={15} />}
                    {label}
                  </button>
                ))}
              </div>
              <div className="slipScroll" ref={listRef}>
                {groups.map((g) => (
                  <div className="betGroup" key={g.id}>
                    <div className="betGame">
                      {g.members[0].m && (
                        <span className="slipCrests">
                          {[g.members[0].m.h, g.members[0].m.a].map((t) => (
                            <img
                              key={t}
                              alt=""
                              src={"/logos/" + t + ".png"}
                              width="19"
                              height="19"
                            />
                          ))}
                        </span>
                      )}
                      <span>{g.members[0].fixture}</span>
                      {g.members[0].m?.live && (
                        <small>{g.members[0].m.live.label}</small>
                      )}
                    </div>
                    {g.members.map((l) => (
                      <div className="leg" key={l.key}>
                        <div className="legTitle">
                          <strong>{l.name}</strong>
                          {l.valid && (
                            <b>
                              {l.prob === 100
                                ? ">99"
                                : l.prob === 0
                                  ? "<1"
                                  : String(l.prob).replace(".", ",")}
                              %
                            </b>
                          )}
                          <button
                            onClick={() => remove(l.key)}
                            aria-label={"Quitar " + l.name}
                          >
                            <X size={15} />
                          </button>
                        </div>
                        {!l.valid ? (
                          <div className="invalid">
                            Partido o marcador actualizado. Vuelve a seleccionar
                            el mercado.
                          </div>
                        ) : (
                          !g.joint && (
                            <>
                              <div className="legPrice">
                                <div>
                                  <small
                                    className={
                                      "priceOrigin " +
                                      (l.model
                                        ? "theory"
                                        : l.manual != null
                                          ? "edited"
                                          : "")
                                    }
                                  >
                                    {l.source}
                                  </small>
                                  {l.manual != null || l.model ? (
                                    <button
                                      onClick={() =>
                                        update(l.key, {
                                          manual: null,
                                          model: false,
                                        })
                                      }
                                    >
                                      <RotateCcw size={11} />
                                      Restablecer
                                    </button>
                                  ) : (
                                    l.fair && (
                                      <button
                                        title="Usar cuota teórica de Pulso"
                                        onClick={() =>
                                          update(l.key, { model: true })
                                        }
                                      >
                                        Usar teórica {l.fair}
                                      </button>
                                    )
                                  )}
                                </div>
                                <input
                                  aria-label={"Cuota de " + l.name}
                                  inputMode="decimal"
                                  value={l.input}
                                  placeholder="Cuota"
                                  maxLength={10}
                                  onChange={(e) =>
                                    update(l.key, {
                                      manual: e.target.value,
                                      model: false,
                                    })
                                  }
                                />
                              </div>
                              {l.input && !l.calc.priceOK && (
                                <small className="invalid">
                                  La cuota debe ser mayor que 1 y tener hasta
                                  tres decimales.
                                </small>
                              )}
                              {!multi && legs.length > 1 && (
                                <small>
                                  Cobro individual · {display(l.calc.payout)}
                                </small>
                              )}
                            </>
                          )
                        )}
                      </div>
                    ))}
                    {g.joint &&
                      g.valid &&
                      (g.conflict ? (
                        <p className="invalid">
                          Estas opciones no pueden acertarse juntas. Quita una o
                          cambia a Simple.
                        </p>
                      ) : (
                        <>
                          <div className="legPrice">
                            <label htmlFor={"joint" + g.id}>
                              Cuota conjunta
                            </label>
                            <input
                              id={"joint" + g.id}
                              inputMode="decimal"
                              placeholder="Cuota"
                              maxLength={10}
                              value={g.price}
                              onChange={(e) =>
                                setGroupPrices((old) => ({
                                  ...old,
                                  [g.id]: e.target.value,
                                }))
                              }
                            />
                          </div>
                          {g.price && !calculate(stake, g.price).priceOK && (
                            <small className="invalid">
                              Revisa la cuota conjunta.
                            </small>
                          )}
                          <small>
                            Para el mismo encuentro, usa la cuota combinada que
                            ofrece tu casa.
                          </small>
                        </>
                      ))}
                  </div>
                ))}
              </div>
              <button className="addPick" onClick={() => setExpanded(false)}>
                <Plus size={14} />
                Añadir otra selección
              </button>
              <div className="stakeRow">
                <label htmlFor="importe">
                  <Banknote size={17} />
                  {!multi && items.length > 1
                    ? "Importe por apuesta"
                    : "Importe"}
                </label>
                <input
                  id="importe"
                  value={stake}
                  placeholder="0,00"
                  autoComplete="off"
                  inputMode="decimal"
                  maxLength={11}
                  onChange={(e) => setStake(e.target.value)}
                />
              </div>
              <div
                className="quickStake"
                role="group"
                aria-label="Importes rápidos"
              >
                {[10, 25, 50, 100].map((value) => (
                  <button
                    key={value}
                    aria-pressed={readNumber(stake) === value}
                    onClick={() => setStake(String(value))}
                  >
                    {value}
                  </button>
                ))}
                <button
                  disabled={!stake}
                  onClick={() => setStake("")}
                  aria-label="Borrar importe"
                >
                  Borrar
                </button>
              </div>
              {stake && !stakeOK && (
                <small className="invalid">
                  Usa un importe positivo y hasta dos decimales.
                </small>
              )}
              <div className="ticketTotals" aria-live="polite">
                <div className="spaced ticketPrice">
                  {totalLabel}
                  <strong>{totalValue}</strong>
                </div>
                {estimated != null && (
                  <div
                    className="spaced modelLine"
                    title={
                      legs.length > 1
                        ? "Supone que los resultados de los distintos partidos son independientes."
                        : "Probabilidad del modelo"
                    }
                  >
                    <span>
                      <ChartNoAxesCombined size={14} />
                      {legs.length > 1
                        ? "Conjunta estimada"
                        : "Estimación de Pulso"}
                    </span>
                    <b>{estimated < 0.01 ? "<0,01" : dec(estimated)}%</b>
                  </div>
                )}
                {(multi || items.length === 1) && result.implied != null && (
                  <div className="spaced">
                    Probabilidad implícita
                    <b>
                      {result.implied < 0.01 ? "<0,01" : dec(result.implied)}%
                    </b>
                  </div>
                )}
                <div className="spaced highlight">
                  <div>
                    <span>{multi ? "Cobro combinado" : "Cobro total"}</span>
                    <strong>{display(payout)}</strong>
                  </div>
                  <div>
                    <span>Ganancia neta</span>
                    <b>
                      {profit > 0 ? "+" : ""}
                      {display(profit)}
                    </b>
                  </div>
                </div>
              </div>
              <small className="slipHelp">
                <Info size={13} />
                {unavailable
                  ? "Revisa las selecciones marcadas."
                  : result.overflow
                    ? "Reduce las cuotas o el importe para calcular con precisión."
                    : !ready
                      ? "Completa todas las cuotas para calcular."
                      : multi && legs.length < 2
                        ? "Añade una segunda selección para combinar."
                        : multi
                          ? "Simulación si aciertas todas. El cobro incluye tu importe."
                          : "Simulación si aciertas. El cobro incluye tu importe."}
              </small>
            </aside>
          ))}
      </Select.Provider>
    </Clock.Provider>
  );
}
