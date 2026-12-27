import {
    auth,
    db,
    onAuthStateChanged,
    doc,
    getDoc,
    setDoc,
    collection,
    getDocs
} from '/assets/js/firebase-config.js';

let currentUser = null;

onAuthStateChanged(auth, (user) => {
    currentUser = user;
    initDemandesPage();
});

async function initDemandesPage() {
    const catsEl = document.getElementById('demandesCats');
    const gridEl = document.getElementById('demandesGrid');
    const searchInput = document.getElementById('demandeSearchInput');
    const myListEl = document.getElementById('myDemandesList');

    let allTypes = [];
    let categories = [];

    // Charge les catégories et types de demandes
    const catsSnap = await getDocs(collection(db, 'servers', 'azur', 'requestCategories'));
    catsSnap.forEach((c) => {
        categories.push({ id: c.id, ...c.data() });
    });

    for (const c of categories) {
        const typesSnap = await getDocs(collection(db, 'servers', 'azur', 'requestCategories', c.id, 'types'));
        typesSnap.forEach((t) => {
            const data = t.data();
            allTypes.push({
                id: `${c.id}__${t.id}`,
                categoryId: c.id,
                categoryName: c.name,
                typeId: t.id,
                title: data.name || t.id,
                description: data.description || '',
                image: data.image || '/assets/img/GalactiqueUpdateMJ.png'
            });
        });
    }

    // Charge les demandes de l'utilisateur connecté
    async function loadMyRequests() {
        if (!myListEl) return;
        if (!currentUser) {
            myListEl.innerHTML = '<p class="azur-empty">Connecte-toi pour voir tes demandes.</p>';
            return;
        }

        const snap = await getDocs(collection(db, 'servers', 'azur', 'requests'));
        const mine = [];
        snap.forEach((d) => {
            const data = d.data();
            if (data.userId === currentUser.uid) mine.push({ id: d.id, ...data });
        });

        mine.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

        if (!mine.length) {
            myListEl.innerHTML = '<p class="azur-empty">Tu n’as aucune demande pour le moment.</p>';
            return;
        }

        myListEl.innerHTML = mine
            .map(
                (r) => `
            <a class="my-request-item" href="/serveurs/azur/demandes/chat/?id=${encodeURIComponent(r.id)}">
                <div class="my-request-main">
                    <strong>${r.typeName || 'Demande'}</strong>
                    <span>${r.categoryName || ''} · ${r.createdAt ? new Date(r.createdAt).toLocaleDateString('fr-FR') : ''}</span>
                </div>
                <span class="my-request-status ${r.status || 'pending'}">${labelStatus(r.status)}</span>
            </a>`
            )
            .join('');
    }

    function labelStatus(status) {
        if (status === 'accepted') return 'Acceptée';
        if (status === 'refused') return 'Refusée';
        return 'En attente';
    }

    // Boutons catégories
    if (catsEl) {
        catsEl.innerHTML = `<button class="dem-cat-btn active" data-cat="all">Tout <span>${allTypes.length}</span></button>`;
        categories.forEach((c) => {
            const count = allTypes.filter((t) => t.categoryId === c.id).length;
            const btn = document.createElement('button');
            btn.className = 'dem-cat-btn';
            btn.dataset.cat = c.id;
            btn.innerHTML = `${c.name} <span>${count}</span>`;
            catsEl.appendChild(btn);
        });

        catsEl.querySelectorAll('.dem-cat-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                catsEl.querySelectorAll('.dem-cat-btn').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                renderList(btn.dataset.cat, searchInput?.value || '');
            });
        });
    }

    function renderList(cat = 'all', q = '') {
        if (!gridEl) return;
        const term = q.toLowerCase().trim();
        const list = allTypes.filter((t) => {
            const matchCat = cat === 'all' || t.categoryId === cat;
            const matchText =
                !term ||
                t.title.toLowerCase().includes(term) ||
                t.description.toLowerCase().includes(term);
            return matchCat && matchText;
        });

        if (!list.length) {
            gridEl.innerHTML = '<p class="azur-empty">Aucune demande disponible.</p>';
            return;
        }

        gridEl.innerHTML = list
            .map(
                (t) => `
            <div class="dem-card" data-open="${t.id}">
                <div class="dem-card-banner" style="background-image:url('${t.image}');">
                    <span class="dem-card-icon">?</span>
                    <span class="dem-card-tag">${t.categoryName}</span>
                </div>
                <div class="dem-card-body">
                    <h3>${t.title}</h3>
                    <p>${t.description || 'Ouvrir pour remplir le formulaire de demande.'}</p>
                    <button type="button" class="dem-open-btn" data-open="${t.id}">
                        Ouvrir ›
                    </button>
                </div>
            </div>`
            )
            .join('');

        gridEl.querySelectorAll('[data-open]').forEach((el) => {
            el.addEventListener('click', async () => {
                const type = allTypes.find((t) => t.id === el.dataset.open);
                if (!type) return;
                await openRequestForm(type);
            });
        });
    }

    async function openRequestForm(type) {
        if (!currentUser) {
            window.location.href = '/login/';
            return;
        }

        const pseudo = (currentUser.displayName || currentUser.email.split('@')[0]).trim();
        const reqId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        await setDoc(doc(db, 'servers', 'azur', 'requests', reqId), {
            id: reqId,
            categoryId: type.categoryId,
            categoryName: type.categoryName,
            typeId: type.typeId,
            typeName: type.title,
            pseudo,
            userId: currentUser.uid,
            status: 'pending',
            createdAt: new Date().toISOString(),
            messages: []
        });

        window.location.href = `/serveurs/azur/demandes/chat/?id=${encodeURIComponent(reqId)}`;
    }

    searchInput?.addEventListener('input', () => {
        const activeCat = catsEl?.querySelector('.dem-cat-btn.active')?.dataset.cat || 'all';
        renderList(activeCat, searchInput.value);
    });

    await loadMyRequests();
    renderList('all', '');
}
