import { db, doc, getDoc } from '/assets/js/firebase-config.js';

async function loadServerAzur() {
    const aboutTitle = document.getElementById('azurAboutTitle');
    const aboutDesc = document.getElementById('azurAboutDesc');
    const linksEl = document.getElementById('azurLinks');
    const statsEl = document.getElementById('azurStats');
    const mediaEl = document.getElementById('azurMedia');

    let data = {
        name: 'Azur',
        aboutTitle: 'À propos du serveur',
        description:
            'Bienvenue sur Azur, le serveur principal de Lumalia. Construis ton territoire et participe aux événements.',
        links: [{ label: 'Discord', url: 'https://discord.gg/' }],
        stats: {
            playersOnline: 0,
            pays: 0,
            guerres: 0,
            alliances: 0
        },
        channels: []
    };

    try {
        const snap = await getDoc(doc(db, 'servers', 'azur'));
        if (snap.exists()) data = { ...data, ...snap.data() };
    } catch {}

    if (aboutTitle) aboutTitle.textContent = data.aboutTitle || 'À propos du serveur';
    if (aboutDesc) aboutDesc.textContent = data.description || '';

    if (linksEl) {
        linksEl.innerHTML = !data.links || !data.links.length
            ? '<p class="azur-empty">Aucun lien pour le moment.</p>'
            : data.links
                  .map((l) => `<a class="azur-link-btn" href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`)
                  .join('');
    }

    if (statsEl) {
        const s = data.stats || {};
        const players = s.players || [];
        statsEl.innerHTML = `
            <div class="azur-stat-card">
                <span class="azur-stat-value">${s.playersOnline ?? players.length}</span>
                <span class="azur-stat-label">Joueurs en ligne</span>
            </div>
            <div class="azur-stat-card">
                <span class="azur-stat-value">${s.pays ?? '—'}</span>
                <span class="azur-stat-label">Pays</span>
            </div>
            <div class="azur-stat-card">
                <span class="azur-stat-value">${s.guerres ?? '—'}</span>
                <span class="azur-stat-label">Guerres</span>
            </div>
            <div class="azur-stat-card">
                <span class="azur-stat-value">${s.alliances ?? '—'}</span>
                <span class="azur-stat-label">Alliances</span>
            </div>
        `;
    }

    if (mediaEl) {
        const channels = data.channels || [];
        if (!channels.length) {
            mediaEl.innerHTML = '<p class="azur-empty">Aucune chaîne configurée. Ajoute YouTube, TikTok, Instagram etc. dans le panel admin.</p>';
        } else {
            mediaEl.innerHTML = channels
                .map(
                    (c) => `
                    <div class="azur-media-card" style="padding:18px;">
                        <strong style="font-size:0.95rem;">${c.name || c.type}</strong>
                        <p style="font-size:0.82rem;color:#64748b;margin:6px 0 10px;">${c.type} · Dernières publications</p>
                        <a href="${c.url}" target="_blank" rel="noopener" class="azur-link-btn">Voir la chaîne</a>
                    </div>`
                )
                .join('');
        }
    }
}

loadServerAzur();
