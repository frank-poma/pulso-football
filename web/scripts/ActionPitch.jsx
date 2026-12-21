import React, { useState, useEffect, useId } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Radio,
  RotateCcw,
  Play,
  Pause,
  MapPin,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import "../styles/action.css";

const project = ([x, y]) => {
  const depth = y / (126 - 0.26 * y);
  return [430 + (x - 50) * (6.12 + 1.6 * depth), 65 + 287 * depth];
};
function line(points) {
  return points.map((p) => project(p).join(",")).join(" ");
}
function arc(x, y, rx, ry, a = 0, b = 360) {
  return line(
    Array.from({ length: 49 }, (_, i) => {
      const t = ((a + ((b - a) * i) / 48) * Math.PI) / 180;
      return [x + rx * Math.cos(t), y + ry * Math.sin(t)];
    }),
  );
}
function Grass({ uid }) {
  const url = (name) => "url(#" + uid + name + ")";
  return (
    <>
      <defs>
        <linearGradient id={uid + "grass"} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#135331" />
          <stop offset=".47" stopColor="#23804c" />
          <stop offset="1" stopColor="#105d38" />
        </linearGradient>
        <radialGradient id={uid + "light"}>
          <stop stopColor="#c8ff88" stopOpacity=".18" />
          <stop offset="1" stopColor="#122d1a" stopOpacity=".18" />
        </radialGradient>
        <pattern
          id={uid + "net"}
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 0H4V4"
            fill="none"
            stroke="white"
            strokeWidth=".8"
            opacity=".85"
          />
        </pattern>
        <pattern
          id={uid + "stands"}
          width="16"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 11H16" stroke="#050b13" opacity=".6" />
          <path
            d="M2 4h3m4 4h4m1-6h2"
            stroke="#b2beca"
            strokeWidth="2"
            opacity=".29"
          />
        </pattern>
      </defs>
      <rect width="860" height="410" fill={url("stands")} />
      <path d="M91 24H769L905 410H-45Z" fill="#0a1c21" />
      <path d="M100 43H760L874 410H-14Z" fill={url("grass")} />
      <path d="M100 43H760L874 410H-14Z" fill={url("light")} />
      <g fill="#a6ed9a" opacity=".08">
        {Array.from({ length: 8 }, (_, i) => {
          const x = i * 12.5;
          return (
            <polygon
              key={i}
              points={line([
                [x, 0],
                [x + 6.25, 0],
                [x + 6.25, 100],
                [x, 100],
              ])}
            />
          );
        })}
      </g>
      <g
        fill="#ddffef"
        fontWeight="900"
        letterSpacing="2"
        fontSize="12"
        opacity=".83"
        fontStyle="italic"
      >
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <text key={i} x={120 + i * 81} y={38}>
            PULSO
          </text>
        ))}
      </g>
      <g
        stroke="#f3fff1"
        opacity=".86"
        strokeWidth="1.8"
        fill="none"
        strokeLinejoin="round"
      >
        <polygon
          points={line([
            [0, 0],
            [100, 0],
            [100, 100],
            [0, 100],
          ])}
        />
        <polyline
          points={line([
            [50, 0],
            [50, 100],
          ])}
        />
        <polyline points={arc(50, 50, 8.71, 13.46)} />
        <circle cx="430" cy={project([50, 50])[1]} r="2.5" fill="white" />
        {[0, 1].map((i) => (
          <g key={i} transform={i ? "translate(860 0) scale(-1 1)" : ""}>
            <polyline
              points={line([
                [0, 20.35],
                [15.71, 20.35],
                [15.71, 79.65],
                [0, 79.65],
              ])}
            />
            <polyline
              points={line([
                [0, 36.53],
                [5.24, 36.53],
                [5.24, 63.47],
                [0, 63.47],
              ])}
            />
            <polyline points={arc(10.48, 50, 8.71, 13.46, -53, 53)} />
            <circle
              cx={project([10.48, 50])[0]}
              cy={project([10.48, 50])[1]}
              r="2"
              fill="white"
            />
            <polyline points={arc(0, 0, 1.6, 2.5, 0, 90)} />
            <polyline points={arc(0, 100, 1.6, 2.5, -90, 0)} />
            {[0, 100].map((y) => (
              <g
                key={y}
                transform={"translate(" + project([0, y]).join(" ") + ")"}
              >
                <path d="M0 0v-17" strokeWidth="1.5" />
                <path d="M0 -17l-12 2v7l12 -2z" fill="#ff5863" stroke="none" />
              </g>
            ))}
            <polygon
              points={line([
                [0, 44.6],
                [-3.5, 44.6],
                [-3.5, 55.4],
                [0, 55.4],
              ])}
              fill="#062418"
              opacity=".6"
              stroke="none"
            />
            <g fill={url("net")} strokeWidth="1.1">
              <path d="M88 149L66 151L54 194L78 206L78 178Z" />
              <path d="M88 149L78 178L59 179L66 151Z" />
            </g>
            <path d="M88 178V149L78 178V206" strokeWidth="3.3" />
          </g>
        ))}
      </g>
    </>
  );
}
function Field({ event, names, m, paused }) {
  const uid = useId();
  const [x, y] = project(event?.start || [50, 50]);
  const [tx, ty] = event?.end ? project(event.end) : [x, y];
  const right = x > 430;
  return (
    <div className="ballField">
      <svg viewBox="0 0 860 410" aria-hidden="true">
        <Grass uid={uid} />
        {event && (
          <g key={event.id} className="locatedBall">
            {event.end && (
              <>
                <line
                  x1={x}
                  y1={y}
                  x2={tx}
                  y2={ty}
                  stroke="#fff9ce"
                  strokeDasharray="6 5"
                  strokeWidth="3"
                />
                <circle cx={x} cy={y} r="5" fill="white" />
              </>
            )}
            <g transform={"translate(" + tx + " " + ty + ")"}>
              <g
                className={event.end && !paused ? "shotMove" : ""}
                style={{ "--dx": x - tx + "px", "--dy": y - ty + "px" }}
              >
                <circle
                  r="25"
                  fill="#dfff82"
                  opacity=".25"
                  className={paused ? "" : "ballGlow"}
                />
                <ellipse cy="9" rx="11" ry="4" fill="#001711" opacity=".56" />
                <circle
                  r="10.5"
                  stroke="#113a28"
                  strokeWidth="1"
                  fill="white"
                />
                <path
                  d="M0-5L5-1L3 4H-3L-5-1Z M-5-8L0-6L5-8Q0-12-5-8 M9-4L6-1L8 4Q11 2 9-4 M-9-4L-6-1L-8 4Q-11 2-9-4 M-5 8L-3 6H3L5 8Q0 12-5 8"
                  fill="#121e25"
                />
              </g>
            </g>
          </g>
        )}
      </svg>
      {event ? (
        <div
          className={
            "ballFlag " +
            (right ? "flagLeft " : "") +
            (event.team === m.a ? "awayFlag" : "")
          }
          style={{ left: x / 8.6 + "%", top: y / 4.1 + "%" }}
        >
          <b>
            {event.label} · {event.clock}
          </b>
          <span>{names[event.team]}</span>
        </div>
      ) : (
        <div className="noPoint">Sin jugadas con posición publicada</div>
      )}
      <div className="fieldSides">
        <span>
          {names[m.h]} <ArrowRight size={12} />
        </span>
        <span>
          <ArrowLeft size={12} /> {names[m.a]}
        </span>
      </div>
    </div>
  );
}

