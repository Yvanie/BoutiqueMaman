
//const SUPABASE_URL = "https://tnjxqiwtpxdtzmizuqhx.supabase.co/rest/v1/";
const SUPABASE_URL = "https://tnjxqiwtpxdtzmizuqhx.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRuanhxaXd0cHhkdHptaXp1cWh4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMzNzc1MDAsImV4cCI6MjA5ODk1MzUwMH0.Sfsj0wILATpRwXVGY4ppCPkmDNHqXbQJolWe1Yx_ceo";

const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Variables globales de l'application
let listeProduits = [];
let idProduitEnModification = null;
let pageActuelle = 1;
const articlesParPage = 10;
let rechercheTerme = "";

// Sélection automatique des éléments HTML
const formStock = document.getElementById('form-stock');
const formVente = document.getElementById('form-vente');
const selectProduit = document.getElementById('select-produit');
const tableauStock = document.getElementById('tableau-stock');
const tableauVentes = document.getElementById('tableau-ventes');
const searchStock = document.getElementById('search-stock');

// ==========================================
// 1. LANCEMENT ET CHARGEMENT DES DONNÉES
// ==========================================
async function initialiserApplication() {
    try {
        await chargerDonneesProduits();
        if (tableauVentes) {
            await chargerHistoriqueVentes();
        }
    } catch (err) {
        console.error("Erreur d'initialisation :", err);
    }
}

async function chargerDonneesProduits() {
    let { data: produits, error } = await _supabase
        .from('produits')
        .select('*')
        .order('nom', { ascending: true });

    if (error) {
        alert("Erreur Supabase (Lecture Stock) : " + error.message);
        return;
    }

    listeProduits = produits || [];
    if (tableauStock) filtrerEtAfficherStock();
    if (selectProduit) rafraichirListeDeroulanteVentes();
}

// ==========================================
// 2. LOGIQUE DE L'ESPACE CAISSE (VENDEUSE)
// ==========================================
function rafraichirListeDeroulanteVentes() {
    if (!selectProduit) return;
    selectProduit.innerHTML = '<option value="">-- Sélectionner l\'article --</option>';
    
    listeProduits.forEach(prod => {
        if (prod.quantite > 0) {
            selectProduit.innerHTML += `
                <option value="${prod.id}">${prod.nom} (Taille: ${prod.taille || 'N/A'}) — Stock : ${prod.quantite} pcs</option>
            `;
        }
    });
}

if (formVente) {
    formVente.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const idProduit = parseInt(selectProduit.value);
        const qteVendue = parseInt(document.getElementById('quantite-vente').value);
        
        if (!idProduit) {
            alert("Veuillez sélectionner un article !");
            return;
        }

        const produit = listeProduits.find(p => p.id === idProduit);
        
        if (!produit) { 
            alert("Article introuvable !"); 
            return; 
        }
        
        if (produit.quantite < qteVendue) { 
            alert(`Stock insuffisant ! Il ne reste que ${produit.quantite} pièces.`); 
            return; 
        }
        
        // Calcul strict du stock décroissant
        const stockAvantVente = produit.quantite;
        const nouveauStock = stockAvantVente - qteVendue;
        const totalVente = produit.prix * qteVendue;
        
        // A. Mise à jour de la nouvelle quantité dans la table 'produits'
        const { error: errorStock } = await _supabase
            .from('produits')
            .update({ quantite: nouveauStock })
            .eq('id', idProduit);
            
        // B. Enregistrement de la vente dans la table 'ventes' avec description du stock
        const { error: errorVente } = await _supabase
            .from('ventes')
            .insert([{ 
                matricule: produit.matricule, 
                produit_nom: produit.nom, 
                taille: produit.taille, 
                quantite_vendue: qteVendue, 
                total: totalVente,
                // On utilise le champ "notes" ou "description" s'il existe pour fixer l'état du stock. 
                // Pour éviter tout bug de colonne manquante, on va aussi enregistrer une description textuelle propre.
                description: `Stock initial : ${stockAvantVente} pcs | Restant après cette vente : ${nouveauStock} pcs`
            }]);
            
        if (errorStock || errorVente) { 
            alert("Erreur lors de la validation : " + (errorStock?.message || errorVente?.message)); 
        } else { 
            alert(`✅ Vente réussie ! Le stock passe de ${stockAvantVente} à ${nouveauStock} pcs.`); 
            formVente.reset(); 
            await initialiserApplication(); 
        }
    });
}

