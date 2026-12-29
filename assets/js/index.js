import { db, doc, getDoc } from '/assets/js/firebase-config.js';

// ===== BASCULE FR / EN =====
const langBtn = document.getElementById('langBtn');
if (langBtn) {
    langBtn.addEventListener('click', () => {
        const isFr = langBtn.textContent.includes('FR');
        langBtn.innerHTML = `
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/>
                <line x1="2" y1="12" x2="22" y2="12"/>
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
            </svg>
            ${isFr ? 'EN' : 'FR'}
        `;
    });
}

// ===== BOUTON THÈME =====
const themeBtn = document.getElementById('themeBtn');
if (themeBtn) {
    themeBtn.addEventListener('click', () => {
        document.body.classList.toggle('dark-preview');
        themeBtn.style.transform = 'rotate(20deg)';
        setTimeout(() => {
            themeBtn.style.transform = '';
        }, 200);
    });
}

// ===== STATS PAGE D'ACCUEIL (JOUEURS CONNECTÉS) =====
async function loadHomeStats() {
    try {
        const snap = await getDoc(doc(db, 'servers', 'azur'));
        if (!snap.exists()) return;

        const data = snap.data();
        const stats = data.stats || {};

        const playersOnline =
            typeof stats.playersOnline === 'number'
                ? stats.playersOnline
                : Array.isArray(stats.players)
                ? stats.players.length
                : 0;

        // Met à jour le premier compteur de la page d'accueil (Joueurs connectés)
        const statValues = document.querySelectorAll('.stat-value');
        if (statValues.length >= 1) {
            statValues[0].textContent = playersOnline;
        }
    } catch (err) {
        console.warn('Impossible de charger les stats de la page d’accueil :', err);
    }
}

loadHomeStats();
