# Moje kuchařka

## Přihlášení jménem a heslem

Online kuchařka používá jeden účet. Po propojení se přihlašovací formulář objeví přímo na úvodní stránce. Na každém telefonu či počítači stačí otevřít stejnou adresu webu a zadat jméno a heslo.

Vlastník kuchařky nastaví přístup jednou.

1. Otevři svoji Google tabulku pro přihlášení nebo založ novou soukromou tabulku. Vyber **Rozšíření → Apps Script**.
2. Do výchozího souboru **Code.gs** vlož celý obsah [Kucharka.gs](gas/Kucharka.gs) a projekt ulož. Pak obnov stránku Google tabulky.
3. V Google tabulce zvol **Kuchařka → Nastavit přihlášení**. Potvrď oprávnění pro svůj skript, zadej jméno a alespoň 12znakové heslo a stiskni **Uložit přihlášení**.
4. V editoru Apps Scriptu vyber **Nasadit → Nové nasazení → Webová aplikace**. Nastav **Spouštět jako Já** a u **Kdo má přístup** zvol **Kdokoli**, včetně návštěvníků bez účtu Google. Potvrď vydání a zkopíruj adresu končící **/exec**.
5. Adresu nastav jednou v souboru [config.js](config.js) do hodnoty **endpoint**. Po zveřejnění změny se formulář zobrazí na stránce kuchařky. Do tohoto souboru patří samotná adresa nasazení.

Výchozí adresa webu je **https://martin-cht.github.io/kucharka/**. Pro vlastní doménu před uložením účtu nastav vlastnost skriptu **COOKBOOK_SITE_URL** na úplnou adresu kuchařky. V Google tabulce je účet na listu **Přístup**. Skript uloží HMAC-SHA-256 přihlašovacího jména a Argon2id hash hesla s náhodnou solí. Tajný klíč k ověření jména je ve vlastnostech Apps Scriptu. Tabulku ponech soukromou. Veřejná adresa webové aplikace zpřístupňuje formulář a ověřené operace s účtem.

Při prvním nastavení skript připraví samostatnou tabulku receptů a soukromou složku pro fotky a videa. Přístup lze změnit i později ve stejné nabídce v Google tabulce. Nové údaje ukončí stará přihlášení.

### Aktualizace původního Apps Scriptu

Pokud už máš kuchařku připojenou a synchronizuješ recepty, aktualizuj **stejný projekt Apps Scriptu**. Vlož celý nový kód, ulož jej, v **Nasadit → Spravovat nasazení** uprav existující nasazení a vyber **Nová verze**. Dosaď stejnou adresu **/exec** do **config.js**. Při prvním úspěšném přihlášení skript převede dříve uložené jméno na HMAC a ponechá dosavadní hash hesla.

## Místní kuchařka a zálohy

Soubor **index.html** můžeš otevřít i přímo z disku. Vytvoření vlastního profilu umožní uložit recepty v prohlížeči na daném zařízení. Když máš víc místních profilů, při přihlášení vybereš své jméno. Místní profily a ukázku otevřeš také z online přihlašovací obrazovky. První místní profil převezme původní místní recepty ve stejném prohlížeči na téže adrese.

V **Nastavení → Změnit heslo** zadáš současné a nové heslo. V **Další nastavení → Stáhnout zálohu receptů** získáš soubor s recepty, poznámkami, složkami a štítky. **Přidat recepty ze zálohy** je načte do otevřené místní kuchařky. Soubor zálohy obsahuje recepty v čitelné podobě.

## Zveřejnění webu

V repozitáři otevři **Settings → Pages → Build and deployment**. Zvol **Deploy from a branch**, svoji hlavní větev a složku **/ (root)**. Kořen repozitáře obsahuje **index.html**, ostatní webové soubory a složky **assets** a **gas**. Pro vývoj na počítači můžeš web spustit příkazem **python -m http.server 8000** a otevřít **http://localhost:8000/**.

## Další nastavení

- **Groq** se nastavuje přes **Nastavení → Další nastavení → Nastavit Groq** po propojení Google Disku. V [Groq Console](https://console.groq.com/keys) vytvoř klíč. V Google formuláři zadej přihlašovací údaje ke kuchařce, klíč a model. Import přes AI přijímá vložený text nebo textové soubory do 40 000 znaků. Zpracovaný recept se přidá do kuchařky a údaje ke kontrole uvidíš v editoru.
- **Fotky a videa** připojíš u receptu přes **Příloha**. Soubory do 12 MiB lze načíst v kuchařce, pokud jejich formát podporuje prohlížeč. Větší soubory nahraj přímo do složky na Disku a připoj odkazem.
- **PDF** stáhne knihu A4 s titulní stranou, obsahem a recepty. Lze vybrat celou kuchařku, výsledky hledání nebo jeden recept.
- **Porce** změní množství v surovinách i odkazech v postupu. Časy a teploty zůstávají podle zadaného receptu. Zápisy **0,5**, **½**, **1 1/2** a **2–3** mají samostatnou podporu. Jednotku vyber z návrhů nebo ji napiš.
- **Suroviny v postupu** vložíš v editoru tlačítkem **Vložit množství**. Zápis **[[1]]** je první celá surovina, **[[1:1/2]]** je její polovina a **[[1:=100]]** použije 100 jednotek z původního receptu.
- **Nové vaření** vynuluje odškrtnutí kroků a surovin a ponechá zvolený počet porcí. Hledání zvládá více výrazů, například **rajčata, česnek**.

U Google propojení potvrzuje **Uloženo v Googlu** serverový zápis. Při výpadku zůstávají změny ve frontě tohoto prohlížeče a po obnově spojení se znovu zkusí odeslat. Pokud dojde ke střetu dvou úprav, vybereš svou verzi nebo verzi z Googlu. Smazáním dat webu v prohlížeči se odstraní místní profily, jejich recepty a neodeslané změny.

## Podklady a licence

Návrh členění inspirovaly [Apetit Online](https://www.apetitonline.cz/recept/zakladni-recept-na-palacinky), [Good Food](https://www.bbcgoodfood.com/recipes/classic-spaghetti-bolognese), [King Arthur Baking](https://www.kingarthurbaking.com/recipes/small-batch-cinnamon-rolls-recipe) a [dokumentace strukturovaných receptů Google](https://developers.google.com/search/docs/appearance/structured-data/recipe). Ukázkové recepty v aplikaci mají vlastní text.

Ukázkové fotky jsou pod [licencí Unsplash](https://unsplash.com/license). Penne fotografoval [Zoshua Colah](https://unsplash.com/photos/penne-pasta-with-tomato-sauce-dinner-ywly0g7pU1w), lívance [Amber Fisher](https://unsplash.com/photos/a-stack-of-pancakes-covered-in-blueberries-and-syrup-krqTbKwuFgw), salát pochází ze [snímku focaccie a salátu Caprese](https://unsplash.com/photos/focaccia-bread-with-tomato-and-mozzarella-salad-MIRVYFqC3oo).

Licence pro Fraunces, DM Sans, DejaVu, jsPDF a noble-hashes jsou přiložené ve složkách **assets** a **gas**.
