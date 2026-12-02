/**
 * Lightweight, zero-dependency HTML5 Canvas Chart Renderer for Project Prithvi
 */
const PrithviCharts = {
  renderDonutChart(canvasId, data) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const total = data.reduce((sum, d) => sum + d.value, 0);
    if (total === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No verified data yet', width / 2, height / 2);
      return;
    }

    const centerX = width / 2 - 40;
    const centerY = height / 2;
    const radius = Math.min(centerX, centerY) - 16;
    const innerRadius = radius * 0.55;

    let startAngle = -0.5 * Math.PI;

    data.forEach((slice) => {
      const sliceAngle = (slice.value / total) * 2 * Math.PI;
      const endAngle = startAngle + sliceAngle;

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, startAngle, endAngle);
      ctx.arc(centerX, centerY, innerRadius, endAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = slice.color;
      ctx.fill();

      startAngle = endAngle;
    });

    // Draw Legend
    const legendX = width / 2 + 50;
    let legendY = 40;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    data.forEach((slice) => {
      // Color box
      ctx.fillStyle = slice.color;
      ctx.fillRect(legendX, legendY - 6, 12, 12);

      // Label & Value
      ctx.fillStyle = document.documentElement.getAttribute('data-theme') === 'light' ? '#0f172a' : '#f1f5f9';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(slice.label.split(' ')[0], legendX + 18, legendY);

      ctx.font = 'normal 10px sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${slice.value} kg (${Math.round((slice.value / total) * 100)}%)`, legendX + 18, legendY + 14);

      legendY += 36;
    });
  },

  renderBarChart(canvasId, monthlyData) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const padding = { top: 20, right: 20, bottom: 40, left: 40 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    // Calculate max value
    const maxVal = Math.max(...monthlyData.map(d => (d.non_agri || 0) + (d.agri || 0) + (d.e_waste || 0) + (d.other || 0)), 35);

    const barWidth = Math.floor(chartWidth / (monthlyData.length * 1.8));
    const step = chartWidth / monthlyData.length;

    // Grid lines
    ctx.strokeStyle = document.documentElement.getAttribute('data-theme') === 'light' ? '#e2e8f0' : '#24344d';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padding.top + (chartHeight / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();

      // Axis label
      ctx.fillStyle = '#64748b';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(maxVal - (maxVal / 4) * i), padding.left - 6, y + 3);
    }

    // Draw Bars
    monthlyData.forEach((item, index) => {
      const total = (item.non_agri || 0) + (item.agri || 0) + (item.e_waste || 0) + (item.other || 0);
      const barH = (total / maxVal) * chartHeight;
      const x = padding.left + index * step + (step - barWidth) / 2;
      const y = padding.top + (chartHeight - barH);

      if (barH > 0) {
        const grad = ctx.createLinearGradient(0, y, 0, y + barH);
        grad.addColorStop(0, '#10b981');
        grad.addColorStop(1, '#047857');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, [4, 4, 0, 0]);
        ctx.fill();
      }

      // Month label
      ctx.fillStyle = document.documentElement.getAttribute('data-theme') === 'light' ? '#475569' : '#94a3b8';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.month.split(' ')[0], x + barWidth / 2, height - 16);

      // Value label on top
      if (total > 0) {
        ctx.fillStyle = document.documentElement.getAttribute('data-theme') === 'light' ? '#0f172a' : '#f1f5f9';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(`${total}kg`, x + barWidth / 2, y - 6);
      }
    });
  }
};

window.PrithviCharts = PrithviCharts;
