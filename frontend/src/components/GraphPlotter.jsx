import React, { useRef, useEffect, useState, useMemo } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

// Safely compile a single-variable math expression like "2*Math.pow(x,2) - 5*x + 3"
function compileMathExpression(rawExpr) {
  if (!rawExpr || typeof rawExpr !== 'string') return null;
  const expr = rawExpr.trim();
  if (!expr) return null;

  // Strip allowed Math.* tokens and verify only safe characters remain
  const stripped = expr.replace(
    /Math\.(sin|cos|tan|asin|acos|atan|sqrt|abs|log|log10|exp|pow|floor|ceil|round|cbrt|PI|E)/g,
    ''
  );
  if (!/^[0-9xX+\-*/().,\s]+$/.test(stripped)) {
    return null;
  }

  try {
    const normalized = expr.replace(/X/g, 'x');
    const fn = new Function('x', `"use strict"; return (${normalized});`);
    // Quick sanity check that at least one sample evaluates to a finite number
    let validCount = 0;
    for (let t = -5; t <= 5; t += 1) {
      const v = fn(t);
      if (typeof v === 'number' && Number.isFinite(v)) validCount++;
    }
    return validCount > 0 ? fn : null;
  } catch {
    return null;
  }
}

export default function GraphPlotter({ graph }) {
  const canvasRef = useRef(null);
  const fn = useMemo(() => compileMathExpression(graph?.expression), [graph?.expression]);

  const initialBounds = useMemo(() => {
    const xMin = Number.isFinite(graph?.xMin) ? graph.xMin : -6;
    const xMax = Number.isFinite(graph?.xMax) && graph.xMax > xMin ? graph.xMax : 6;
    return { xMin, xMax };
  }, [graph?.xMin, graph?.xMax]);

  const [view, setView] = useState({
    xMin: initialBounds.xMin,
    xMax: initialBounds.xMax,
    yCenter: 0,
    ySpan: initialBounds.xMax - initialBounds.xMin,
  });

  const [hoverPoint, setHoverPoint] = useState(null);
  const panRef = useRef(null);

  // Recalculate nice Y bounds whenever a new expression loads
  useEffect(() => {
    if (!fn) return;
    const { xMin, xMax } = initialBounds;
    const samples = [];
    const steps = 120;
    for (let i = 0; i <= steps; i++) {
      const x = xMin + (i / steps) * (xMax - xMin);
      try {
        const y = fn(x);
        if (Number.isFinite(y) && Math.abs(y) < 1e4) samples.push(y);
      } catch {
        // ignore domain errors
      }
    }

    if (samples.length === 0) return;
    samples.sort((a, b) => a - b);
    const low = samples[Math.floor(samples.length * 0.08)];
    const high = samples[Math.ceil(samples.length * 0.92) - 1];
    const span = Math.max(high - low, 4) * 1.4;
    const center = (high + low) / 2;

    setView({
      xMin,
      xMax,
      yCenter: Number.isFinite(center) ? center : 0,
      ySpan: Number.isFinite(span) ? Math.min(span, 200) : xMax - xMin,
    });
  }, [fn, initialBounds]);

  // Draw the graph onto the canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !fn) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 280;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const { xMin, xMax, yCenter, ySpan } = view;
    const yMin = yCenter - ySpan / 2;
    const yMax = yCenter + ySpan / 2;

    const toPxX = (x) => ((x - xMin) / (xMax - xMin)) * width;
    const toPxY = (y) => height - ((y - yMin) / (yMax - yMin)) * height;

    // Paper background (Pale Sage Ivory)
    ctx.fillStyle = '#f2f4ee';
    ctx.fillRect(0, 0, width, height);

    // Compute nice grid step
    const niceStep = (range) => {
      const raw = range / 8;
      const pow10 = Math.pow(10, Math.floor(Math.log10(raw)));
      const norm = raw / pow10;
      if (norm < 1.5) return pow10;
      if (norm < 3.5) return 2 * pow10;
      if (norm < 7.5) return 5 * pow10;
      return 10 * pow10;
    };

    const xStep = niceStep(xMax - xMin);
    const yStep = niceStep(yMax - yMin);

    // Grid lines
    ctx.strokeStyle = '#dce3d8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(xMin / xStep) * xStep; x <= xMax; x += xStep) {
      const px = toPxX(x);
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
    }
    for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax; y += yStep) {
      const py = toPxY(y);
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
    }
    ctx.stroke();

    // Axes
    ctx.strokeStyle = '#86968a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (xMin <= 0 && xMax >= 0) {
      const zeroX = toPxX(0);
      ctx.moveTo(zeroX, 0);
      ctx.lineTo(zeroX, height);
    }
    if (yMin <= 0 && yMax >= 0) {
      const zeroY = toPxY(0);
      ctx.moveTo(0, zeroY);
      ctx.lineTo(width, zeroY);
    }
    ctx.stroke();

    // Tick labels
    ctx.fillStyle = '#5a685e';
    ctx.font = '11px "DM Sans", sans-serif';
    const axisY = Math.min(Math.max(toPxY(0), 14), height - 16);
    const axisX = Math.min(Math.max(toPxX(0), 6), width - 34);

    for (let x = Math.ceil(xMin / xStep) * xStep; x <= xMax; x += xStep) {
      if (Math.abs(x) < xStep * 0.01) continue;
      const px = toPxX(x);
      ctx.fillText(Number(x.toFixed(2)).toString(), px + 3, axisY + 13);
    }
    for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax; y += yStep) {
      if (Math.abs(y) < yStep * 0.01) continue;
      const py = toPxY(y);
      ctx.fillText(Number(y.toFixed(2)).toString(), axisX + 5, py - 4);
    }

    // Plot curve in muted forest sage
    ctx.strokeStyle = '#355242';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let drawing = false;
    let prevPy = null;

    for (let px = 0; px <= width; px += 1.5) {
      const x = xMin + (px / width) * (xMax - xMin);
      let y;
      try {
        y = fn(x);
      } catch {
        drawing = false;
        continue;
      }

      if (!Number.isFinite(y)) {
        drawing = false;
        continue;
      }

      const py = toPxY(y);
      // Break asymptote jumps (like tan(x) or 1/x)
      if (prevPy !== null && Math.abs(py - prevPy) > height * 0.85) {
        drawing = false;
      }

      if (!drawing) {
        ctx.moveTo(px, py);
        drawing = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevPy = py;
    }
    ctx.stroke();

    // Hover point marker
    if (hoverPoint && Number.isFinite(hoverPoint.y)) {
      const hx = toPxX(hoverPoint.x);
      const hy = toPxY(hoverPoint.y);
      if (hy >= -10 && hy <= height + 10) {
        ctx.strokeStyle = 'rgba(53, 82, 66, 0.32)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(hx, 0);
        ctx.lineTo(hx, height);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#355242';
        ctx.beginPath();
        ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fbfcf8';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }, [fn, view, hoverPoint]);

  if (!fn) return null;

  const zoom = (factor) => {
    setView((v) => {
      const xCenter = (v.xMin + v.xMax) / 2;
      const newXHalf = ((v.xMax - v.xMin) / 2) * factor;
      return {
        xMin: xCenter - newXHalf,
        xMax: xCenter + newXHalf,
        yCenter: v.yCenter,
        ySpan: v.ySpan * factor,
      };
    });
  };

  const resetView = () => {
    setView({
      xMin: initialBounds.xMin,
      xMax: initialBounds.xMax,
      yCenter: 0,
      ySpan: initialBounds.xMax - initialBounds.xMin,
    });
  };

  const handlePointerDown = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    panRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startView: { ...view },
      rect,
    };
  };

  const handlePointerMove = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    if (panRef.current) {
      const { startX, startY, startView } = panRef.current;
      const dx = ((e.clientX - startX) / rect.width) * (startView.xMax - startView.xMin);
      const dy = ((e.clientY - startY) / rect.height) * startView.ySpan;
      setView({
        xMin: startView.xMin - dx,
        xMax: startView.xMax - dx,
        yCenter: startView.yCenter + dy,
        ySpan: startView.ySpan,
      });
      return;
    }

    const x = view.xMin + ((e.clientX - rect.left) / rect.width) * (view.xMax - view.xMin);
    try {
      const y = fn(x);
      if (Number.isFinite(y)) {
        setHoverPoint({ x, y });
      } else {
        setHoverPoint(null);
      }
    } catch {
      setHoverPoint(null);
    }
  };

  const handlePointerUp = () => {
    panRef.current = null;
  };

  return (
    <div className="graph-section">
      <div className="graph-header">
        <div>
          <span className="field-label">2D Graph</span>
          {graph.label && <div className="graph-label">{graph.label}</div>}
        </div>
        <div className="graph-controls">
          <button type="button" className="graph-btn" onClick={() => zoom(0.75)} title="Zoom in">
            <ZoomIn size={14} />
          </button>
          <button type="button" className="graph-btn" onClick={() => zoom(1.33)} title="Zoom out">
            <ZoomOut size={14} />
          </button>
          <button type="button" className="graph-btn" onClick={resetView} title="Reset view">
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      <div className="graph-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="graph-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            panRef.current = null;
            setHoverPoint(null);
          }}
        />
        {hoverPoint && (
          <div className="graph-coords">
            ({hoverPoint.x.toFixed(2)}, {hoverPoint.y.toFixed(2)})
          </div>
        )}
      </div>
    </div>
  );
}
