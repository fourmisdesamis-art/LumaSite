import { db, doc, getDoc } from '/assets/js/firebase-config.js';

(async function applyAzurBackground() {
    try {
        const snap = await getDoc(doc(db, 'servers', 'azur'));
        if (!snap.exists()) return;
        const data = snap.data();
        if (!data.backgroundImage) return;

        document.body.style.backgroundImage = `linear-gradient(rgba(248,249,255,0.72), rgba(248,249,255,0.86)), url('${data.backgroundImage}')`;
        document.body.style.backgroundSize = 'cover';
        document.body.style.backgroundPosition = 'center';
        document.body.style.backgroundAttachment = 'fixed';

        const bgImage = document.querySelector('.bg-image');
        if (bgImage) {
            bgImage.style.backgroundImage = `url('${data.backgroundImage}')`;
            bgImage.style.backgroundSize = 'cover';
            bgImage.style.backgroundPosition = 'center';
            bgImage.style.opacity = '0.55';
        }
    } catch (e) {
        console.warn('Impossible de charger le fond Azur:', e);
    }
})();
