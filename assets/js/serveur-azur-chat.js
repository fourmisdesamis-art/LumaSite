import {
    auth,
    db,
    onAuthStateChanged,
    doc,
    getDoc,
    setDoc,
    arrayUnion
} from '/assets/js/firebase-config.js';
import { extractHeadFromSkin } from '/assets/js/skin-utils.js';

const params = new URLSearchParams(window.location.search);
const reqId = params.get('id');
const container = document.getElementById('chatContainer');

let currentUser = null;
let currentProfile = null;

function pseudoOf(user) {
    return (user.displayName || user.email.split('@')[0]).trim();
}

onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
        const p = pseudoOf(user).toLowerCase();
        const snap = await getDoc(doc(db, 'profiles', p));
        currentProfile = snap.exists() ? snap.data() : {};
    }
    if (!reqId) {
        container.innerHTML = '<p class="azur-empty">Demande introuvable.</p>';
        return;
    }
    await renderChat();
});

async function renderChat() {
    const snap = await getDoc(doc(db, 'servers', 'azur', 'requests', reqId));
    if (!snap.exists()) {
        container.innerHTML = '<p class="azur-empty">Cette demande n’existe pas.</p>';
        return;
    }
    const r = snap.data();
    const isClosed = r.status === 'accepted' || r.status === 'refused';

    // Récupère les profils des intervenants pour afficher les têtes
    const profileCache = {};
    async function getProfile(pseudo) {
        const key = (pseudo || '').toLowerCase();
        if (profileCache[key]) return profileCache[key];
        const s = await getDoc(doc(db, 'profiles', key));
        profileCache[key] = s.exists() ? s.data() : {};
        return profileCache[key];
    }

    let messagesHtml = '';
    for (const m of r.messages || []) {
        const prof = await getProfile(m.pseudo || (m.from === 'staff' ? 'Staff' : r.pseudo));
        let avatar = (m.pseudo || '?').charAt(0).toUpperCase();
        if (prof?.activeSkin) {
            const headUrl = await extractHeadFromSkin(prof.activeSkin);
            avatar = `<img src="${headUrl}" alt="${m.pseudo}" style="width:100%;height:100%;object-fit:cover;image-rendering:pixelated;">`;
        }
        const isMe = currentUser && (m.userId === currentUser.uid || (m.pseudo || '').toLowerCase() === pseudoOf(currentUser).toLowerCase());
        const sideClass = isMe ? 'chat-msg right' : 'chat-msg left';

        messagesHtml += `
            <div class="${sideClass}">
                <div class="chat-msg-avatar">${avatar}</div>
                <div class="chat-msg-content">
                    <span class="chat-msg-author">${m.pseudo || (m.from === 'staff' ? 'Staff' : 'Joueur')}</span>
                    <div class="chat-msg-bubble">${m.text}</div>
                </div>
            </div>
        `;
    }

    container.innerHTML = `
        <div class="chat-header">
            <div>
                <span class="demandes-kicker">DEMANDE · ${r.categoryName || ''}</span>
                <h2>${r.typeName || 'Demande'}</h2>
                <span class="chat-status ${r.status || 'pending'}">${labelStatus(r.status)}</span>
            </div>
            <a href="/serveurs/azur/demandes/" class="btn-outline">← Retour aux demandes</a>
        </div>

        <div class="chat-box" id="chatMessages">
            ${messagesHtml || '<p class="azur-empty">Aucun message pour le moment.</p>'}
        </div>

        ${
            isClosed
                ? `<div class="chat-closed">Cette demande a été réglée (${labelStatus(r.status)}). Le chat est maintenant fermé.</div>`
                : `<div class="chat-input-row">
                    <input type="text" id="chatInput" placeholder="Écris ton message...">
                    <button type="button" id="chatSendBtn" class="btn-blue-solid">Envoyer</button>
                </div>`
        }
    `;

    if (!isClosed) {
        const send = async () => {
            const input = document.getElementById('chatInput');
            const text = input.value.trim();
            if (!text || !currentUser) return;
            await setDoc(
                doc(db, 'servers', 'azur', 'requests', reqId),
                {
                    messages: arrayUnion({
                        from: 'player',
                        userId: currentUser.uid,
                        pseudo: pseudoOf(currentUser),
                        text,
                        at: new Date().toISOString()
                    })
                },
                { merge: true }
            );
            input.value = '';
            await renderChat();
        };
        document.getElementById('chatSendBtn')?.addEventListener('click', send);
        document.getElementById('chatInput')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') send();
        });
    }
}

function labelStatus(status) {
    if (status === 'accepted') return 'Acceptée';
    if (status === 'refused') return 'Refusée';
    return 'En attente';
}
