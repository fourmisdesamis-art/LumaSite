import {
    auth,
    db,
    onAuthStateChanged,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    collection,
    getDocs,
    arrayUnion
} from '/assets/js/firebase-config.js';
import { logAction } from '/assets/js/logger.js';
import {
    initAdminStore,
    adminCache,
    hasPermission,
    isHighAdmin,
    getMissingPermissionForCurrentPage,
    canManageAzurMedias,
    canViewAzurRequests,
    canReplyAzurRequests,
    canManageAzurRequestCategories
} from '/assets/js/admin-store.js';

const deniedEl = document.getElementById('accessDenied');
const appEl = document.getElementById('adminApp');
const path = window.location.pathname;

document.getElementById('backBtn')?.addEventListener('click', () => window.history.back());

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = '/login/'; return; }
    await initAdminStore(user);

    const missing = getMissingPermissionForCurrentPage();
    if (missing) {
        if (appEl) appEl.style.display = 'none';
        if (deniedEl) deniedEl.style.display = 'flex';
        return;
    }

    if (appEl) appEl.style.display = 'flex';
    if (deniedEl) deniedEl.style.display = 'none';

    // Infos utilisateur sidebar/topbar
    const pseudo = adminCache.profile.pseudo || user.displayName || user.email.split('@')[0];
    const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setText('sidebarPseudo', pseudo);
    setText('sidebarEmail', user.email);
    setText('topbarPseudo', pseudo);

    if (path.includes('/admin/azur/medias')) await initAzurMedias();
    else if (path.includes('/admin/azur/requests')) await initAzurRequests();
    else await initAzurOverview();
});

async function initAzurOverview() {
    // Placeholder stats API
}

// ===== MÉDIAS & LIENS =====
async function initAzurMedias() {
    if (!canManageAzurMedias()) return;
    const mediaList = document.getElementById('adminMediaList');
    const linkList = document.getElementById('adminLinkList');

    async function loadServerDoc() {
        const snap = await getDoc(doc(db, 'servers', 'azur'));
        return snap.exists() ? snap.data() : {};
    }

    async function render() {
        const data = await loadServerDoc();
        const media = data.media || [];
        const links = data.links || [];

        if (mediaList) {
            mediaList.innerHTML = !media.length
                ? '<p class="admin-empty">Aucun média enregistré.</p>'
                : media.map((m, i) => `
                    <div class="grade-row">
                        <div class="grade-meta"><strong>${m.title || 'Sans titre'}</strong><span class="grade-sub">${m.type || 'lien'} · ${m.url || ''}</span></div>
                        <div class="grade-actions"><button class="grade-delete" data-media-del="${i}" type="button">Supprimer</button></div>
                    </div>`).join('');

            mediaList.querySelectorAll('[data-media-del]').forEach((btn) => {
                btn.addEventListener('click', async () => {
                    const data = await loadServerDoc();
                    const media = [...(data.media || [])];
                    media.splice(Number(btn.dataset.mediaDel), 1);
                    await setDoc(doc(db, 'servers', 'azur'), { media }, { merge: true });
                    await logAction('server.media.delete', 'Média supprimé sur Azur');
                    await render();
                });
            });
        }

        if (linkList) {
            linkList.innerHTML = !links.length
                ? '<p class="admin-empty">Aucun lien enregistré.</p>'
                : links.map((l, i) => `
                    <div class="grade-row">
                        <div class="grade-meta"><strong>${l.label || 'Lien'}</strong><span class="grade-sub">${l.url || ''}</span></div>
                        <div class="grade-actions"><button class="grade-delete" data-link-del="${i}" type="button">Supprimer</button></div>
                    </div>`).join('');

            linkList.querySelectorAll('[data-link-del]').forEach((btn) => {
                btn.addEventListener('click', async () => {
                    const data = await loadServerDoc();
                    const links = [...(data.links || [])];
                    links.splice(Number(btn.dataset.linkDel), 1);
                    await setDoc(doc(db, 'servers', 'azur'), { links }, { merge: true });
                    await logAction('server.link.delete', 'Lien supprimé sur Azur');
                    await render();
                });
            });
        }
    }

    document.getElementById('addMediaBtn')?.addEventListener('click', async () => {
        if (!canManageAzurMedias()) return;
        const type = document.getElementById('mediaTypeInput').value;
        const title = document.getElementById('mediaTitleInput').value.trim();
        const url = document.getElementById('mediaUrlInput').value.trim();
        const msg = document.getElementById('mediaMsg');
        if (!title || !url) { msg.textContent = 'Titre et URL obligatoires.'; msg.style.color = '#dc2626'; return; }
        const data = await loadServerDoc();
        const media = [...(data.media || []), { type, title, url }];
        await setDoc(doc(db, 'servers', 'azur'), { media }, { merge: true });
        await logAction('server.media.add', `Média ajouté : ${title}`);
        msg.textContent = 'Média ajouté.'; msg.style.color = '#16a34a';
        document.getElementById('mediaTitleInput').value = '';
        document.getElementById('mediaUrlInput').value = '';
        await render();
    });

    document.getElementById('addLinkBtn')?.addEventListener('click', async () => {
        if (!canManageAzurMedias()) return;
        const label = document.getElementById('linkLabelInput').value.trim();
        const url = document.getElementById('linkUrlInput').value.trim();
        const msg = document.getElementById('linkMsg');
        if (!label || !url) { msg.textContent = 'Titre et URL obligatoires.'; msg.style.color = '#dc2626'; return; }
        const data = await loadServerDoc();
        const links = [...(data.links || []), { label, url }];
        await setDoc(doc(db, 'servers', 'azur'), { links }, { merge: true });
        await logAction('server.link.add', `Lien ajouté : ${label}`);
        msg.textContent = 'Lien ajouté.'; msg.style.color = '#16a34a';
        document.getElementById('linkLabelInput').value = '';
        document.getElementById('linkUrlInput').value = '';
        await render();
    });

    await render();
}

