import { db, doc, getDoc } from '/assets/js/firebase-config.js';

const SERVERS = [
    {
        id: 'azur',
        name: 'Azur',
        sub: 'Lumalia',
        edition: 'JAVA'
    }
];

function isServerOnline(stats) {
    if (!stats || !stats.updatedAt) return false;
    const updated = typeof stats.updatedAt.toDate === 'function'
        ? stats.updatedAt.toDate()
        : new Date(stats.updatedAt);
    if (isNaN(updated.getTime())) return false;
    const diffMs = Date.now() - updated.getTime();
    return diffMs < 5 * 60 * 1000; // en ligne si ping < 5 min
}

async function renderServers() {
    const grid = document.getElementById('serverGrid');
    if (!grid) return;

    for (const s of SERVERS) {
        let azurData = {};
        try {
            const snap = await getDoc(doc(db, 'servers', 'azur'));
            if (snap.exists()) azurData = snap.data();
        } catch {}

        const stats = azurData.stats || {};
        const online = isServerOnline(stats);
        const playersOnline =
            typeof stats.playersOnline === 'number'
                ? stats.playersOnline
                : (Array.isArray(stats.players) ? stats.players.length : 0);

        const bgImage = azurData.cardImage || null;

        const bannerContent = bgImage
            ? `<img src="${bgImage}" alt="${s.name}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;">`
            : `
                <div class="server-banner-content">
                    <div class="server-banner-title">${s.name}</div>
                    <div class="server-banner-sub">${s.sub}</div>
                </div>`;

        const cardHtml = `
        <a class="server-card" href="/serveurs/${s.id}/" style="text-decoration:none;color:inherit;display:block;">
            <div class="server-banner">
                <span class="server-edition">${s.edition}</span>
                ${bannerContent}
            </div>
            <div class="server-card-body">
                <div class="server-top-row">
                    <span class="server-name">${s.name}</span>
                    <span class="server-chevron">›</span>
                </div>
                <div class="server-info-row">
                    <span class="server-info-left">
                        ${playersOnline} joueur${playersOnline > 1 ? 's' : ''} en ligne
                    </span>
                    <span class="server-status-pill ${online ? '' : 'offline'}">
                        <span class="server-status-dot"></span>
                        ${online ? 'En ligne' : 'Hors ligne'}
                    </span>
                </div>
            </div>
        </a>`;

        grid.insertAdjacentHTML('beforeend', cardHtml);
    }
}

renderServers();
