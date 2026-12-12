# Unthreaded

**Langue :** [English](README.md) · [Tiếng Việt](README.vi.md) · Français

[![CI](https://github.com/hmnthy/threads-ai-content/actions/workflows/ci.yml/badge.svg)](https://github.com/hmnthy/threads-ai-content/actions/workflows/ci.yml)
![Status](https://img.shields.io/badge/status-in%20progress-orange)
![Tests](https://img.shields.io/badge/tests-1653%20passing-brightgreen)
![License](https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey)

> The algorithm, read back to you.
> (L'algorithme, relu à voix haute.)

**Site en ligne :** [unthreaded-analytics.vercel.app](https://unthreaded-analytics.vercel.app) — mis à
jour toutes les 4 heures quand l'ordinateur portable de l'autrice est allumé ; sinon, il garde la
dernière mise à jour, datée sur la page.

Threads n'explique pas aux créateurs pourquoi une publication décolle et la suivante non.
Ce projet prend un vrai compte Threads, **[@thydilammuon](https://www.threads.net/@thydilammuon)**
(une créatrice vietnamienne vivant en France), comme cas d'étude en conditions réelles : chaque
chiffre affiché sur le dashboard provient d'une formule documentée et citée — jamais d'un score
« boîte noire ».

**En bref**

- **NLP :** embeddings de phrases multilingues → sujets trouvés avec UMAP + HDBSCAN, étiquetés en
  anglais par Claude ; un Code-Mixing Index pour les publications qui mélangent vietnamien, français
  et anglais.
- **Statistiques :** chaque groupe affiche sa médiane, son IQR et son n ; les sujets sont comparés
  par des tests de permutation de Brunner-Munzel, le delta de Cliff avec un intervalle de confiance
  à 95 %, et la correction de Holm.
- **Démo de recherche (RAG) :** sur 19 fils figés (chacun une publication d'ouverture et, s'il y en
  a, les suites de l'autrice) et 10 questions de test dont les bonnes réponses ont été fixées à l'avance (l'une n'a
  pas de réponse dans ces fils, pour repérer les fausses correspondances), comparer la recherche BM25, dense et hybride, avec un reranking
  optionnel par cross-encoder ou LLM. Elle classe des passages sources ; elle n'écrit aucune
  réponse.
- **Ingénierie :** les décisions sont consignées dans des ADR (Architecture Decision Records), la
  plupart appuyés par des règles vérifiées automatiquement ; la CI tourne sur chaque pull request ;
  et les commits faits par l'IA qui touchent la logique doivent passer une revue obligatoire
  ([comment](#comment-ce-dépôt-est-construit)).
- **Où il va :** une base de connaissances interrogeable, faite des publications du compte et des
  réponses de l'autrice aux questions des abonnés ; un assistant de questions-réponses seulement une
  fois que cette base atteint un seuil de qualité de recherche.

---

## Captures d'écran

Le produit en cinq étapes — du pitch jusqu'aux sujets découverts, à la façon dont chacun se compare au reste du compte, et à une démo de recherche sur les propres posts du compte.

<p align="center">
  <img src="docs/screenshots/landing.png" alt="Landing page: one content unit placed against its channel, the three layers, three dashboard panels, the pipeline diagram" width="820"><br>
  <sub><b>1. Landing</b> — une vraie content unit placée face à sa propre chaîne (médiane, dispersion, n), les trois couches (statistiques → NLP → base de connaissances) suivies à travers elle, les trois panneaux Topics du dashboard sur les données réelles, et le pipeline de l'API Threads jusqu'à la page, chaque étape avec son statut réel.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/overview.png" alt="Overview tab: Timeline Brush, hero band and Key numbers" width="820"><br>
  <sub><b>2. Overview</b> — le graphique des vues quotidiennes avec le Timeline Brush (glisser pour recalculer), puis le taux d'engagement médian de la fenêtre dans un bandeau principal avec les Key numbers, et les contenus les plus performants sur la fenêtre sélectionnée.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/analytics.png" alt="Analytics tab: top content units, one content unit against the channel, and posting-time breakdown" width="820"><br>
  <sub><b>3. Analytics</b> — meilleures content units par engagement/taux de partage/conversation, une content unit au choix comparée à la chaîne ou à son propre sujet, et performance par créneau horaire, répartie sur les deux fuseaux Europe/Paris et Asia/Ho_Chi_Minh.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/topics.png" alt="Topic Explorer: topics found from the text alone on a colour-coded 3D map, with each topic's keywords and most typical posts" width="820"><br>
  <sub><b>4. Topic Explorer</b> — sujets découverts à partir du seul texte (UMAP 3D + HDBSCAN), chacun comparé au reste du compte sur trois taux, avec chaque test, sa taille d'effet et sa p-valeur corrigée par Holm.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/rag-pipeline.png" alt="RAG pipeline: a map of the nine pipeline steps with what this page covers, then how the content units are loaded" width="820"><br>
  <sub><b>5. RAG pipeline</b> — première version d'une démo de recherche sur 19 content units figées et 10 questions fixes : une carte des neuf étapes d'un pipeline RAG standard indique celles que la page couvre ; voir comment chaque content unit est chargée depuis son fil Threads, puis choisir le découpage, une reformulation de la question, la recherche BM25 / dense / hybride avec un filtre de métadonnées facultatif, et les étapes après la recherche (reranking par un cross-encoder ou Claude Haiku, deux filtres, MMR), puis voir à quel rang arrive la bonne réponse. La page classe seulement des passages sources ; aucune réponse n'est rédigée.</sub>
</p>

---

## Sommaire

- [Le problème](#le-problème)
- [La solution](#la-solution)
- [Stack technique](#stack-technique)
- [Architecture](#architecture)
- [Points forts de la méthodologie](#points-forts-de-la-méthodologie)
- [Comment ce dépôt est construit](#comment-ce-dépôt-est-construit)
- [État du projet](#état-du-projet)
- [Installation en local](#installation-en-local)
- [À propos du compte](#à-propos-du-compte)
- [Licence](#licence)

---

## Le problème

Threads ne donne aux créateurs que juste assez de données pour prendre des décisions qui *sonnent*
sûres d'elles, sans réelle base.

- **Pas de véritable profondeur analytique.** Les Insights de Threads exposent `views`, `likes`,
  `replies`, `reposts` et `quotes` — pas d'impressions, pas de reach, pas de répartition par fuseau
  horaire. Les créateurs en sont réduits à deviner.
- **Aucune analyse au niveau des sujets.** Chaque publication est jugée isolément. Rien ne permet
  nativement de voir quels sujets, racontés de quelle façon, performent réellement mieux sur
  l'historique complet d'un compte.
- **Des rapports statistiquement malhonnêtes.** Une seule publication hors norme tire la moyenne loin
  au-dessus de ce à quoi ressemble une publication typique, et un « meilleur créneau horaire »
  basé sur 2 publications est rapporté avec la même confiance qu'un créneau basé sur 50.

## La solution

Trois couches, construites dans cet ordre — chacune ancrée dans une méthodologie
citée, jamais dans l'intuition.

| Couche | Statut | Ce qu'elle fait |
|---|---|---|
| **Couche statistique** | En ligne | Six indices intrinsèques sont spécifiés et gardés séparés, jamais fusionnés en un seul score. Quatre sont en ligne : popularité, engagement, taux de partage et conversation. La vélocité a des fonctions de calcul testées qu'aucun endpoint ni aucune page n'utilise encore ; la longévité est seulement spécifiée. La longévité demande des relevés exactement 24 h et 72 h après publication, la vélocité des relevés rapprochés ; or les métriques ne sont relues que lorsque l'ordinateur portable de collecte est allumé, et les trous de la nuit ne permettent encore ni l'un ni l'autre. Chaque groupe de publications (un sujet, une heure, une fenêtre temporelle) affiche sa médiane, son IQR (écart interquartile : l'intervalle où se situent les 50 % de publications du milieu) et son nombre de publications (n), avec une alerte quand n est trop petit pour être interprété. Les paliers de portée (via l'API) se mesurent par rapport au niveau récent du compte (médiane d'au plus 20 publications précédentes), pas avec un seuil fixe arbitraire. Les comparaisons de groupes utilisent un test de Brunner-Munzel par permutation (un test sur les rangs qui ne suppose pas que les deux groupes ont la même dispersion) et rapportent le delta de Cliff, P(A > B) − P(A < B), avec un intervalle de confiance à 95 % ; les p-valeurs sont corrigées par Holm sur chaque famille de comparaisons (pour les sujets : chaque sujet × engagement, taux de partage et conversation), pas les intervalles. Le job quotidien compare chaque sujet au reste du compte après chaque clustering ; la page d'accueil affiche les résultats d'engagement, et la page Topics montre chaque test avec sa taille d'effet, son intervalle et sa p-valeur corrigée, ainsi qu'un glossaire de chaque terme employé. Les tableaux de meilleures publications ne classent que les publications ayant au moins les vues du 25e centile du compte, car un taux mesuré sur peu de vues varie trop pour être comparé. |
| **Couche NLP** | En ligne | Des embeddings de phrases multilingues (le contenu mélange naturellement vietnamien, français et anglais, donc aucun tokenizer propre à une langue avant l'embedding ; les mots-clés des sujets utilisent un segmenteur de mots vietnamien) alimentent UMAP + HDBSCAN pour une découverte de sujets non supervisée, puis Claude nomme chaque cluster découvert en anglais. Un Code-Mixing Index — un score continu, pas un simple booléen — mesure à quel point une publication mélange réellement les langues. |
| **Base de connaissances** | Prochaine étape | Les publications du compte et les réponses de l'autrice aux questions des abonnés, transformées en base de connaissances interrogeable : recherche hybride (mots-clés BM25 + sémantique) avec reranker, évaluée sur de vraies questions d'abonnés (recall@k, MRR, nDCG) avant de construire quoi que ce soit — comme un assistant de questions-réponses — par-dessus. Une démo figée de ces étapes de recherche d'information est déjà en ligne dans l'onglet RAG pipeline ; elle classe des passages sources, ne rédige aucune réponse et n'est pas la base de connaissances. |

## Stack technique

Affichée exactement dans l'état réel du code aujourd'hui — rien n'est présenté comme prêt s'il ne
l'est pas.

| Couche | Technologie | Statut |
|---|---|---|
| Backend / API | FastAPI | En ligne |
| Gestionnaire de paquets | uv (`pyproject.toml` + `uv.lock`) | En ligne |
| Client API Threads | httpx (async) | En ligne |
| Validation | Pydantic v2 | En ligne |
| IA / LLM | Claude API (`claude-sonnet-5-5`, nommage des clusters ; `claude-haiku-5-5` pour la démo RAG, précalculé : une traduction anglaise de chaque passage, une phrase de contexte pour chaque passage qui n'est pas un content unit entier (BM25 peut chercher avec), un score de pertinence 0–3 pour chaque paire question–passage, et les reformulations de questions que la page peut chercher à la place de la question) | En ligne |
| Dashboard | Next.js 16 + Tailwind v4, graphiques HTML/CSS faits main (SVG pour le graphique des vues par jour) + Plotly (carte des sujets en 3D) | En ligne |
| Base de données | SQLite — un fichier, un seul processus d'écriture ; la base de connaissances y vivra aussi | En ligne |
| Scoring des métriques | Architecture à 6 indices : popularité/engagement/taux de partage/conversation en ligne ; vélocité/longévité pas encore | En ligne (4 sur 6) |
| Détection de langue | lingua-py + Code-Mixing Index | En ligne |
| Extraction de features NLP | sentence-transformers, multilingue (bge-m3 / multilingual-e5-large) | En ligne |
| Découverte de sujets | UMAP + HDBSCAN (clustering non supervisé) | En ligne |
| Qualité du code | ruff (lint+format), mypy (strict), pytest, pre-commit | En ligne |
| Classification à catégories fixes | SVM-RBF + Régression logistique (échelle de baselines vs. clusters non supervisés) | Recherche, non commencé |
| Démo RAG pipeline | Calculé une fois à l'avance : similarités OpenAI `text-embedding-3-small` (API OpenAI), scores du cross-encoder `bge-reranker-v2-m3` (GPU du laptop), sorties de Claude Haiku (API Anthropic) ; classement dans le navigateur (BM25, fusion RRF / pondérée / DBSF, ordre du reranking, filtres, MMR) en TypeScript ; fichier de données sur Vercel Blob privé | En ligne (première version) |
| Recherche dans la base de connaissances | SQLite FTS5 (BM25) + embeddings denses + reranker cross-encoder | Prochaine étape |

## Architecture

```
threads-ai-content/
├── src/
│   ├── api/            Client Threads Graph API (auth, pagination, cache) — en ligne
│   ├── models/          Modèles de domaine ContentUnit / InsightSnapshot — en ligne
│   ├── processing/       Reconstruction des threads (racine + chaîne de self-reply), nettoyage texte — en ligne
│   ├── analysis/         Scoring (4 indices sur 6 en ligne) + statistiques par fenêtre temporelle (médiane/IQR/n) — en ligne
│   ├── nlp/              Détection de langue, embeddings multilingues, clustering UMAP+HDBSCAN — en ligne
│   ├── db/                Schéma SQLite (posts, content_units, insights_snapshots, topics, embeddings, cluster_runs) — en ligne
│   ├── pipeline/           Ingestion, cron de snapshot toutes les 4h, pont de clustering Windows↔WSL2 — en ligne
│   ├── rag_demo/           Construction de la démo RAG : content units figées, 7 découpages, 10 questions, scores précalculés — en ligne
│   ├── main.py             Point d'entrée FastAPI — en ligne
│   └── dashboard/          App Next.js : landing page + Overview/Analytics/Topic Explorer/RAG pipeline — en ligne
├── scripts/              jobs et rapports ; rag_demo_build.py vérifie, assemble et publie le fichier de la démo — en ligne
└── tests/                suite pytest, ruff + mypy strict propres
```

Flux de données, de bout en bout :

```
Threads Graph API  ──(cron 4h)──>  SQLite  ──>  FastAPI  ──>  Dashboard Next.js
        │                              │
        └── posts, replies,            └── Pipeline NLP (WSL2 : embeddings, UMAP, HDBSCAN)
            vues quotidiennes              re-clusterise chaque jour, Claude nomme les clusters

Démo RAG : content units figées ──(laptop, à la main)──> un fichier de démo sur Blob privé
          ──> FastAPI GET /rag-demo/common ──> /rag-pipeline classe dans le navigateur
```

Le pipeline ML batch (embeddings, clustering) tourne comme un job séparé qui écrit dans SQLite —
FastAPI ne fait que lire des résultats précalculés, il ne charge jamais de modèle transformer par
requête.

## Points forts de la méthodologie

Quelques décisions considérées comme structurantes pour ce projet, chacune consignée dans
[`docs/decisions/`](docs/decisions/) (un fichier par décision) et
[`docs/claude/data-model.md`](docs/claude/data-model.md) :

- **Médiane en chiffre principal — pas de ratio agrégé, pas de moyenne à l'écran.** Un ratio
  Σinteractions/Σvues calculé sur toute une fenêtre est dominé par la publication ayant le plus de
  vues, et quelques publications exceptionnelles tirent la moyenne vers le haut. Chaque taux
  commence par la médiane entre publications, avec l'IQR et la taille d'échantillon (`n`) à côté ;
  l'API renvoie toujours la moyenne pour l'analyse.
- **Six indices, jamais un seul score fusionné.** Popularité, engagement, taux de partage, conversation,
  vélocité et longévité répondent à des questions différentes et ne sont jamais moyennés en un
  seul « score ».
- **Toute constante heuristique est soit dérivée de données réelles, soit explicitement étiquetée
  comme hypothèse non calibrée** — aucun nombre magique sans étiquette.
- **L'espace de clustering a été choisi par expérimentation, pas par théorie.** HDBSCAN a été
  testé à la fois sur l'espace d'embedding brut (1024 dimensions) et sur l'espace réduit par UMAP —
  l'espace brut dégénérait (un cluster absorbant 82 % des données), l'espace UMAP produisait des
  clusters stables et équilibrés — le résultat empirique a prévalu sur l'hypothèse de conception
  initiale. Chiffres complets dans `data-model.md`.
- **Le mélange de langues est un score continu, pas un booléen.** Conformément à la littérature
  NLP sur le code-switching, la détection de langue au niveau du document sur du texte court n'est
  pas fiable et ne devrait pas conditionner les étapes suivantes du pipeline — le Code-Mixing
  Index quantifie *à quel point* une publication mélange les langues plutôt que de la classer en
  binaire.

## Comment ce dépôt est construit

Construit avec Claude Code comme binôme de programmation IA. Les agents proposent, relisent et
testent ; l'autrice prend chaque décision. Chaque changement passe les mêmes contrôles qu'une
équipe mettrait en place.

- **Les décisions sont écrites.** Depuis le 2026-09-30, chaque décision d'architecture, de
  méthodologie ou de métrique est un ADR dans [`docs/decisions/`](docs/decisions/) (rédigé en
  vietnamien) : contexte, options envisagées, raison, et quand la revoir. Les décisions antérieures
  sont conservées dans un [journal historique](docs/decisions/legacy-log.md).
- **Les décisions deviennent des vérifications automatiques.** La plupart des ADR ajoutent des
  règles à un registre ([`invariants.toml`](docs/decisions/invariants.toml)) : par exemple, une
  formulation que la décision a retirée, ou une capture d'écran pas refaite depuis que la décision a
  changé la page qu'elle montre. Un vérificateur parcourt tout le dépôt à chaque commit et dans la
  CI ; une seule violation bloque le commit ou fait échouer la CI.
- **Des contrôles avant chaque commit.** pre-commit lance ruff, mypy (strict), le vérificateur du
  registre et la suite pytest rapide, plus ESLint et les vérifications TypeScript quand le
  dashboard change. La CI les relance sur une machine propre pour chaque pull request, avec un
  `next build` complet.
- **Une branche, une pull request.** Chaque changement vit sur sa propre branche dans un git
  worktree séparé, n'est fusionné qu'une fois la CI passée (une règle de travail ; pas encore de
  protection de branche), et arrive par un merge commit. Le dossier
  principal reste sur `main`, car les tâches planifiées s'exécutent depuis lui.
- **Des agents IA derrière une revue obligatoire.** Des sous-agents spécialisés (code-reviewer,
  consistency-auditor, qa-tester, ux-reviewer avec de vraies captures d'écran à plusieurs largeurs
  et des contrôles d'accessibilité, copy-reviewer, researcher, promise-auditor), des skills pour les
  procédures répétées (`/checkpoint`, `/record-decision`, `/decision-sweep`, `/git-flow`), et des
  serveurs MCP pour des sources citées (Hugging Face Hub, documentation de bibliothèques Context7).
  Un git hook bloque tout commit fait par un agent qui touche la logique, sauf si code-reviewer a
  relu exactement ce contenu ([`review_gate.py`](scripts/review_gate.py), ADR-0015). La
  configuration des agents elle-même reste privée (ADR-0027).
- **Des règles fixées avant les résultats.** La question de recherche RQ-01 demandait si les
  conclusions « sujet plus haut ou plus bas que le reste du compte » tiennent quand on refait le
  clustering avec une autre graine aléatoire et un autre ordre des fils : 100 fois sur les 165 fils,
  100 fois en retirant 3 % d'entre eux (5 fils). Sa règle de validation (tenir dans au
  moins 75 des 100 relances avec retrait) a été fixée avant l'exécution. Aucune conclusion ne l'a
  satisfaite : aucune n'était significative même lors de l'exécution d'origine, et le résultat est
  rapporté tel quel
  ([`RQ-01`](docs/rq/RQ-01-seed-stability.md)).

## État du projet

**En ligne :** client API Threads, pipeline NLP de découverte de sujets, 4 des 6 indices
de métriques, statistiques par fenêtre temporelle, et un dashboard à 4 onglets (Overview, Analytics,
Topic Explorer, et RAG pipeline — première version d'une démo de recherche qui classe des passages
sources sans rédiger de réponse) plus cette landing page, en conditions réelles sur des données de production
(suite de tests complète au vert, ruff + mypy strict propres).

**Prochaines étapes — un périmètre volontairement resserré (« less is more ») :**
1. Une analyse NLP plus poussée, rédigée sous forme de questions de recherche explicites
   (stabilité des clusters, comparaison de modèles d'embedding, code-mixing vs. engagement,
   échelle de baselines pour un classifieur supervisé).
2. Une base de connaissances mise à jour en continu, avec une qualité de recherche mesurée.
3. Seulement une fois cette base validée : un assistant de questions-réponses qui s'appuie dessus,
   et une page d'accueil de marque pour le compte.

<!-- consistency: allow ADR0001-generation ADR0001-carousel ADR0001-image-gen -->
La génération de publications dans le style de l'autrice et la génération d'images carousel ont
été envisagées puis délibérément abandonnées pour garder le projet ciblé.

## Installation en local

```bash
# Backend (Python 3.12 via uv)
pip install --user uv
uv sync
uv run pre-commit install          # garde-fous de commit : lint, types, cohérence, tests rapides
cp .env.example .env               # renseigner THREADS_* et ANTHROPIC_API_KEY
uv run pytest -q                   # suite complète (quelques minutes)
uv run uvicorn src.main:app --reload --port 8000

# Dashboard (Next.js)
cd src/dashboard
npm install
npm run dev                        # http://localhost:3000
```

En local, le dashboard lit des données réelles depuis le backend FastAPI ci-dessus : les deux
doivent tourner en même temps. Le site public fait tourner la même API (en lecture seule) sur
Vercel, en lisant une copie de la base que l'ordinateur portable de l'autrice téléverse après chaque
tâche planifiée (collecte toutes les 4 heures, NLP quotidien).

## À propos du compte

Construit par Thy ([@thydilammuon](https://www.threads.net/@thydilammuon)), une créatrice
vietnamienne vivant et travaillant en France, qui partage du contenu sur l'alternance, la
recherche d'emploi et la vie quotidienne d'expatriée. Ce projet est né du besoin de vraiment
comprendre son propre compte — pas des métriques de vanité, mais un regard rigoureux sur ce que
font réellement ses publications — et s'est développé jusqu'à devenir le cas d'étude complet en
statistiques et NLP décrit ci-dessus.

## Licence

Dépôt public, publié pour consultation uniquement. Tous droits réservés : aucune partie ne peut
être utilisée, copiée, modifiée, redistribuée ou vendue sans l'accord écrit préalable de l'autrice.
Les conditions complètes, ainsi que les composants tiers qui conservent leur propre licence,
figurent dans [LICENSE](LICENSE). Ce n'est pas un logiciel open source et les contributions
externes ne sont pas acceptées. Pour toute demande de licence : thydilammuon@gmail.com.

Construit comme pièce de portfolio, pour démontrer une ingénierie NLP/ML appliquée sur des données
de production réelles.

Sans lien avec Meta. Threads est une marque de Meta Platforms, Inc. Le dépôt conserve son nom
technique `threads-ai-content`.
