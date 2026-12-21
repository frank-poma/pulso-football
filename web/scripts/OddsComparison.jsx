import React, { useEffect, useState } from "react";
import { ChevronDown, Scale } from "lucide-react";
import { decimalQuote } from "./MarketTools.jsx";
import "../styles/odds.css";

const labels = {home: "Local", draw: "Empate", away: "Visita"};

export default function OddsComparison({match}) {
  const [open, setOpen] = useState(false);
  const [margin, setMargin] = useState(5);
  const [result, setResult] = useState(null);
  const expected = match.p.join("-");
  const key = match.id + "/" + margin + "/" + expected;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    async function load() {
      try {
        const query = new URLSearchParams({id: match.id, margin});
        const response = await fetch("/api/predict?" + query, {signal: controller.signal});
        if (!response.ok) throw new Error();
        const data = await response.json();
        const probabilities = Object.keys(labels).map(k => data.outcomes[k].probabilityPct);
        if (data.status !== "pre" || probabilities.join("-") !== expected)
          throw new Error();
        setResult({key, outcomes: data.outcomes});
      } catch {
        if (!controller.signal.aborted) setResult({key, error: true});
      }
    }
    load();
    return () => controller.abort();
  }, [open, key, margin, match.id, expected]);

  return (
    <details className="oddsComparison" onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><Scale size={16}/> Comparar cuotas 1X2 <ChevronDown size={16}/></summary>
      <div className="marginControls">
        <label htmlFor="simMargin">Margen simulado</label>
        <select id="simMargin" value={margin} onChange={e => setMargin(Number(e.target.value))}>
          {[0, 3, 5, 8, 15, 17].map(n => <option key={n} value={n}>{n} %</option>)}
        </select>
      </div>
      <div aria-live="polite">
        {result?.key !== key ? <p>Calculando cuotas…</p> : result.error ?
          <p>Comparación no disponible. Vuelve a abrir el panel para reintentar.</p> :
          <table aria-label="Cuotas teóricas y simuladas">
            <thead><tr><th>1X2</th><th>Prob.</th><th>Justa</th><th>Simulada</th></tr></thead>
            <tbody>{Object.entries(labels).map(([id, label]) => {
              const row = result.outcomes[id];
              return <tr key={id}>
                <th scope="row">{label}</th>
                <td>{row.probabilityPct}%</td>
                <td>{decimalQuote(row.fairOdds)}</td>
                <td>{decimalQuote(row.simulatedOdds)}</td>
              </tr>;
            })}</tbody>
          </table>}
      </div>
      <p>La cuota justa se calcula con la probabilidad de Pulso.
        El margen se aplica por igual a los tres resultados. Esta simulación no modifica tu boleto.</p>
    </details>
  );
}
