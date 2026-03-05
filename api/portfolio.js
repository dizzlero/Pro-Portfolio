// api/portfolio.js
// GET  /api/portfolio  → devuelve los datos del portafolio
// POST /api/portfolio  → actualiza los datos (requiere API_SECRET en header)

import fs from 'fs';
import path from 'path';

const DATA_PATH = path.join(process.cwd(), 'data', 'portfolio.json');

function readPortfolio() {
  try {
    return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function writePortfolio(data) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), 'utf8');
}

export default function handler(req, res) {
  // CORS — permite acceso desde el browser
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-secret');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // ─── GET: devolver datos actuales ───────────────────────────────────────────
  if (req.method === 'GET') {
    const data = readPortfolio();
    if (!data) return res.status(500).json({ error: 'No se pudo leer portfolio.json' });
    return res.status(200).json(data);
  }

  // ─── POST: actualizar portafolio (requiere secreto) ─────────────────────────
  if (req.method === 'POST') {
    const secret = req.headers['x-api-secret'];
    if (!secret || secret !== process.env.API_SECRET) {
      return res.status(401).json({ error: 'No autorizado. Falta x-api-secret correcto.' });
    }

    try {
      const current = readPortfolio() || {};
      const update  = req.body;

      // Guardamos un snapshot del estado anterior antes de sobreescribir
      const snapshots = current.snapshots || [];
      snapshots.unshift({
        date: current.lastUpdated,
        totalCLP_approx: current._totalCLP_approx || null,
        riskMetrics: current.riskMetrics || null
      });
      // Mantenemos solo los últimos 90 snapshots
      if (snapshots.length > 90) snapshots.length = 90;

      const merged = {
        ...current,
        ...update,
        lastUpdated: new Date().toISOString().split('T')[0],
        version: (current.version || 0) + 1,
        snapshots
      };

      writePortfolio(merged);
      return res.status(200).json({
        ok: true,
        version: merged.version,
        lastUpdated: merged.lastUpdated
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.status(405).json({ error: 'Método no permitido' });
}
