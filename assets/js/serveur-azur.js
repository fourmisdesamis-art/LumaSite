import { db, doc, getDoc } from '/assets/js/firebase-config.js';

async function fetchYouTubeVideos(channelUrl) {
    try {
        // Extrait l'ID de chaîne ou le handle depuis l'URL
        let channelId = null;
        const idMatch = channelUrl.match(/channel\/([a-zA-Z0-9_-]+)/);
        if (idMatch) channelId = idMatch[1];

        if (!channelId) {
            // Si l'URL est du type @handle, on ne peut pas récupérer le flux RSS directement sans résoudre le handle en ID.
            return [];
        }

        const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
        const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(rssUrl)}`;
        const res = await fetch(proxyUrl);
        const xmlText = await res.text();

        const parser = new DOMParser();
        const xml = parser.parseFromString(xmlText, 'text/xml');
        const entries = xml.querySelectorAll('entry');

        const videos = [];
        entries.forEach((entry) => {
            const title = entry.querySelector('title')?.textContent || 'Vidéo';
            const link = entry.querySelector('link')?.getAttribute('href') || '';
            const videoId = entry.querySelector('yt\\:videoId')?.textContent || link.split('v=')[1]?.split('&')[0];
            const published = entry.querySelector('published')?.textContent || '';
            const thumbnail = videoId
                ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
                : '';

            if (link) {
                videos.push({
                    type: 'youtube',
                    title,
                    url: link,
                    thumbnail,
                    published
                });
            }
        });

        return videos;
    } catch (err) {
        console.warn('Erreur récupération YouTube:', err);
        return [];
    }
}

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
        stats: [{ value: '1', label: 'Serveur actif' }],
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
        statsEl.innerHTML = !data.stats || !data.stats.length
            ? '<p class="azur-empty">Aucune statistique disponible.</p>'
            : data.stats
                  .map(
                      (s) => `
                <div class="azur-stat-card">
                    <span class="azur-stat-value">${s.value}</span>
                    <span class="azur-stat-label">${s.label}</span>
                </div>`
                  )
                  .join('');
    }

    if (mediaEl) {
        const channels = data.channels || [];
        if (!channels.length) {
            mediaEl.innerHTML = '<p class="azur-empty">Aucune chaîne configurée. Ajoute YouTube, TikTok, Instagram etc. dans le panel admin.</p>';
            return;
        }

        // Récupère les vidéos YouTube
        let videos = [];
        for (const c of channels) {
            if (c.type === 'youtube') {
                const ytVideos = await fetchYouTubeVideos(c.url);
                videos = videos.concat(ytVideos);
            }
        }

        // Trie par date décroissante
        videos.sort((a, b) => new Date(b.published || 0) - new Date(a.published || 0));

        // Limite à 6 médias
        const displayVideos = videos.slice(0, 6);

        let html = '';

        if (displayVideos.length) {
            html += displayVideos
                .map(
                    (v) => `
                <a class="azur-media-card azur-media-video" href="${v.url}" target="_blank" rel="noopener">
                    <div class="azur-video-thumb">
                        ${
                            v.thumbnail
                                ? `<img src="${v.thumbnail}" alt="${v.title}">`
                                : `<div class="azur-video-thumb-placeholder">▶</div>`
                        }
                        <span class="azur-video-play">▶</span>
                    </div>
                    <div class="azur-video-info">
                        <strong>${v.title}</strong>
                        <span>${v.type === 'youtube' ? 'YouTube' : v.type}${v.published ? ' · ' + new Date(v.published).toLocaleDateString('fr-FR') : ''}</span>
                    </div>
                </a>`
                )
                .join('');
        }

        // Pour les chaînes non YouTube (TikTok, Instagram, Facebook...), on affiche une carte de lien
        const otherChannels = channels.filter((c) => c.type !== 'youtube');
        if (otherChannels.length) {
            html += otherChannels
                .map(
                    (c) => `
                <a class="azur-media-card azur-channel-link" href="${c.url}" target="_blank" rel="noopener">
                    <div class="azur-video-info" style="padding:18px;">
                        <strong>${c.name || c.type}</strong>
                        <span>${c.type} · Voir la chaîne</span>
                    </div>
                </a>`
                )
                .join('');
        }

        mediaEl.innerHTML = html || '<p class="azur-empty">Aucun média pour le moment.</p>';
    }
}

loadServerAzur();
