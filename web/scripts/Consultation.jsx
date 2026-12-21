import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { getQuote } from "./MarketTools";
import { readNumber } from "./calculation";
import { assessment, assessReason, inferMarket, marketChoices, mentionedTeams, percent } from "./consultation";
import "../styles/consultation.css";

const decimal = (n) => n.toLocaleString("es-ES", { maximumFractionDigits: 2 });
const limit = 24;

function Answer({ reply }) {
  if (typeof reply === "string") return reply;
  const { choice, names, goals, samples, live, detail, reason, quote, source } = reply;
  const gap = quote == null ? null : choice.prob - 100 / quote;
  return (
    <>
      <strong>{assessment(choice.prob)} · {percent(choice.prob)}</strong>
      <span>{names.join(" vs ")} · {reply.date} · {choice.label}</span>
      <p>{live ? `${live.label} · ${live.score}. Goles adicionales esperados` : "Goles esperados para los 90 minutos"}:{" "}
        {names[0]} {decimal(goals[0])} y {names[1]} {decimal(goals[1])}.
        El modelo usa el historial de ambos equipos ({samples.join(" y ")} partidos).</p>
      {detail?.length === 2 && <p>Promedios recientes de goles a favor y en contra:{" "}
        {detail.map(({ metrics }, i) =>
          Number.isFinite(metrics?.gf) && Number.isFinite(metrics?.ga)
            ? `${names[i]} ${decimal(metrics.gf)} a favor y ${decimal(metrics.ga)} en contra`
            : `${names[i]} sin datos suficientes`,
        ).join(" · ")}.</p>}
      {reason && <p>Tu motivo fue «{reason}». {assessReason(reason, detail, names)}</p>}
      {gap != null && <p>La cuota {decimal(quote)} ({source}) implica un {decimal(100 / quote)} %.
        La estimación del modelo queda {decimal(Math.abs(gap))} puntos porcentuales{" "}
        {gap > 0 ? "por encima" : gap < 0 ? "por debajo" : "de diferencia"}.</p>}
      <small>Criterio del chat: factible desde 60 %, incierta desde 45 %. La estimación puede fallar.</small>
    </>
  );
}

