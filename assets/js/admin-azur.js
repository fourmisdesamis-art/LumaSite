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
import { extractHeadFromSkin } from '/assets/js/skin-utils.js';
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
    canManageAzurRequestCategories,
    canViewLogs,
    getCreatableServers
} from '/assets/js/admin-store.js';

const deniedEl = document.getElementById('accessDenied');
const appEl = document.getElementById('adminApp');
const path = window.location.pathname;

const IMGBB_API_KEY = "24caa6941630a33005bf7375722ad310";

document.getElementById('backBtn')?.addEventListener('click', () => window.history.back());

async function uploadToImgBB(file) {
    const formData = new FormData();
    formData.append('image', file);
    const res = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
        method: 'POST',
        body: formData
    });
    const json = await res.json();
    if (!json.success) throw new Error('Upload ImgBB échoué');
    return json.data.url;
}

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = '/login/';
        return;
    }
    await initAdminStore(user);

    const missing = getMissingPermissionForCurrentPage();
    if (missing) {
        if (appEl) appEl.style.display = 'none';
        if (deniedEl) deniedEl.style.display = 'flex';
        return;
    }

    if (appEl) appEl.style.display = 'flex';
    if (deniedEl) deniedEl.style.display = 'none';

    const pseudo = adminCache.profile.pseudo || user.displayName || user.email.split('@')[0];
    const email = adminCache.profile.email || user.email;

    const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };
    setText('sidebarPseudo', pseudo);
    setText('sidebarEmail', email);
    setText('topbarPseudo', pseudo);

    const avatarEls = [
        document.getElementById('sidebarAvatar'),
        document.getElementById('topbarAvatar')
    ];
    avatarEls.forEach((el) => {
        if (el) el.textContent = pseudo.charAt(0).toUpperCase();
    });

    if (adminCache.profile.activeSkin) {
        const headUrl = await extractHeadFromSkin(adminCache.profile.activeSkin);
        avatarEls.forEach((el) => {
            if (el) el.innerHTML = `<img src="${headUrl}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;image-rendering:pixelated;">`;
        });
    }

    document.querySelectorAll('.sidebar-link').forEach((link) => {
        const href = link.getAttribute('href') || '';
        let allowed = true;
        if (href.includes('/admin/grade')) {
            allowed = isHighAdmin() || hasPermission('manage grades') || getCreatableServers().length > 0;
        } else if (href.includes('/admin/members')) {
            allowed = isHighAdmin() || hasPermission('manage members') || hasPermission('manage grades');
        } else if (href.includes('/admin/articles')) {
            allowed = isHighAdmin() || hasPermission('create article') || hasPermission('manage articles');
        } else if (href.includes('/admin/reserve')) {
            allowed = isHighAdmin() || hasPermission('manage grades');
        } else if (href.includes('/admin/logs')) {
            allowed = canViewLogs();
        } else if (href.includes('/admin/azur')) {
            allowed = isHighAdmin() || hasPermission('view azur panel') || hasPermission('manage server');
        }
        link.style.display = allowed ? 'flex' : 'none';
    });

    if (path.includes('/admin/azur/accueil')) await initAzurAccueil();
    else if (path.includes('/admin/azur/medias')) await initAzurMedias();
    else if (path.includes('/admin/azur/requests')) await initAzurRequests();
    else await initAzurOverview();
});

async function initAzurOverview() {}

