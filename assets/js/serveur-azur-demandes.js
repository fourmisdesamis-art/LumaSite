import {
    auth,
    db,
    onAuthStateChanged,
    doc,
    getDoc,
    setDoc,
    collection,
    getDocs,
    arrayUnion
} from '/assets/js/firebase-config.js';

let currentUser = null;

function getFormattedPseudo(user) {
    return (user.displayName || user.email.split('@')[0]).trim();
}

onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    await initDemandes();
});

async function initDemandes() {
    const catSelect = document.getElementById('requestCategorySelect');
    const typeSelect = document.getElementById('requestTypeSelect');
    const msg = document.getElementById('requestMsg');
    const myList = document.getElementById('myRequestsList');

    const catsSnap = await getDocs(collection(db, 'servers', 'azur', 'requestCategories'));
    const categories = [];
    catsSnap.forEach((d) => categories.push({ id: d.id, ...d.data() }));

    if (catSelect) {
        catSelect.innerHTML = categories.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
    }

    async function loadTypesForCategory(catId) {
        if (!catId || !typeSelect) return;
        const typesSnap = await getDocs(collection(db, 'servers', 'azur', 'requestCategories', catId, 'types'));
        const types = [];
        typesSnap.forEach((d) => types.push({ id: d.id, ...d.data() }));
        typeSelect.innerHTML = types.map((t) => `<option value="${t.id}">${t.name}</option>`).join('');
    }

    await loadTypesForCategory(catSelect?.value);
    catSelect?.addEventListener('change', () => loadTypesForCategory(catSelect.value));

    document.getElementById('createRequestBtn')?.addEventListener('click', async () => {
        if (!currentUser) {
            msg.textContent = 'Connecte-toi pour créer une demande.';
            msg.style.color = '#dc2626';
            return;
        }
        const categoryId = catSelect.value;
        const typeId = typeSelect.value;
        const message = document.getElementById('requestMessage').value.trim();
        if (!message) {
            msg.textContent = 'Explique ta demande.';
            msg.style.color = '#dc2626';
            return;
        }

        const catObj = categories.find((c) => c.id === categoryId);
        const typeSnap = await getDoc(doc(db, 'servers', 'azur', 'requestCategories', categoryId, 'types', typeId));
        const typeObj = typeSnap.exists() ? typeSnap.data() : { name: typeId };

        const reqId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'servers', 'azur', 'requests', reqId), {
            id: reqId,
            categoryId,
            categoryName: catObj?.name || categoryId,
            typeId,
            typeName: typeObj.name || typeId,
            pseudo: getFormattedPseudo(currentUser),
            userId: currentUser.uid,
            status: 'pending',
            createdAt: new Date().toISOString(),
            messages: [
                {
                    from: 'player',
                    pseudo: getFormattedPseudo(currentUser),
                    text: message,
                    at: new Date().toISOString()
                }
            ]
        });

        msg.textContent = 'Demande envoyée ! Un chat a été ouvert avec le staff.';
        msg.style.color = '#16a34a';
        document.getElementById('requestMessage').value = '';
        await loadMyRequests();
    });

    async function loadMyRequests() {
        if (!myList) return;
        if (!currentUser) {
            myList.innerHTML = '<p class="azur-empty">Connecte-toi pour voir tes demandes.</p>';
            return;
        }

        const snap = await getDocs(collection(db, 'servers', 'azur', 'requests'));
        const mine = [];
        snap.forEach((d) => {
            const data = d.data();
            if (data.userId === currentUser.uid) mine.push({ id: d.id, ...data });
        });

        if (!mine.length) {
            myList.innerHTML = '<p class="azur-empty">Aucune demande pour le moment.</p>';
            return;
        }

        myList.innerHTML = mine
            .map(
                (r) => `
            <div class="azur-card" style="margin-bottom:12px;">
                <strong>${r.typeName} · ${r.categoryName}</strong>
                <p style="font-size:0.84rem;color:#475569;margin:6px 0;">Statut : ${r.status}</p>
                <div class="request-chat" data-req="${r.id}">
                    ${(r.messages || [])
                        .map(
                            (m) => `
                        <div style="margin-bottom:6px;font-size:0.84rem;">
                            <strong>${m.pseudo || m.from} :</strong> ${m.text}
                        </div>`
                        )
                        .join('')}
                </div>
                <div style="display:flex;gap:8px;margin-top:10px;">
                    <input type="text" placeholder="Répondre..." data-reply-input="${r.id}" style="flex:1;height:36px;border-radius:10px;border:1px solid #dbe3f0;padding:0 10px;">
                    <button type="button" data-reply-btn="${r.id}" class="btn-blue-solid">Envoyer</button>
                </div>
            </div>`
            )
            .join('');

        myList.querySelectorAll('[data-reply-btn]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const reqId = btn.dataset.replyBtn;
                const input = myList.querySelector(`[data-reply-input="${reqId}"]`);
                const text = input.value.trim();
                if (!text) return;
                await setDoc(
                    doc(db, 'servers', 'azur', 'requests', reqId),
                    {
                        messages: arrayUnion({
                            from: 'player',
                            pseudo: getFormattedPseudo(currentUser),
                            text,
                            at: new Date().toISOString()
                        })
                    },
                    { merge: true }
                );
                input.value = '';
                await loadMyRequests();
            });
        });
    }

    await loadMyRequests();
}