export default function Consultation({
  events, route, teams, describe, canPredict, values, openMarket, ticketVisible, ticketExpanded,
}) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [reason, setReason] = useState("");
  const [matchId, setMatchId] = useState("");
  const [market, setMarket] = useState("");
  const [price, setPrice] = useState("");
  const [thread, setThread] = useState([]);
  const [busy, setBusy] = useState(false);
  const list = useRef(null);
  const input = useRef(null);
  const launch = useRef(null);
  const current = events.find((m) => route === "#partido/" + m.id);
  const context = events.find((m) => m.id === matchId) || (matchId === "auto" ? null : current);
  const choices = marketChoices(context, values, openMarket);
  const available = events.filter(canPredict);
  const matches = context && !available.includes(context) ? [context, ...available] : available;

  useEffect(() => {
    setMatchId("");
    setMarket("");
    setPrice("");
  }, [route]);
  useEffect(() => {
    if (open && !ticketExpanded) input.current?.focus();
  }, [open, ticketExpanded]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [thread, busy, open, ticketExpanded]);

  function close() {
    setOpen(false);
    requestAnimationFrame(() => launch.current?.focus());
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const [query, explanation] = question.trim().split(/\bporque\b/i, 2).map((s) => s.trim());
    const justification = reason.trim() || explanation;
    if (!query && !(context && market)) return;
    const ids = mentionedTeams(query, teams);
    const named = ids.length ? events.filter((m) => ids.every((id) => id === m.h || id === m.a)) : [];
    let m = context;
    if ((!matchId || matchId === "auto") && ids.length && !named.includes(context)) {
      const upcoming = named.filter(canPredict).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
      m = ids.length === 2 ? upcoming[0] ?? (named.length === 1 ? named[0] : null)
        : upcoming.length === 1 ? upcoming[0] : named.length === 1 ? named[0] : null;
    }
    const typedMarket = m && inferMarket(query, m, ids);
    const k = market !== "" && m === context ? market : typedMarket;
    const choice = marketChoices(m, values, openMarket).find((c) => String(c.k) === String(k));
    const user = question.trim() || `${describe(m)} · ${choice?.label || "Selección"}`;
    const parsedPrice = price.trim() ? readNumber(price, 6) : null;
    const explicitQuote = query.match(/\bcuota\s+(\d+(?:[.,]\d+)?)/i);
    const manual = price.trim() ? parsedPrice : explicitQuote ? readNumber(explicitQuote[1], 6) : null;
    const respond = (reply) => setThread((messages) => [...messages, { user, reply }].slice(-limit));
    if (!m) {
      respond("No pude identificar un partido único. Selecciónalo en la lista o escribe los dos equipos tal como aparecen en la agenda.");
      return;
    }
    if (ids.some((id) => id !== m.h && id !== m.a)) {
      respond("Los equipos de tu mensaje no coinciden con el partido seleccionado. Corrige el partido o los nombres.");
      return;
    }
    if (!canPredict(m) || Math.min(...(m.samples ?? [0])) < 3) {
      respond("Pulso no dispone de una estimación vigente para este encuentro. Puede haber terminado, faltar historial o estar pendiente la actualización del directo.");
      return;
    }
    if (!choice?.open || !Number.isFinite(choice.prob)) {
      respond("No encontré una selección individual disponible en tu mensaje. Elige el mercado en la lista. Puedes consultar una selección por mensaje.");
      setMatchId(m.id);
      return;
    }
    if ((price.trim() || explicitQuote) && !(manual > 1 && manual <= 100000)) {
      respond("La cuota debe ser decimal, mayor que 1 y menor o igual que 100 000.");
      return;
    }
    const provider = getQuote(m, choice.k, Date.now());
    const quote = manual ?? provider;
    setBusy(true);
    setQuestion("");
    setReason("");
    setPrice("");
    try {
      const detail = await fetch("/api/fixtures/" + encodeURIComponent(m.id), {
        signal: AbortSignal.timeout(5000),
      }).then((res) => res.ok ? res.json() : null).catch(() => null);
      respond({ choice, quote, source: manual != null ? "indicada por ti" : m.offer?.source || "publicada",
        names: [teams[m.h]?.[0] || "Local", teams[m.a]?.[0] || "Visitante"],
        date: new Date(m.date).toLocaleDateString("es", { day: "numeric", month: "short" }),
        goals: m.goals, samples: m.samples,
        live: m.live ? { label: m.live.label, score: `${m.hg}–${m.ag}` } : null,
        detail: detail?.sides, reason: justification });
    } finally {
      setBusy(false);
    }
  }

  if (ticketExpanded) return null;
  return (
    <div className={"consultDock" + (ticketVisible ? " aboveTicket" : "")}>
      {!open ? (
        <button ref={launch} className="consultLaunch" onClick={() => setOpen(true)}>
          <MessageCircle size={19} /> Consultar a Pulso
        </button>
      ) : (
        <section className="consultPanel" aria-label="Consultas de Pulso" onKeyDown={(e) => {
          if (e.key === "Escape") { e.stopPropagation(); close(); }
          if (e.key === "/") e.stopPropagation();
        }}>
          <header className="consultHeader">
            <MessageCircle size={22} />
            <div><h2>Consulta a Pulso</h2><small>Análisis con datos del partido</small></div>
            <button type="button" onClick={close} aria-label="Cerrar consultas"><X size={19} /></button>
          </header>
          <div ref={list} className="consultThread" role="log" aria-label="Conversación" aria-live="polite">
            <div className="consultReply">Pregunta por una selección y explica tu motivo. Puedes escribir «{current ? "" : "Equipo A vs Equipo B, "}ambos anotan porque los dos suelen marcar» o elegir el partido y el mercado.</div>
            {thread.map(({ user, reply }, i) => (
              <React.Fragment key={i}>
                <div className="consultQuestion">{user}</div>
                <div className="consultReply"><Answer reply={reply} /></div>
              </React.Fragment>
            ))}
            {busy && <div className="consultReply">Consultando el historial del partido…</div>}
          </div>
          <form className="consultForm" onSubmit={submit}>
            <div className="consultFields">
              <label>Partido<select aria-label="Partido" value={context?.id ?? ""} onChange={(e) => {
                setMatchId(e.target.value || "auto"); setMarket("");
              }}>
                <option value="">Detectar por los equipos</option>
                {matches.map((m) => <option key={m.id} value={m.id}>
                  {describe(m)} · {new Date(m.date).toLocaleDateString("es", { day: "numeric", month: "short" })}
                </option>)}
              </select></label>
              <label>Mercado<select aria-label="Mercado" value={market} disabled={!context} onChange={(e) => setMarket(e.target.value)}>
                <option value="">Detectar en la consulta</option>
                {choices.filter((c) => c.open).map((c) => <option key={c.k} value={c.k}>{c.label}</option>)}
              </select></label>
            </div>
            <details><summary>Añadir motivo o cuota</summary>
              <label>Motivo<input value={reason} maxLength={350} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Ambos llegan marcando seguido" /></label>
              <label>Cuota decimal<input value={price} maxLength={14} inputMode="decimal" onChange={(e) => setPrice(e.target.value)} placeholder="Ej. 1,85" /></label>
            </details>
            <div className="consultCompose">
              <input ref={input} aria-label="Escribe tu consulta" value={question} maxLength={500}
                onChange={(e) => setQuestion(e.target.value)} placeholder="¿Es factible que ambos anoten?" />
              <button type="submit" disabled={busy || (!question.trim() && !market)}
                aria-label="Enviar consulta"><Send size={18} /></button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