// ===== ACCUEIL AZUR =====
async function initAzurAccueil() {
    const descInput = document.getElementById('azurDescriptionInput');
    const cardImgInput = document.getElementById('azurCardImageInput');
    const cardImgFile = document.getElementById('azurCardImageFile');
    const cardPreview = document.getElementById('azurCardImagePreview');
    const bgImgInput = document.getElementById('azurBgImageInput');
    const bgImgFile = document.getElementById('azurBgImageFile');
    const bgPreview = document.getElementById('azurBgImagePreview');
    const saveBtn = document.getElementById('saveAzurAccueilBtn');
    const msg = document.getElementById('azurAccueilMsg');

    const snap = await getDoc(doc(db, 'servers', 'azur'));
    const data = snap.exists() ? snap.data() : {};

    if (descInput) descInput.value = data.description || '';
    if (cardImgInput) cardImgInput.value = data.cardImage || '';
    if (bgImgInput) bgImgInput.value = data.backgroundImage || '';

    if (cardPreview && data.cardImage) {
        cardPreview.src = data.cardImage;
        cardPreview.style.display = 'block';
    }
    if (bgPreview && data.backgroundImage) {
        bgPreview.src = data.backgroundImage;
        bgPreview.style.display = 'block';
    }

    cardImgInput?.addEventListener('input', () => {
        if (cardImgInput.value.trim() && cardPreview) {
            cardPreview.src = cardImgInput.value.trim();
            cardPreview.style.display = 'block';
        }
    });

    bgImgInput?.addEventListener('input', () => {
        if (bgImgInput.value.trim() && bgPreview) {
            bgPreview.src = bgImgInput.value.trim();
            bgPreview.style.display = 'block';
        }
    });

    cardImgFile?.addEventListener('change', async () => {
        const file = cardImgFile.files[0];
        if (!file) return;
        try {
            msg.textContent = 'Upload image du serveur...';
            msg.style.color = '#64748b';
            const url = await uploadToImgBB(file);
            cardImgInput.value = url;
            cardPreview.src = url;
            cardPreview.style.display = 'block';
            msg.textContent = 'Image du serveur uploadée.';
            msg.style.color = '#16a34a';
        } catch (err) {
            console.error(err);
            msg.textContent = 'Erreur upload image du serveur.';
            msg.style.color = '#dc2626';
        }
    });

    bgImgFile?.addEventListener('change', async () => {
        const file = bgImgFile.files[0];
        if (!file) return;
        try {
            msg.textContent = 'Upload image de fond...';
            msg.style.color = '#64748b';
            const url = await uploadToImgBB(file);
            bgImgInput.value = url;
            bgPreview.src = url;
            bgPreview.style.display = 'block';
            msg.textContent = 'Image de fond uploadée.';
            msg.style.color = '#16a34a';
        } catch (err) {
            console.error(err);
            msg.textContent = 'Erreur upload image de fond.';
            msg.style.color = '#dc2626';
        }
    });

    saveBtn?.addEventListener('click', async () => {
        try {
            await setDoc(doc(db, 'servers', 'azur'), {
                description: descInput.value.trim(),
                cardImage: cardImgInput.value.trim(),
                backgroundImage: bgImgInput.value.trim()
            }, { merge: true });
            await logAction('server.accueil.update', 'Accueil Azur mis à jour');
            msg.textContent = 'Enregistré !';
            msg.style.color = '#16a34a';
        } catch (err) {
            console.error(err);
            msg.textContent = 'Erreur lors de l’enregistrement.';
            msg.style.color = '#dc2626';
        }
    });
}

