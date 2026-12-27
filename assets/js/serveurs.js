import { db, doc, getDoc } from '/assets/js/firebase-config.js';

const SERVERS = [
    { id: 'azur', name: 'Azur', sub: 'Lumalia', edition: 'JAVA', online: true, players: 0 }
];

async function renderServers() {
    const grid = document.getElementById('serverGrid');
    if (!grid) return;

    let azurData = {};
    try {
        const snap = await getDoc(doc(db, 'servers', 'azur'));
        if (snap.exists()) azurData = snap.data();
    } catch {}

    grid.innerHTML = SERVERS.map((s) => {
        const bgImage = s.id === 'azur' && azurData.cardImage ? azurData.cardImage : null;

        const bannerContent = bgImage
            ? `<img src="${bgImage}" alt="${s.name}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;">`
            : `
                <div class="server-banner-content">
                    <div class="server-banner-title">${s.name}</div>
                    <div class="server-banner-sub">${s.sub}</div>
                </div>`;

        return `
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
                        ${s.players} joueur${s.players > 1 ? 's' : ''} en ligne
                    </span>
                    <span class="server-status-pill">
                        <span class="server-status-dot"></span>
                        ${s.online ? 'En ligne' : 'Hors ligne'}
                    </span>
                </div>
            </div>
        </a>`;
    }).join('');
}

renderServers();
