/**
 * Utility to capture Recharts SVG charts (or generate S-Curve Canvas fallback)
 * as Base64 PNG data URIs for DomPDF server-side PDF export.
 */

function svgElementToPngBase64(svgEl, scale = 2) {
  return new Promise((resolve) => {
    try {
      if (!svgEl) return resolve(null);
      const rect = svgEl.getBoundingClientRect();
      const width = Math.round(rect.width || Number(svgEl.getAttribute('width')) || 800);
      const height = Math.round(rect.height || Number(svgEl.getAttribute('height')) || 360);
      if (width <= 0 || height <= 0) return resolve(null);

      const clone = svgEl.cloneNode(true);
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
      clone.setAttribute('width', String(width));
      clone.setAttribute('height', String(height));
      if (!clone.getAttribute('viewBox')) {
        clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
      }

      // Ensure crisp white background inside SVG
      const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bgRect.setAttribute('width', '100%');
      bgRect.setAttribute('height', '100%');
      bgRect.setAttribute('fill', '#ffffff');
      clone.insertBefore(bgRect, clone.firstChild);

      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(clone);
      const svgBase64 = window.btoa(unescape(encodeURIComponent(svgString)));
      const imgSrc = `data:image/svg+xml;base64,${svgBase64}`;

      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = width * scale;
          canvas.height = height * scale;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/png', 1.0));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = imgSrc;
    } catch {
      resolve(null);
    }
  });
}

function renderSCurveCanvasFallback(sCurveData = [], weekLabel = '') {
  try {
    if (!Array.isArray(sCurveData) || sCurveData.length === 0) return null;

    const width = 1000;
    const height = 420;
    const pad = { top: 58, right: 40, bottom: 52, left: 58 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // Title
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`S-Curve Progress (Plan vs Actual vs Forecast)${weekLabel ? ` - ${weekLabel}` : ''}`, pad.left, 26);

    // Legend
    const legendItems = [
      { label: 'Plan', color: '#2563eb', dashed: false },
      { label: 'Actual', color: '#059669', dashed: false },
      { label: 'Forecast', color: '#f59e0b', dashed: true },
    ];
    let lx = pad.left;
    ctx.font = '12px sans-serif';
    legendItems.forEach((item) => {
      ctx.save();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 3;
      if (item.dashed) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(lx, 42);
      ctx.lineTo(lx + 24, 42);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#334155';
      ctx.fillText(item.label, lx + 30, 46);
      lx += 95;
    });

    // Horizontal Grid & Y-Axis (0% - 100%)
    ctx.font = '11px sans-serif';
    [0, 20, 40, 60, 80, 100].forEach((val) => {
      const y = pad.top + plotH - (val / 100) * plotH;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'right';
      ctx.fillText(`${val}%`, pad.left - 8, y + 4);
    });

    // Axes lines
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(pad.left + plotW, pad.top + plotH);
    ctx.stroke();

    const count = sCurveData.length;
    const xStep = count > 1 ? plotW / (count - 1) : 0;
    const getX = (idx) => (count === 1 ? pad.left + plotW / 2 : pad.left + idx * xStep);
    const getY = (val) => pad.top + plotH - (Math.max(0, Math.min(100, Number(val))) / 100) * plotH;

    // X-Axis Labels (sample if many points)
    const labelStep = Math.max(1, Math.ceil(count / 12));
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    sCurveData.forEach((pt, idx) => {
      if (idx % labelStep === 0 || idx === count - 1) {
        const label = String(pt.week || pt.week_label || `W${idx + 1}`);
        ctx.fillText(label, getX(idx), pad.top + plotH + 20);
      }
    });

    const drawSeries = (keys, color, dashed = false) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      if (dashed) ctx.setLineDash([7, 5]);
      ctx.beginPath();
      let started = false;

      sCurveData.forEach((pt, idx) => {
        let raw = null;
        for (const k of keys) {
          if (pt[k] !== null && pt[k] !== undefined && pt[k] !== '') {
            raw = Number(pt[k]);
            break;
          }
        }
        if (raw === null || Number.isNaN(raw)) {
          started = false;
          return;
        }
        const x = getX(idx);
        const y = getY(raw);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();

      // Dots
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      sCurveData.forEach((pt, idx) => {
        let raw = null;
        for (const k of keys) {
          if (pt[k] !== null && pt[k] !== undefined && pt[k] !== '') {
            raw = Number(pt[k]);
            break;
          }
        }
        if (raw !== null && !Number.isNaN(raw)) {
          ctx.beginPath();
          ctx.arc(getX(idx), getY(raw), 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.restore();
    };

    drawSeries(['plan', 'cum_plan'], '#2563eb', false);
    drawSeries(['actual', 'cum_actual'], '#059669', false);
    drawSeries(['forecast', 'cum_forecast'], '#f59e0b', true);

    return canvas.toDataURL('image/png', 1.0);
  } catch {
    return null;
  }
}

export async function captureDashboardCharts({ sCurveData = [], selectedWeek = '' } = {}) {
  const charts = {};

  if (typeof document !== 'undefined') {
    const svgElements = Array.from(document.querySelectorAll('.recharts-wrapper svg.recharts-surface'));
    const defaultKeys = ['s_curve', 'forecast'];

    for (let i = 0; i < svgElements.length; i++) {
      const svg = svgElements[i];
      const key = defaultKeys[i] || `chart_${i + 1}`;
      const png = await svgElementToPngBase64(svg, 2);
      if (png) {
        charts[key] = png;
      }
    }
  }

  // Fallback: if user exports from Overview or another tab where SCurveTab isn't mounted,
  // still render S-Curve PNG from active sCurveData so PDF contains the visual chart.
  if (!charts.s_curve && Array.isArray(sCurveData) && sCurveData.length > 0) {
    const fallbackImg = renderSCurveCanvasFallback(sCurveData, selectedWeek);
    if (fallbackImg) {
      charts.s_curve = fallbackImg;
    }
  }

  return charts;
}
