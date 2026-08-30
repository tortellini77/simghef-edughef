# Architecture d'automatisation

## Objectif

Mettre en place une automatisation locale, auto-hebergee sur le miniPC Proxmox, pour :

- envoyer les documents planifies a l'inscription, a `J-30`, `J-15`, `J-7`, `J-3` et `J+90`
- generer les documents du `Jour J`
- envoyer automatiquement l'attestation de formation a `17h00` heure locale
- conserver une trace fiable des documents generes et des mails envoyes

Cette architecture part du principe suivant :

- frontend React : interface utilisateur
- backend futur : `FastAPI`
- base de donnees : `PostgreSQL`
- automatisation : `worker + scheduler`
- envoi mail : `SMTP relay` ou serveur mail local plus tard

## Regles metier a automatiser

### Documents a envoyer

Documents planifiables :

- informations participants
- convocations
- programme participant
- evaluations a distance `J+90`

Regles de destinataires :

- si l'inscription est faite par le candidat lui-meme :
  - envoi au candidat
- si l'inscription est faite par un tiers :
  - envoi au demandeur ou au cadre
  - puis aussi au candidat si son e-mail est connu

### Documents a generer le Jour J

Documents `Jour J` :

- feuille d'emargement generale
- autorisation de droit a l'image
- attestations de formation

Regles :

- `autorisation de droit a l'image` :
  - jamais envoyee automatiquement
  - generee a partir du check-in et de la signature tablette
- `feuille d'emargement generale` :
  - generee automatiquement apres les check-ins
  - document interne, pas d'envoi automatique
- `attestation de formation` :
  - generee automatiquement en fin de journee
  - envoi automatique a `17h00` heure `Europe/Paris`
  - destinataires :
    - le candidat medical ou paramedical
    - et aussi le demandeur ou le cadre si l'inscription a ete faite pour lui

## Topologie recommandee sur le miniPC

### Option minimale recommandee

Deux `CT` Proxmox suffisent pour commencer :

1. `ct-simuweb-app`
- `Caddy` ou `Nginx`
- frontend React compile
- `FastAPI`
- `worker`
- `scheduler`

2. `ct-simuweb-data`
- `PostgreSQL`
- `Redis`
- `MinIO` ou stockage local des PDF
- `Mailpit` en recette

### Option plus propre a moyen terme

Trois `CT` :

1. `ct-simuweb-edge`
- reverse proxy
- TLS
- routage web

2. `ct-simuweb-app`
- API
- worker
- scheduler

3. `ct-simuweb-data`
- PostgreSQL
- Redis
- stockage documents
- mail de test

## Services logiques

### 1. API

Responsabilites :

- gerer les formations, sessions, inscriptions et check-ins
- exposer les donnees a l'interface admin
- enregistrer les regles documentaires
- creer les evenements a automatiser

### 2. Scheduler

Responsabilites :

- scanner periodiquement les sessions et les regles d'envoi
- creer les taches a executer dans une file
- ne jamais envoyer directement les mails

Frequence recommandee :

- toutes les `5 minutes`

### 3. Worker

Responsabilites :

- generer les PDF
- deposer les fichiers dans le stockage documentaire
- construire le mail
- envoyer via SMTP
- marquer la tache en succes ou en echec

### 4. Redis

Usage :

- file de taches
- etats temporaires
- retries

### 5. PostgreSQL

Usage :

- source de verite metier
- trace des documents generes
- trace des mails envoyes
- prevention des doublons

### 6. Stockage documentaire

Choix possibles :

- `MinIO` si tu veux un stockage objet propre
- ou simple volume local au debut

Recommandation :

- commencer avec `MinIO` si possible
- sinon volume local `documents/` dans le CT data

### 7. SMTP

Phases :

- recette : `Mailpit`
- production : `SMTP relay` ou serveur mail local

Recommandation :

- ne pas commencer directement par un serveur mail complet public
- utiliser d'abord un `relay SMTP`

## Flux d'automatisation

### A. Envoi planifie de documents

1. Une inscription est creee
2. L'API enregistre les participants, la session et les documents lies
3. Le scheduler calcule les echeances :
- inscription
- `J-30`
- `J-15`
- `J-7`
- `J-3`
- `J+90`
4. Pour chaque echeance, il cree une tache unique
5. Le worker genere le document, construit la liste de destinataires et envoie le mail
6. Le statut est enregistre en base

