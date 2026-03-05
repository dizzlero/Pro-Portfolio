// api/cron.js
// Vercel Cron — lunes a viernes a las 08:00 Chile (11:00 UTC)
//
// Qué hace:
// 1. Lee el portafolio actual
// 2. Llama a Yahoo Finance para obtener precios vigentes
// 3. Recalcula valores, P&L y métricas de riesgo
// 4. Guarda snapshot diario
// 5. Genera alertas si posiciones superan umbrales

import fs from 'fs';
import path from 'path';

const DATA_PATH = path.join(process.cwd(), 'data', 'portfolio.json');

async function fetchPrice(symbol) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=5d`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta;
    if (!meta) return null;
    return {
      symbol,
      price: meta.regularMarketPrice,
      prev:  meta.chartPreviousClose || meta.previousClose,
      high52: meta.fiftyTwoWeekHigh,
      low52:  meta.fiftyTwoWeekLow
    };
  } catch {
    return null;
  }
}

function calcPnL(qty, cost, currentPrice) {
  if (!cost || !currentPrice || !qty) return null;
  return (currentPrice - cost) * qty;
}

// ── Cálculo simplificado de métricas de riesgo ──────────────────────────
function calcRiskMetrics(holdings, totalUSD) {
  // Beta ponderado del portafolio
  let weightedBeta = 0;
  let weightedVol = 0;
  for (const h of holdings) {
    const w = (h.value || 0) / totalUSD;
    weightedBeta += w * (h.beta || 1.0);
    weightedVol += w * (h.vol || 20.0);
  }

  // Volatilidad anualizada estimada (simplificada)
  const annualVol = weightedVol;
  const dailyVol = annualVol / Math.sqrt(252);

  // VaR paramétrico al 95% (1 día) — asume distribución normal
  const var95 = -1.645 * (dailyVol / 100) * totalUSD;
  const var99 = -2.326 * (dailyVol / 100) * totalUSD;
  const cvar95 = var95 * 1.51; // Aproximación CVaR/ES

  // Sharpe estimado (retorno YTD anualizado vs rf)
  const rf = 0.0525; // Fed funds rate
  const ytdReturn = -1485.48 / (totalUSD + 1485.48); // aproximación
  const annualizedReturn = ytdReturn * (12 / 2); // 2 meses de datos
  const sharpe = annualVol > 0 ? (annualizedReturn - rf) / (annualVol / 100) : 0;

  // Sortino (solo penaliza volatilidad negativa)
  const downsideVol = annualVol * 0.7; // Aproximación: 70% de vol total
  const sortino = downsideVol > 0 ? (annualizedReturn - rf) / (downsideVol / 100) : 0;

  return {
    sharpeRatio: Math.round(sharpe * 100) / 100,
    sortinoRatio: Math.round(sortino * 100) / 100,
    betaPortfolio: Math.round(weightedBeta * 100) / 100,
    volatilityAnnual: Math.round(annualVol * 10) / 10,
    var95_1d_usd: Math.round(var95),
    cvar95_usd: Math.round(cvar95),
    var99_1d_usd: Math.round(var99)
  };
}

export default async function handler(req, res) {
  // Vercel verifica este header para autenticar cron jobs
  const authHeader = req.headers['authorization'];
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  console.log(`[CRON V2] Iniciando actualización: ${new Date().toISOString()}`);

  try {
    const raw = fs.readFileSync(DATA_PATH, 'utf8');
    const portfolio = JSON.parse(raw);

    // ── 1. Actualizar precios Racional ──────────────────────────────────────
    const updatedHoldings = [];
    let totalUSD = 0;

    for (const holding of portfolio.racional.holdings) {
      const live = await fetchPrice(holding.symbol);
      const price = live?.price ?? holding.price;
      const value = price * holding.qty;
      const pnl   = calcPnL(holding.qty, holding.cost, price) ?? holding.pnl;

      updatedHoldings.push({ ...holding, price, value, pnl });
      totalUSD += value;
    }

    // ── 2. Actualizar precio CMPC ────────────────────────────────────────────
    const cmpcLive = await fetchPrice('CMPC.SN');
    const cmpcPrice = cmpcLive?.price ?? portfolio.renta4.holdings[0].price;
    const cmpcQty   = portfolio.renta4.holdings[0].qty;
    const cmpcCost  = portfolio.renta4.holdings[0].cost;
    const cmpcValue = cmpcPrice * cmpcQty;
    const cmpcPnl   = (cmpcPrice - cmpcCost) * cmpcQty;

    // ── 3. Tipo de cambio ────────────────────────────────────────────────────
    const usdclpLive = await fetchPrice('USDCLP=X');
    const tc = usdclpLive?.price ?? 861.19;

    // ── 4. Consolidar ────────────────────────────────────────────────────────
    const totalCLP = (totalUSD * tc) + (cmpcValue) + portfolio.larrainvial.totalCLP;

    // ── 5. Calcular métricas de riesgo V2 ────────────────────────────────────
    const riskMetrics = calcRiskMetrics(updatedHoldings, totalUSD);

    // ── 6. Guardar snapshot ──────────────────────────────────────────────────
    const today = new Date().toISOString().split('T')[0];
    const snapshots = portfolio.snapshots || [];
    const alreadyToday = snapshots[0]?.date === today;
    if (!alreadyToday) {
      snapshots.unshift({
        date: today,
        totalUSD: Math.round(totalUSD * 100) / 100,
        totalCLP: Math.round(totalCLP),
        tc: Math.round(tc * 100) / 100,
        cmpcPrice,
        riskMetrics
      });
      if (snapshots.length > 90) snapshots.length = 90;
    }

    // ── 7. Construir alertas ─────────────────────────────────────────────────
    const alerts = [];
    for (const h of updatedHoldings) {
      if (h.cost && h.price) {
        const chgPct = ((h.price - h.cost) / h.cost) * 100;
        if (chgPct < -20) alerts.push(`⚠ ${h.symbol}: ${chgPct.toFixed(1)}% desde costo`);
        if (chgPct < -50) alerts.push(`🚨 ${h.symbol}: PÉRDIDA CRÍTICA ${chgPct.toFixed(1)}%`);
      }
    }
    // Alerta de VaR
    if (riskMetrics.var95_1d_usd < -1500) {
      alerts.push(`⚠ VaR alto: riesgo diario > $1,500 USD`);
    }
    // Alerta de concentración
    const maxPosition = Math.max(...updatedHoldings.map(h => h.value));
    if (maxPosition / totalUSD > 0.35) {
      alerts.push(`⚠ Concentración: posición más grande > 35% del portafolio`);
    }

    // ── 8. Escribir portfolio.json actualizado ───────────────────────────────
    const updated = {
      ...portfolio,
      lastUpdated: today,
      _lastCronRun: new Date().toISOString(),
      _totalCLP_approx: Math.round(totalCLP),
      _tcUSD: tc,
      racional: {
        ...portfolio.racional,
        totalUSD: Math.round(totalUSD * 100) / 100,
        holdings: updatedHoldings
      },
      renta4: {
        ...portfolio.renta4,
        holdings: [{
          ...portfolio.renta4.holdings[0],
          price: cmpcPrice,
          value: Math.round(cmpcValue),
          pnl:   Math.round(cmpcPnl)
        }]
      },
      riskMetrics,
      snapshots,
      cronAlerts: alerts
    };

    fs.writeFileSync(DATA_PATH, JSON.stringify(updated, null, 2), 'utf8');

    console.log(`[CRON V2] Completado. USD: $${totalUSD.toFixed(2)} | CLP: $${Math.round(totalCLP).toLocaleString()} | Sharpe: ${riskMetrics.sharpeRatio} | Alertas: ${alerts.length}`);

    return res.status(200).json({
      ok: true,
      date: today,
      totalUSD: Math.round(totalUSD * 100) / 100,
      totalCLP: Math.round(totalCLP),
      tc,
      riskMetrics,
      alerts,
      snapshotsCount: snapshots.length
    });

  } catch (err) {
    console.error('[CRON V2] Error:', err);
    return res.status(500).json({ error: err.message });
  }
}