// ==========================================
// 3. LOGIQUE DE L'ESPACE ADMIN (PATRONNE)
// ==========================================
function filtrerEtAfficherStock() {
    if (!tableauStock) return;

    let produitsFiltres = listeProduits.filter(prod => {
        const nom = prod.nom ? prod.nom.toLowerCase() : "";
        const matricule = prod.matricule ? prod.matricule.toLowerCase() : "";
        const terme = rechercheTerme ? rechercheTerme.toLowerCase() : "";
        return nom.includes(terme) || matricule.includes(terme);
    });

    const totalArticles = produitsFiltres.length;
    const totalPages = Math.ceil(totalArticles / articlesParPage) || 1;
    if (pageActuelle > totalPages) pageActuelle = totalPages;

    const indexDebut = (pageActuelle - 1) * articlesParPage;
    const indexFin = Math.min(indexDebut + articlesParPage, totalArticles);
    const produitsPage = produitsFiltres.slice(indexDebut, indexFin);

    tableauStock.innerHTML = "";
    produitsPage.forEach(prod => {
        const alerteStock = prod.quantite <= 3 ? "table-danger text-danger fw-bold" : "";
        const statutBadge = prod.quantite <= 3 ? 
            `<span class="badge bg-danger">⚠️ Bas</span>` : `<span class="badge bg-success">✓ OK</span>`;

        const prixAffiche = prod.prix ? parseInt(prod.prix).toLocaleString() : "0";

        tableauStock.innerHTML += `
            <tr class="${alerteStock}">
                <td><code>${prod.matricule || ''}</code></td>
                <td class="fw-semibold text-start">${prod.nom || ''}</td>
                <td><span class="badge bg-secondary">${prod.taille || ''}</span></td>
                <td>${prixAffiche} FCFA</td>
                <td class="fw-bold">${prod.quantite || 0} pcs</td>
                <td>${statutBadge}</td>
                <td><button type="button" class="btn btn-sm btn-outline-primary py-0" onclick="preparerModification(${prod.id})">✏️ Modifier</button></td>
            </tr>
        `;
    });

    if(document.getElementById('info-pagination')) {
        document.getElementById('info-pagination').innerText = totalArticles > 0 ? 
            `Affichage ${indexDebut + 1}-${indexFin} sur ${totalArticles}` : "Aucun article";
        document.getElementById('btn-prev').disabled = pageActuelle === 1;
        document.getElementById('btn-next').disabled = pageActuelle === totalPages || totalArticles === 0;
    }
}

if (formStock) {
    formStock.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const matricule = document.getElementById('matricule-produit').value.trim();
        const nom = document.getElementById('nom-produit').value.trim();
        const categorie = document.getElementById('categorie-produit').value;
        const taille = document.getElementById('taille-produit').value.trim();
        const prix = parseFloat(document.getElementById('prix-produit').value);
        const quantite = parseInt(document.getElementById('quantite-produit').value);

        if (idProduitEnModification) {
            let { error } = await _supabase
                .from('produits')
                .update({ matricule, nom, categorie, taille, prix, quantite })
                .eq('id', idProduitEnModification);

            if (error) {
                alert("Erreur lors de la modification : " + error.message);
            } else {
                alert("Article modifié avec succès !");
                annulerModification();
                await initialiserApplication();
            }
        } else {
            let { error } = await _supabase
                .from('produits')
                .insert([{ matricule, nom, categorie, taille, prix, quantite }]);

            if (error) {
                alert("Erreur lors de l'enregistrement du stock : " + error.message);
            } else {
                alert("Nouvel article enregistré avec succès !");
                formStock.reset();
                await initialiserApplication();
            }
        }
    });
}

window.preparerModification = function(id) {
    const prod = listeProduits.find(p => p.id === id);
    if (!prod) return;

    idProduitEnModification = prod.id;
    
    document.getElementById('matricule-produit').value = prod.matricule || '';
    document.getElementById('nom-produit').value = prod.nom || '';
    document.getElementById('categorie-produit').value = prod.categorie || 'Vêtements';
    document.getElementById('taille-produit').value = prod.taille || '';
    document.getElementById('prix-produit').value = prod.prix || 0;
    document.getElementById('quantite-produit').value = prod.quantite || 0;

    document.getElementById('titre-formulaire').innerText = "✏️ Modifier l'Article";
    document.getElementById('btn-submit-form').innerText = "Enregistrer les Modifications";
    
    if(!document.getElementById('btn-annuler-modif')) {
        const btnAnnuler = document.createElement('button');
        btnAnnuler.type = "button";
        btnAnnuler.id = "btn-annuler-modif";
        btnAnnuler.className = "btn btn-light w-100 fw-bold mt-2";
        btnAnnuler.innerText = "Annuler";
        btnAnnuler.onclick = annulerModification;
        formStock.appendChild(btnAnnuler);
    }
};

