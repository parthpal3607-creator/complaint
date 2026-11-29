/* ==========================================================================
   ResolveHub OCMS — Pure HTML5 Canvas Analytics Chart Renderer
   ========================================================================== */

(function (global) {
    "use strict";

    function getThemeColors() {
        const isDark = document.documentElement.getAttribute("data-theme") === "dark";
        return {
            text: isDark ? "#e2e8f0" : "#1e293b",
            muted: isDark ? "#94a3b8" : "#64748b",
            grid: isDark ? "#1f2937" : "#e2e8f0",
            surface: isDark ? "#111827" : "#ffffff"
        };
    }

    function prepareCanvas(canvas) {
        if (!canvas) return null;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.getAttribute("width") ? parseInt(canvas.getAttribute("width"), 10) : 440;
        const h = canvas.getAttribute("height") ? parseInt(canvas.getAttribute("height"), 10) : 260;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        canvas.style.width = w + "px";
        canvas.style.height = h + "px";
        const ctx = canvas.getContext("2d");
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);
        return { ctx, w, h, colors: getThemeColors() };
    }

    function renderStatusDonut(canvas, legendEl, statusCounts) {
        const prep = prepareCanvas(canvas);
        if (!prep) return;
        const { ctx, w, h, colors } = prep;

        const palette = {
            "Pending": "#f59e0b",
            "Assigned": "#0284c7",
            "In Progress": "#2563eb",
            "Escalated": "#7c3aed",
            "Resolved": "#16a34a",
            "Closed": "#64748b",
            "Rejected": "#dc2626"
        };

        const entries = Object.keys(statusCounts)
            .filter((k) => statusCounts[k] > 0)
            .map((k) => ({ label: k, value: statusCounts[k], color: palette[k] || "#3b82f6" }));

        const total = entries.reduce((sum, e) => sum + e.value, 0);
        const cx = w / 2;
        const cy = h / 2;
        const radius = Math.min(w, h) * 0.36;
        const innerRadius = radius * 0.58;

        if (total === 0) {
            ctx.fillStyle = colors.muted;
            ctx.font = "600 13px Segoe UI, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("No records available", cx, cy);
            if (legendEl) legendEl.innerHTML = "";
            return;
        }

        let startAngle = -Math.PI / 2;
        entries.forEach((entry) => {
            const sliceAngle = (entry.value / total) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, radius, startAngle, startAngle + sliceAngle);
            ctx.closePath();
            ctx.fillStyle = entry.color;
            ctx.fill();
            startAngle += sliceAngle;
        });

        ctx.beginPath();
        ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
        ctx.fillStyle = colors.surface;
        ctx.fill();

        ctx.fillStyle = colors.text;
        ctx.font = "800 24px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(total), cx, cy - 8);
        ctx.fillStyle = colors.muted;
        ctx.font = "600 11px Segoe UI, sans-serif";
        ctx.fillText("TOTAL TICKETS", cx, cy + 14);

        if (legendEl) {
            legendEl.innerHTML = entries
                .map((e) => `<span class="legend-item"><span class="legend-swatch" style="background:${e.color}"></span>${e.label} (${e.value})</span>`)
                .join("");
        }
    }

    function renderCategoryBar(canvas, categoryCounts) {
        const prep = prepareCanvas(canvas);
        if (!prep) return;
        const { ctx, w, h, colors } = prep;

        const entries = Object.keys(categoryCounts).map((k) => ({ label: k, value: categoryCounts[k] }));
        entries.sort((a, b) => b.value - a.value);

        const maxVal = Math.max(1, ...entries.map((e) => e.value));
        const padLeft = 158;
        const padRight = 36;
        const padTop = 14;
        const rowH = (h - padTop - 16) / Math.max(entries.length, 1);
        const barH = Math.min(18, rowH * 0.62);
        const barColors = ["#2563eb", "#0284c7", "#0d9488", "#7c3aed", "#d97706", "#16a34a", "#dc2626", "#64748b"];

        entries.forEach((entry, idx) => {
            const y = padTop + idx * rowH + (rowH - barH) / 2;
            const availW = w - padLeft - padRight;
            const bw = (entry.value / maxVal) * availW;

            ctx.fillStyle = colors.text;
            ctx.font = "600 11.5px Segoe UI, sans-serif";
            ctx.textAlign = "right";
            ctx.textBaseline = "middle";
            const shortLabel = entry.label.length > 21 ? entry.label.slice(0, 19) + "…" : entry.label;
            ctx.fillText(shortLabel, padLeft - 10, y + barH / 2);

            ctx.fillStyle = colors.grid;
            ctx.fillRect(padLeft, y, availW, barH);

            ctx.fillStyle = barColors[idx % barColors.length];
            ctx.fillRect(padLeft, y, Math.max(bw, entry.value > 0 ? 4 : 0), barH);

            ctx.fillStyle = colors.text;
            ctx.font = "700 11.5px Segoe UI, sans-serif";
            ctx.textAlign = "left";
            ctx.fillText(String(entry.value), padLeft + bw + 7, y + barH / 2);
        });
    }

    function renderPriorityBar(canvas, priorityCounts) {
        const prep = prepareCanvas(canvas);
        if (!prep) return;
        const { ctx, w, h, colors } = prep;

        const order = [
            { label: "Critical", color: "#dc2626" },
            { label: "High", color: "#d97706" },
            { label: "Medium", color: "#0284c7" },
            { label: "Low", color: "#16a34a" }
        ];

        const maxVal = Math.max(1, ...order.map((o) => priorityCounts[o.label] || 0));
        const padLeft = 40;
        const padBottom = 34;
        const padTop = 26;
        const chartH = h - padTop - padBottom;
        const slotW = (w - padLeft - 20) / order.length;
        const barW = Math.min(48, slotW * 0.55);

        ctx.strokeStyle = colors.grid;
        ctx.lineWidth = 1;
        for (let step = 0; step <= 4; step++) {
            const gy = padTop + (chartH / 4) * step;
            ctx.beginPath();
            ctx.moveTo(padLeft, gy);
            ctx.lineTo(w - 16, gy);
            ctx.stroke();
        }

        order.forEach((item, idx) => {
            const val = priorityCounts[item.label] || 0;
            const bh = (val / maxVal) * chartH;
            const bx = padLeft + idx * slotW + (slotW - barW) / 2;
            const by = padTop + chartH - bh;

            ctx.fillStyle = item.color;
            ctx.fillRect(bx, by, barW, bh);

            ctx.fillStyle = colors.text;
            ctx.font = "700 12px Segoe UI, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(String(val), bx + barW / 2, by - 8);

            ctx.fillStyle = colors.muted;
            ctx.font = "600 12px Segoe UI, sans-serif";
            ctx.fillText(item.label, bx + barW / 2, h - 14);
        });
    }

    function renderTrendLine(canvas, complaints) {
        const prep = prepareCanvas(canvas);
        if (!prep) return;
        const { ctx, w, h, colors } = prep;

        const days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const key = d.toISOString().slice(0, 10);
            const label = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
            days.push({ key, label, submitted: 0, resolved: 0 });
        }

        complaints.forEach((c) => {
            const cDay = (c.createdAt || "").slice(0, 10);
            const uDay = (c.updatedAt || "").slice(0, 10);
            const subMatch = days.find((d) => d.key === cDay);
            if (subMatch) subMatch.submitted += 1;
            if (c.status === "Resolved" || c.status === "Closed") {
                const resMatch = days.find((d) => d.key === uDay);
                if (resMatch) resMatch.resolved += 1;
            }
        });

        const maxVal = Math.max(2, ...days.map((d) => Math.max(d.submitted, d.resolved)));
        const padLeft = 36;
        const padRight = 20;
        const padTop = 32;
        const padBottom = 34;
        const chartW = w - padLeft - padRight;
        const chartH = h - padTop - padBottom;

        ctx.strokeStyle = colors.grid;
        ctx.lineWidth = 1;
        for (let s = 0; s <= 4; s++) {
            const y = padTop + (chartH / 4) * s;
            ctx.beginPath();
            ctx.moveTo(padLeft, y);
            ctx.lineTo(w - padRight, y);
            ctx.stroke();
        }

        function drawSeries(key, color) {
            ctx.beginPath();
            ctx.strokeStyle = color;
            ctx.lineWidth = 2.5;
            days.forEach((d, idx) => {
                const x = padLeft + (idx / (days.length - 1)) * chartW;
                const y = padTop + chartH - (d[key] / maxVal) * chartH;
                if (idx === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();

            days.forEach((d, idx) => {
                const x = padLeft + (idx / (days.length - 1)) * chartW;
                const y = padTop + chartH - (d[key] / maxVal) * chartH;
                ctx.beginPath();
                ctx.arc(x, y, 4, 0, Math.PI * 2);
                ctx.fillStyle = color;
                ctx.fill();
            });
        }

        drawSeries("submitted", "#2563eb");
        drawSeries("resolved", "#16a34a");

        ctx.fillStyle = colors.muted;
        ctx.font = "600 10.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        days.forEach((d, idx) => {
            const x = padLeft + (idx / (days.length - 1)) * chartW;
            ctx.fillText(d.label, x, h - 14);
        });

        // Legend in top right
        ctx.font = "600 11px Segoe UI, sans-serif";
        ctx.textAlign = "left";
        ctx.fillStyle = "#2563eb";
        ctx.fillRect(padLeft, 10, 10, 10);
        ctx.fillStyle = colors.text;
        ctx.fillText("Submitted", padLeft + 15, 19);

        ctx.fillStyle = "#16a34a";
        ctx.fillRect(padLeft + 92, 10, 10, 10);
        ctx.fillStyle = colors.text;
        ctx.fillText("Resolved/Closed", padLeft + 107, 19);
    }

    global.OCMS_CHARTS = {
        renderStatusDonut,
        renderCategoryBar,
        renderPriorityBar,
        renderTrendLine
    };
})(window);