export function ActionPitch({ m, actions = [], names, stale = false }) {
  const [selected, select] = useState(null);
  const [playing, play] = useState(false);
  const last = actions.length - 1;
  const index =
    selected == null ? last : actions.findIndex((e) => e.id === selected);
  const i = index < 0 ? last : index;
  const event = actions[i];
  const live = m.status === "in";
  const follow = selected == null || index < 0;
  const paused =
    stale ||
    ["Descanso", "Pausado", "Penaltis", "Prórroga"].includes(m.live?.label);
  function move(n) {
    play(false);
    select(n === last ? null : (actions[n]?.id ?? null));
  }
  useEffect(() => {
    if (!playing) return;
    if (i >= last) {
      play(false);
      select(null);
      return;
    }
    const id = setTimeout(() => select(actions[i + 1].id), 1850);
    return () => clearTimeout(id);
  }, [i, playing, actions, last]);
  return (
    <section className="actionPanel card">
      <div className="actionHead spaced">
        <h2>
          <Radio size={19} />
          {live ? "Acción en vivo" : "Jugadas del partido"}
        </h2>
        <span
          className={
            "actionState " + (live && follow && !paused ? "watching" : "")
          }
        >
          {!follow
            ? "Repetición"
            : stale
              ? "Sin actualizar"
              : live
                ? m.live.label
                : "Final"}
        </span>
      </div>
      <Field
        event={event}
        names={names}
        m={m}
        paused={!playing && (!live || paused || !follow)}
      />
      {event && (
        <>
          <div className="playSummary" aria-live="polite">
            <img
              src={"/logos/" + event.team + ".png"}
              alt=""
              width="28"
              height="28"
            />
            <div>
              <small>
                {follow
                  ? "Última ubicación registrada"
                  : "Jugada " + (i + 1) + " de " + actions.length}
              </small>
              <strong>
                {event.clock} · {event.label} ·{" "}
                {event.player || names[event.team]}
              </strong>
            </div>
            <button
              className="jumpLive"
              onClick={() => move(last)}
              disabled={follow}
              title="Volver a la última acción"
            >
              <RotateCcw size={14} />
              {live ? "Directo" : "Última"}
            </button>
          </div>
          <div className="playNav">
            <button
              aria-label="Jugada anterior"
              disabled={i <= 0}
              onClick={() => move(i - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              className="playEvents"
              disabled={last < 1}
              onClick={() => {
                if (!playing && i === last) select(actions[0].id);
                play(!playing);
              }}
              aria-label={playing ? "Pausar" : "Reproducir jugadas"}
            >
              {playing ? (
                <Pause size={15} />
              ) : (
                <Play size={15} fill="currentColor" />
              )}
            </button>
            <input
              type="range"
              aria-label="Seleccionar jugada"
              min="0"
              max={Math.max(1, last)}
              value={i}
              disabled={last === 0}
              onChange={(e) => move(+e.target.value)}
            />
            <button
              aria-label="Jugada siguiente"
              disabled={i >= last}
              onClick={() => move(i + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </>
      )}
      <div className="actionSource">
        <MapPin size={13} />
        ESPN · Posiciones por jugada, con posible retraso. Sin rastreo continuo.
      </div>
    </section>
  );
}
export function Replay({ game, names, clubName }) {
  const [data, set] = useState(null);
  const [version, retry] = useState(0);
  useEffect(() => {
    const control = new AbortController();
    set(null);
    fetch("/api/actions/" + game.id, { signal: control.signal })
      .then((r) => {
        if (r.status === 404) return "missing";
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => {
        if (!control.signal.aborted) set(false);
      });
    return () => control.abort();
  }, [game.id, version]);
  if (data && data !== "missing") {
    const g = data.game;
    return (
      <>
        {!names && (
          <>
            <h2>
              {clubName(g.h)} {g.hg} – {g.ag} {clubName(g.a)}
            </h2>
            <p>{new Date(g.date).toLocaleDateString("es-ES")} · Repetición</p>
          </>
        )}
        <ActionPitch
          m={g}
          names={names || { [g.h]: clubName(g.h), [g.a]: clubName(g.a) }}
          actions={data.actions}
        />
      </>
    );
  }
  return data === "missing" ? (
    <p>Este partido ya no está en la agenda.</p>
  ) : data === false ? (
    <button className="textbtn" onClick={() => retry(version + 1)}>
      No se pudo cargar. Reintentar
    </button>
  ) : (
    <p>Consultando jugadas…</p>
  );
}
