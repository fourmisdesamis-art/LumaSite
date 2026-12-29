import {
    db,
    doc,
    getDoc,
    collection,
    getDocs,
    query,
    orderBy,
    limit
} from '/assets/js/firebase-config.js';
import { extractHeadFromSkin } from '/assets/js/skin-utils.js';

const chartCanvas = document.getElementById('playersChart');
const onlineListEl = document.getElementById('onlinePlayersList');
const onlineCountEl = document.getElementById('onlineCount');
const updatedEl = document.getElementById('mondeUpdated');
const captionEl = document.getElementById('chartCaption');
const rangeButtons = document.querySelectorAll('#chartRanges button');

let history = [];
let currentRange = '24h';

function getRangeMs(range) {
    switch (range) {
        case '1h': return 60 * 60 * 1000;
        case '6h': return 6 * 60 * 60 * 1000;
        case '7d': return 7 * 24 * 60 * 60 * 1000;
        case '30d': return 30 * 24 * 60 * 60 * 1000;
        default: return 24 * 60 * 60 * 1000;
    }
}

function drawChart() {
    if (!chartCanvas) return;
    const ctx = chartCanvas.getContext('2d');
    const w = chartCanvas.width = chartCanvas.clientWidth;
    const h = chartCanvas.height = 260;

    ctx.clearRect(0, 0, w, h);

    const now = Date.now();
    const minTime = now - getRangeMs(currentRange);
    const points = history
        .filter((p) => new Date(p.at).getTime() >= minTime)
        .map((p) => ({
            t: new Date(p.at).getTime(),
            c: Number(p.count || 0)
        }))
        .sort((a, b) => a.t - b.t);

    if (!points.length) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '13px sans-serif';
        ctx.fillText('Pas encore assez de données pour ce graphique.', 20, h / 2);
        if (captionEl) captionEl.textContent = 'Aucune donnée';
        return;
    }

    const maxC = Math.max(5, ...points.map((p) => p.c));
    const padL = 40, padR = 16, padT = 18, padB = 30;
    const chartW = w - padL - padR;
    const chartH = h - padT - padB;

    // Grille horizontale
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#94a3b8';
    for (let i = 0; i <= 4; i++) {
        const y = padT + (chartH / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        const val = Math.round(maxC - (maxC / 4) * i);
        ctx.fillText(String(val), 8, y + 4);
    }

    // Courbe
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
        const x = padL + ((p.t - points[0].t) / Math.max(1, points[points.length - 1].t - points[0].t)) * chartW;
        const y = padT + chartH - (p.c / maxC) * chartH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Aire sous la courbe
    ctx.lineTo(padL + chartW, padT + chartH);
    ctx.lineTo(padL, padT + chartH);
    ctx.closePath();
    ctx.fillStyle = 'rgba(37, 99, 235, 0.10)';
    ctx.fill();

    // Heures en bas
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
        const t = points[0].t + ((points[points.length - 1].t - points[0].t) / steps) * i;
        const d = new Date(t);
        const label = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        const x = padL + (chartW / steps) * i;
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(label, x - 14, h - 8);
    }

    const last = points[points.length - 1];
    if (captionEl) {
        captionEl.textContent = `Joueurs connectés : ${last.c} le ${new Date(last.t).toLocaleDateString('fr-FR')} à ${new Date(last.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    }
}

async function loadOnlinePlayers(stats) {
    if (!onlineListEl) return;
    const players = stats?.players || [];
    if (onlineCountEl) onlineCountEl.textContent = `(${stats?.playersOnline ?? players.length})`;

    if (!players.length) {
        onlineListEl.innerHTML = '<p class="azur-empty">Aucun joueur connecté pour le moment.</p>';
        return;
    }

    onlineListEl.innerHTML = '';
    for (const pseudo of players) {
        let avatarHtml = pseudo.charAt(0).toUpperCase();
        try {
            const snap = await getDoc(doc(db, 'profiles', pseudo.toLowerCase()));
            if (snap.exists()) {
                const data = snap.data();
                if (data.activeSkin) {
                    const headUrl = await extractHeadFromSkin(data.activeSkin);
                    avatarHtml = `<img src="${headUrl}" alt="${pseudo}" style="width:100%;height:100%;object-fit:cover;image-rendering:pixelated;">`;
                }
            }
        } catch {}

        const item = document.createElement('a');
        item.className = 'online-player';
        item.href = `/profile/?user=${encodeURIComponent(pseudo)}`;
        item.innerHTML = `
            <span class="online-avatar">${avatarHtml}</span>
            <span class="online-pseudo">${pseudo}</span>
        `;
        onlineListEl.appendChild(item);
    }
}

async function loadMonde() {
    try {
        const snap = await getDoc(doc(db, 'servers', 'azur'));
        if (snap.exists()) {
            const data = snap.data();
            const stats = data.stats || {};
            await loadOnlinePlayers(stats);
            if (updatedEl && stats.updatedAt) {
                updatedEl.textContent = `Mis à jour il y a ${Math.max(1, Math.round((Date.now() - new Date(stats.updatedAt).getTime()) / 60000))} min`;
            }
        }

        // Charge l'historique (sous-collection)
        const histCol = collection(db, 'servers', 'azur', 'statsHistory');
        const histSnap = await getDocs(histCol);
        history = [];
        histSnap.forEach((d) => {
            const h = d.data();
            history.push({
                at: h.at || h.updatedAt || new Date().toISOString(),
                count: h.count || 0
            });
        });
        history.sort((a, b) => new Date(a.at) - new Date(b.at));
        drawChart();
    } catch (err) {
        console.error('Erreur chargement monde Azur:', err);
    }
}

rangeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
        rangeButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentRange = btn.dataset.range;
        drawChart();
    });
});

window.addEventListener('resize', drawChart);
loadMonde();