// ===== DEMANDES & CATÉGORIES + CHAT =====
async function initAzurRequests() {
    if (!canViewAzurRequests()) return;
    const categoriesList = document.getElementById('categoriesList');
    const requestsList = document.getElementById('requestsList');
    const params = new URLSearchParams(window.location.search);
    const chatId = params.get('chat');

    async function renderCategoriesAndRequests() {
        const snap = await getDocs(collection(db, 'servers', 'azur', 'requestCategories'));
        const cats = [];
        snap.forEach((d) => cats.push({ id: d.id, ...d.data() }));

        if (categoriesList) {
            if (!cats.length) categoriesList.innerHTML = '<p class="admin-empty">Aucune catégorie.</p>';
            else {
                categoriesList.innerHTML = '';
                for (const c of cats) {
                    const typesSnap = await getDocs(collection(db, 'servers', 'azur', 'requestCategories', c.id, 'types'));
                    const types = [];
                    typesSnap.forEach((t) => types.push({ id: t.id, ...t.data() }));

                    const div = document.createElement('div');
                    div.className = 'grade-row';
                    div.innerHTML = `
                        <div class="grade-meta"><strong>${c.name}</strong><span class="grade-sub">${types.map((t) => t.name).join(', ') || 'Aucun type'}</span></div>
                        <div class="grade-actions">
                            ${canManageAzurRequestCategories() ? `<button class="grade-edit" data-add-type="${c.id}" type="button">+ Type</button><button class="grade-delete" data-del-cat="${c.id}" type="button">Supprimer</button>` : ''}
                        </div>`;
                    categoriesList.appendChild(div);
                }

                categoriesList.querySelectorAll('[data-add-type]').forEach((btn) => {
                    btn.addEventListener('click', async () => {
                        const name = prompt('Nom du type de demande (ex : Demande de remboursement)');
                        if (!name) return;
                        const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                        await setDoc(doc(db, 'servers', 'azur', 'requestCategories', btn.dataset.addType, 'types', id), { name });
                        await logAction('server.request.type.add', `Type de demande ajouté : ${name}`);
                        await renderCategoriesAndRequests();
                    });
                });

                categoriesList.querySelectorAll('[data-del-cat]').forEach((btn) => {
                    btn.addEventListener('click', async () => {
                        if (!confirm('Supprimer cette catégorie ?')) return;
                        await deleteDoc(doc(db, 'servers', 'azur', 'requestCategories', btn.dataset.delCat));
                        await logAction('server.request.category.delete', `Catégorie supprimée : ${btn.dataset.delCat}`);
                        await renderCategoriesAndRequests();
                    });
                });
            }
        }

        const reqSnap = await getDocs(collection(db, 'servers', 'azur', 'requests'));
        const requests = [];
        reqSnap.forEach((d) => requests.push({ id: d.id, ...d.data() }));
        requests.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

        if (requestsList) {
            if (!requests.length) requestsList.innerHTML = '<p class="admin-empty">Aucune demande ouverte.</p>';
            else {
                requestsList.innerHTML = '';
                for (const r of requests) {
                    const row = document.createElement('div');
                    row.className = 'grade-row';
                    row.innerHTML = `
                        <div class="grade-meta"><strong>${r.typeName || 'Demande'} · ${r.pseudo || 'Joueur'}</strong><span class="grade-sub">${r.categoryName || ''} · Statut : ${r.status || 'pending'}</span></div>
                        <div class="grade-actions"><button class="grade-edit" data-open-chat="${r.id}" type="button">Ouvrir le chat</button></div>`;
                    requestsList.appendChild(row);
                }

                requestsList.querySelectorAll('[data-open-chat]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        window.location.href = `/admin/azur/requests/?chat=${encodeURIComponent(btn.dataset.openChat)}`;
                    });
                });
            }
        }

        if (chatId) await renderStaffChat(chatId);
    }

    async function renderStaffChat(reqId) {
        let container = document.getElementById('staffChatBox');
        if (!container) {
            container = document.createElement('div');
            container.id = 'staffChatBox';
            container.className = 'admin-card';
            document.querySelector('.admin-content-area')?.appendChild(container);
        }

        const snap = await getDoc(doc(db, 'servers', 'azur', 'requests', reqId));
        if (!snap.exists()) { container.innerHTML = '<p class="admin-empty">Demande introuvable.</p>'; return; }
        const r = snap.data();

        container.innerHTML = `
            <h3>Chat de la demande — ${r.pseudo || 'Joueur'}</h3>
            <p style="font-size:0.82rem;color:#64748b;margin-bottom:10px;">${r.typeName || ''} · ${r.categoryName || ''}</p>
            <div id="staffChatMessages" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
                ${(r.messages || []).map((m) => `
                    <div style="padding:10px 12px;border-radius:10px;background:${m.from === 'staff' ? '#e0edff' : '#f8fbff'};border:1px solid #dbe3f0;font-size:0.86rem;">
                        <strong>${m.pseudo || (m.from === 'staff' ? 'Staff' : 'Joueur')} :</strong> ${m.text}
                    </div>`).join('')}
            </div>
            ${canReplyAzurRequests() ? `
            <div style="display:flex;gap:8px;margin-bottom:14px;">
                <input type="text" id="staffReplyInput" placeholder="Répondre au joueur..." style="flex:1;height:38px;border-radius:10px;border:1px solid #dbe3f0;padding:0 12px;">
                <button type="button" id="staffReplyBtn" class="btn-blue-solid">Envoyer</button>
            </div>` : ''}
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${canReplyAzurRequests() ? `
                <button type="button" class="btn-blue-solid" id="statusAccept">Accepter</button>
                <button type="button" class="btn-outline" id="statusRefuse">Refuser</button>
                <button type="button" class="btn-outline" id="statusPending">En attente d’éléments</button>` : ''}
            </div>
        `;

        document.getElementById('staffReplyBtn')?.addEventListener('click', async () => {
            const input = document.getElementById('staffReplyInput');
            const text = input.value.trim();
            if (!text) return;
            await setDoc(doc(db, 'servers', 'azur', 'requests', reqId), {
                messages: arrayUnion({
                    from: 'staff',
                    pseudo: adminCache.profile.pseudo || 'Staff',
                    text,
                    at: new Date().toISOString()
                })
            }, { merge: true });
            await logAction('server.request.reply', `Réponse envoyée sur la demande ${reqId}`);
            input.value = '';
            await renderStaffChat(reqId);
        });

        document.getElementById('statusAccept')?.addEventListener('click', async () => {
            await updateDoc(doc(db, 'servers', 'azur', 'requests', reqId), { status: 'accepted' });
            await logAction('server.request.status', `Demande ${reqId} acceptée`);
            await renderStaffChat(reqId);
        });
        document.getElementById('statusRefuse')?.addEventListener('click', async () => {
            await updateDoc(doc(db, 'servers', 'azur', 'requests', reqId), { status: 'refused' });
            await logAction('server.request.status', `Demande ${reqId} refusée`);
            await renderStaffChat(reqId);
        });
        document.getElementById('statusPending')?.addEventListener('click', async () => {
            await updateDoc(doc(db, 'servers', 'azur', 'requests', reqId), { status: 'pending' });
            await logAction('server.request.status', `Demande ${reqId} en attente d’éléments`);
            await renderStaffChat(reqId);
        });
    }

    document.getElementById('createCategoryBtn')?.addEventListener('click', async () => {
        if (!canManageAzurRequestCategories()) return;
        const nameInput = document.getElementById('categoryNameInput');
        const msg = document.getElementById('categoryMsg');
        const name = nameInput.value.trim();
        if (!name) { msg.textContent = 'Nom requis.'; msg.style.color = '#dc2626'; return; }
        const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        await setDoc(doc(db, 'servers', 'azur', 'requestCategories', id), { name });
        await logAction('server.request.category.create', `Catégorie créée : ${name}`);
        nameInput.value = '';
        msg.textContent = 'Catégorie créée.'; msg.style.color = '#16a34a';
        await renderCategoriesAndRequests();
    });

    await renderCategoriesAndRequests();
}