// ===== MÉDIAS & LIENS =====
async function initAzurMedias() {
    if (!canManageAzurMedias()) return;
    const channelsList = document.getElementById('adminChannelsList');
    const linkList = document.getElementById('adminLinkList');

    async function loadServerDoc() {
        const snap = await getDoc(doc(db, 'servers', 'azur'));
        return snap.exists() ? snap.data() : {};
    }

    async function render() {
        const data = await loadServerDoc();
        const channels = data.channels || [];
        const links = data.links || [];

        if (channelsList) {
            channelsList.innerHTML = !channels.length
                ? '<p class="admin-empty">Aucune chaîne enregistrée.</p>'
                : channels
                      .map(
                          (c, i) => `
                    <div class="grade-row">
                        <div class="grade-meta"><strong>${c.name || c.type}</strong><span class="grade-sub">${c.type} · ${c.url}</span></div>
                        <div class="grade-actions"><button class="grade-delete" data-channel-del="${i}" type="button">Supprimer</button></div>
                    </div>`
                      )
                      .join('');

            channelsList.querySelectorAll('[data-channel-del]').forEach((btn) => {
                btn.addEventListener('click', async () => {
                    const data = await loadServerDoc();
                    const channels = [...(data.channels || [])];
                    channels.splice(Number(btn.dataset.channelDel), 1);
                    await setDoc(doc(db, 'servers', 'azur'), { channels }, { merge: true });
                    await logAction('server.channel.delete', 'Chaîne supprimée sur Azur');
                    await render();
                });
            });
        }

        if (linkList) {
            linkList.innerHTML = !links.length
                ? '<p class="admin-empty">Aucun lien enregistré.</p>'
                : links
                      .map(
                          (l, i) => `
                    <div class="grade-row">
                        <div class="grade-meta"><strong>${l.label}</strong><span class="grade-sub">${l.url}</span></div>
                        <div class="grade-actions"><button class="grade-delete" data-link-del="${i}" type="button">Supprimer</button></div>
                    </div>`
                      )
                      .join('');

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

    document.getElementById('addChannelBtn')?.addEventListener('click', async () => {
        const type = document.getElementById('channelTypeInput').value;
        const name = document.getElementById('channelNameInput').value.trim();
        const url = document.getElementById('channelUrlInput').value.trim();
        const msg = document.getElementById('channelMsg');
        if (!name || !url) {
            msg.textContent = 'Nom et URL requis.';
            msg.style.color = '#dc2626';
            return;
        }
        const data = await loadServerDoc();
        const channels = [...(data.channels || []), { type, name, url }];
        await setDoc(doc(db, 'servers', 'azur'), { channels }, { merge: true });
        await logAction('server.channel.add', `Chaîne ajoutée : ${name}`);
        msg.textContent = 'Chaîne ajoutée.';
        msg.style.color = '#16a34a';
        document.getElementById('channelNameInput').value = '';
        document.getElementById('channelUrlInput').value = '';
        await render();
    });

    document.getElementById('addLinkBtn')?.addEventListener('click', async () => {
        const label = document.getElementById('linkLabelInput').value.trim();
        const url = document.getElementById('linkUrlInput').value.trim();
        const msg = document.getElementById('linkMsg');
        if (!label || !url) {
            msg.textContent = 'Titre et URL requis.';
            msg.style.color = '#dc2626';
            return;
        }
        const data = await loadServerDoc();
        const links = [...(data.links || []), { label, url }];
        await setDoc(doc(db, 'servers', 'azur'), { links }, { merge: true });
        await logAction('server.link.add', `Lien ajouté : ${label}`);
        msg.textContent = 'Lien ajouté.';
        msg.style.color = '#16a34a';
        document.getElementById('linkLabelInput').value = '';
        document.getElementById('linkUrlInput').value = '';
        await render();
    });

    await render();
}

// ===== DEMANDES + CHAT STAFF =====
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
                            ${
                                canManageAzurRequestCategories()
                                    ? `<button class="grade-edit" data-add-type="${c.id}" type="button">+ Type</button><button class="grade-delete" data-del-cat="${c.id}" type="button">Supprimer</button>`
                                    : ''
                            }
                        </div>`;
                    categoriesList.appendChild(div);
                }
                categoriesList.querySelectorAll('[data-add-type]').forEach((btn) => {
                    btn.addEventListener('click', async () => {
                        const name = prompt('Nom du type de demande');
                        if (!name) return;
                        const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                        await setDoc(doc(db, 'servers', 'azur', 'requestCategories', btn.dataset.addType, 'types', id), { name });
                        await renderCategoriesAndRequests();
                    });
                });
                categoriesList.querySelectorAll('[data-del-cat]').forEach((btn) => {
                    btn.addEventListener('click', async () => {
                        if (!confirm('Supprimer cette catégorie ?')) return;
                        await deleteDoc(doc(db, 'servers', 'azur', 'requestCategories', btn.dataset.delCat));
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
        if (!snap.exists()) {
            container.innerHTML = '<p class="admin-empty">Demande introuvable.</p>';
            return;
        }
        const r = snap.data();
        const isClosed = r.status === 'accepted' || r.status === 'refused' || r.status === 'closed';

        container.innerHTML = `
            <h3>Chat de la demande — ${r.pseudo || 'Joueur'}</h3>
            <p style="font-size:0.82rem;color:#64748b;margin-bottom:10px;">${r.typeName || ''} · ${r.categoryName || ''}</p>
            <div id="staffChatMessages" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
                ${(r.messages || [])
                    .map(
                        (m) => `
                    <div style="padding:10px 12px;border-radius:10px;background:${m.from === 'staff' ? '#e0edff' : '#f8fbff'};border:1px solid #dbe3f0;font-size:0.86rem;">
                        <strong>${m.pseudo || (m.from === 'staff' ? 'Staff' : 'Joueur')} :</strong> ${m.text}
                    </div>`
                    )
                    .join('')}
            </div>
            ${
                !isClosed && canReplyAzurRequests()
                    ? `
            <div style="display:flex;gap:8px;margin-bottom:14px;">
                <input type="text" id="staffReplyInput" placeholder="Répondre au joueur..." style="flex:1;height:38px;border-radius:10px;border:1px solid #dbe3f0;padding:0 12px;">
                <button type="button" id="staffReplyBtn" class="btn-blue-solid">Envoyer</button>
            </div>`
                    : ''
            }
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${
                    canReplyAzurRequests()
                        ? `
                <button type="button" class="btn-blue-solid" id="statusAccept">Accepter</button>
                <button type="button" class="btn-outline" id="statusRefuse">Refuser</button>
                <button type="button" class="btn-outline" id="statusPending">En attente d’éléments</button>
                <button type="button" class="btn-outline" id="statusClosed">Fermer la demande</button>`
                        : ''
                }
            </div>
        `;

        document.getElementById('staffReplyBtn')?.addEventListener('click', async () => {
            const input = document.getElementById('staffReplyInput');
            const text = input.value.trim();
            if (!text) return;
            await setDoc(
                doc(db, 'servers', 'azur', 'requests', reqId),
                {
                    messages: arrayUnion({
                        from: 'staff',
                        pseudo: adminCache.profile.pseudo || 'Staff',
                        text,
                        at: new Date().toISOString()
                    })
                },
                { merge: true }
            );
            input.value = '';
            await renderStaffChat(reqId);
        });

        document.getElementById('statusAccept')?.addEventListener('click', async () => {
            await updateDoc(doc(db, 'servers', 'azur', 'requests', reqId), { status: 'accepted' });
            await renderStaffChat(reqId);
        });
        document.getElementById('statusRefuse')?.addEventListener('click', async () => {
            await updateDoc(doc(db, 'servers', 'azur', 'requests', reqId), { status: 'refused' });
            await renderStaffChat(reqId);
        });
        document.getElementById('statusPending')?.addEventListener('click', async () => {
            await updateDoc(doc(db, 'servers', 'azur', 'requests', reqId), { status: 'pending' });
            await renderStaffChat(reqId);
        });
        document.getElementById('statusClosed')?.addEventListener('click', async () => {
            await updateDoc(doc(db, 'servers', 'azur', 'requests', reqId), { status: 'closed' });
            await renderStaffChat(reqId);
        });
    }

    document.getElementById('createCategoryBtn')?.addEventListener('click', async () => {
        if (!canManageAzurRequestCategories()) return;
        const nameInput = document.getElementById('categoryNameInput');
        const msg = document.getElementById('categoryMsg');
        const name = nameInput.value.trim();
        if (!name) {
            msg.textContent = 'Nom requis.';
            msg.style.color = '#dc2626';
            return;
        }
        const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        await setDoc(doc(db, 'servers', 'azur', 'requestCategories', id), { name });
        nameInput.value = '';
        msg.textContent = 'Catégorie créée.';
        msg.style.color = '#16a34a';
        await renderCategoriesAndRequests();
    });

    await renderCategoriesAndRequests();
}
