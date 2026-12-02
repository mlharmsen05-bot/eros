# eros

Statische site (GitHub Pages) met inloggen en data via Supabase.
De pagina is openbaar, de inhoud niet: alle data staat in Supabase achter Row Level Security en is alleen zichtbaar voor e-mailadressen in de tabel `toegang`.

## Inrichten (eenmalig)

### 1. Supabase
1. Maak op supabase.com een nieuw project aan, bijvoorbeeld `eros` (regio: Frankfurt / eu-central-1).
2. Ga naar **SQL Editor > New query**, plak de inhoud van `supabase/schema.sql` en klik **Run**.
3. Open daarna het aparte startdata-bestand (niet in deze repo), vervang `JOUW-EMAIL@voorbeeld.nl` door je eigen e-mailadres, plak het in een nieuwe query en klik **Run**.
4. Ga naar **Authentication > Users > Add user > Create new user**. Vul hetzelfde e-mailadres en een sterk wachtwoord in en zet **Auto Confirm User** aan.
5. Ga naar **Authentication > Sign In / Providers** en zet **Allow new users to sign up** uit.
6. Ga naar **Project Settings > API** (of de knop **Connect**) en kopieer de **Project URL** en de **publishable key** (of de *anon public* key).

### 2. Site instellen
Vul in `js/config.js` de URL en de publishable key in. Die key mag openbaar zijn; de beveiliging zit in de database.
Zet hier nooit de *secret* of *service_role* key.

### 3. GitHub Pages
1. Zet deze bestanden in de repo `eros` (branch `main`).
2. Ga in de repo naar **Settings > Pages**, kies **Deploy from a branch**, branch `main`, map `/ (root)` en klik **Save**.
3. Na een minuut staat de site op `https://<jouw-gebruikersnaam>.github.io/eros/`.
4. Zet die URL in Supabase bij **Authentication > URL Configuration > Site URL**.

## Goed om te weten
- Een gratis Supabase-project pauzeert na 7 dagen zonder gebruik. Je zet het terug aan via het Supabase-dashboard; er gaat geen data verloren.
- Iemand extra toegang geven: maak een gebruiker aan in Supabase en voeg het e-mailadres toe met
  `insert into public.toegang (email) values ('naam@voorbeeld.nl');`
- Wachtwoord vergeten: stel een nieuw wachtwoord in via **Authentication > Users** in Supabase.