### B. Jour J

1. Les participants s'emargent sur la tablette
2. Les donnees `identite + signature + consentement image` sont sauvegardees
3. L'autorisation image est generable immediatement
4. La feuille d'emargement generale est regenerable a tout moment
5. A `17h00`, le scheduler cree les taches d'attestations pour les participants emarges
6. Le worker genere les PDF et envoie les mails

## Regle exacte pour l'attestation de 17h00

Condition de generation :

- session du jour
- heure locale >= `17:00`
- participant emarge
- attestation non deja envoyee

Destinataires :

- toujours le candidat si son e-mail est connu
- ajouter le demandeur si ce n'est pas la meme adresse
- ajouter le cadre si l'inscription a ete faite par un cadre et que l'adresse differe

Deduplication :

- aucune adresse ne doit recevoir deux fois le meme mail

## Tables a prevoir dans PostgreSQL

### Metier

- `programs`
- `sessions`
- `registrations`
- `registration_participants`
- `checkins`
- `document_templates`
- `program_document_assignments`
- `session_document_overrides`

### Automatisation

- `automation_jobs`
- `generated_documents`
- `email_messages`
- `email_recipients`
- `delivery_events`

## Schema minimal des tables d'automatisation

### automation_jobs

Colonnes conseillees :

- `id`
- `job_type`
- `session_id`
- `participant_id` nullable
- `document_template_id`
- `scheduled_for`
- `status` : `pending | running | done | failed | cancelled`
- `attempt_count`
- `last_error`
- `idempotency_key`
- `created_at`
- `updated_at`

Contrainte importante :

- index unique sur `idempotency_key`

### generated_documents

Colonnes conseillees :

- `id`
- `session_id`
- `participant_id` nullable
- `document_kind`
- `storage_path`
- `sha256`
- `generated_at`

### email_messages

Colonnes conseillees :

- `id`
- `job_id`
- `subject`
- `body_preview`
- `status`
- `sent_at`
- `smtp_message_id`

### email_recipients

Colonnes conseillees :

- `id`
- `email_message_id`
- `recipient_type` : `to | cc | bcc`
- `email`
- `kind` : `candidate | requester | manager`

## Idempotence et securite

Chaque automatisation doit etre rejouable sans duplication.

Exemples de cles d'idempotence :

- `registration:{registration_id}:document:{document_id}:timing:on_registration`
- `session:{session_id}:participant:{participant_id}:attestation:2026-04-21`
- `session:{session_id}:attendance-sheet:2026-04-21`

Bonnes pratiques :

- horodatage en `UTC` en base
- execution en timezone `Europe/Paris` pour les regles metier
- ne jamais envoyer un mail sans trace en base
- ne jamais regenerer un PDF sans version ou hash

## Generation PDF

Strategie recommandee :

- le backend genere les PDF
- le frontend peut encore proposer une generation manuelle d'appoint

Moteur recommande plus tard :

- HTML imprime vers PDF cote serveur
- ou moteur template/PDF dedie

Regle :

- la version d'autorite doit venir du backend, pas du navigateur

## Plan de mise en oeuvre

### Phase 1

- creer le backend `FastAPI`
- brancher `PostgreSQL`
- migrer les donnees metier hors `localStorage`

### Phase 2

- ajouter `Redis`
- ajouter `worker`
- ajouter `scheduler`

### Phase 3

- brancher `Mailpit`
- simuler tous les envois
- verifier les destinataires et les doublons

### Phase 4

- brancher le vrai `SMTP relay`
- activer :
  - envoi a l'inscription
  - envois `J-30/J-15/J-7/J-3/J+90`
  - attestation automatique a `17h00`

## Decision recommandee

Pour ton miniPC, la pile la plus simple et robuste est :

- `Frontend React`
- `FastAPI`
- `PostgreSQL`
- `Redis`
- `Worker`
- `Scheduler`
- `MinIO`
- `Mailpit` puis `SMTP relay`

Cette architecture couvre ton besoin sans service payant et prepare proprement la suite `Proxmox + Docker + base locale + mails + automatisation`.