function annulerModification() {
    idProduitEnModification = null;
    if (formStock) formStock.reset();
    document.getElementById('titre-formulaire').innerText = "📦 Approvisionner le Stock";
    document.getElementById('btn-submit-form').innerText = "Enregistrer l'Article";
    const btnAnnuler = document.getElementById('btn-annuler-modif');
    if (btnAnnuler) btnAnnuler.remove();
}

if (searchStock) {
    searchStock.addEventListener('input', (e) => {
        rechercheTerme = e.target.value;
        pageActuelle = 1;
        filtrerEtAfficherStock();
    });
}

// ==========================================
// 4. HISTORIQUE CLAIR ET EVOLUTIF DES VENTES
// ==========================================
// --- AFFICHAGE DE L'HISTORIQUE ULTRA-PRÉCIS POUR LES COMPTES ---
async function chargerHistoriqueVentes() {
    if (!tableauVentes) return;

    let { data: ventes, error } = await _supabase
        .from('ventes')
        .select('*')
        .order('date', { ascending: false });

    if (error) {
        console.error("Erreur historique ventes :", error.message);
        return;
    }
    
    let totalRecettes = 0; 
    let totalArticles = 0;
    tableauVentes.innerHTML = "";
    
    (ventes || []).forEach(vente => {
        totalRecettes += parseFloat(vente.total || 0); 
        totalArticles += parseInt(vente.quantite_vendue || 0);
        
        let heureFormatee = new Date(vente.date).toLocaleString('fr-FR', { 
            hour: '2-digit', 
            minute: '2-digit' 
        });

        // 📊 CALCUL AUTOMATIQUE DU RESTE POUR LES COMPTES
        // On cherche le produit dans la liste pour connaître son stock actuel en base de données
        const produitActuel = listeProduits.find(p => p.matricule === vente.matricule);
        const qteVendue = parseInt(vente.quantite_vendue || 0);
        
        let suiviStockLigne = "";
        
        if (produitActuel) {
            // Le stock actuel correspond au stock RESTANT
            const restant = produitActuel.quantite;
            // Le stock original avant cette vente était donc : restant + ce qu'on a vendu
            const original = restant + qteVendue;
            
            suiviStockLigne = `Stock original : ${original} pcs | Reste : ${restant} pcs`;
        } else {
            suiviStockLigne = vente.description || "Mise à jour du stock effectuée";
        }

        // Côté Admin
        if (document.getElementById('compte-ventes-badge') || tableauVentes.closest('.col-lg-8')) {
            tableauVentes.innerHTML += `
                <tr>
                    <td>
                        <strong>${vente.produit_nom || ''}</strong>
                        <br><small class="text-muted">${heureFormatee} • Ref: ${vente.matricule || ''}</small>
                    </td>
                    <td class="text-center"><span class="badge bg-secondary">${vente.taille || 'N/A'}</span></td>
                    <td class="text-center border-start">
                        <span class="fw-bold text-primary">${qteVendue} vendue(s)</span>
                        <br><small class="text-success fw-bold d-block mt-1" style="font-size: 11px;">${suiviStockLigne}</small>
                    </td>
                    <td class="text-end fw-bold text-success">${parseInt(vente.total || 0).toLocaleString()} FCFA</td>
                </tr>
            `;
        } 
        // Côté Caisse
      else {
            tableauVentes.innerHTML += `
                <tr>
                    <td>
                        <strong class="text-dark">${vente.produit_nom || ''}</strong>
                        <br><small class="text-muted">${heureFormatee} • ${vente.matricule || ''}</small>
                        <br><small class="text-success fw-bold d-block mt-1" style="font-size: 11px;">📊 ${suiviStockLigne}</small>
                    </td>
                    <td class="text-center align-middle">
                        <span class="badge bg-light text-dark border">${vente.taille || 'N/A'}</span>
                    </td>
                    <td class="text-center align-middle fw-bold text-primary">
                        x${qteVendue}
                    </td>
                    <td class="text-end align-middle fw-bold text-success">
                        ${parseInt(vente.total || 0).toLocaleString()} F
                    </td>
                </tr>
            `;
        }
    });
    
    if (document.getElementById('total-recettes')) {
        document.getElementById('total-recettes').innerText = totalRecettes.toLocaleString() + " FCFA";
    }
    if (document.getElementById('total-articles-vendus')) {
        document.getElementById('total-articles-vendus').innerText = totalArticles + " articles";
    }
}

initialiserApplication();