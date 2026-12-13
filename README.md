# Moje kuchařka

[Android aplikace, stažení receptů a jednorázová aktualizace Googlu](ANDROID.md)

## Registrace a přihlášení

Úvodní stránka nabízí **Přihlásit se** a **Vytvořit účet**. Při registraci si každý zvolí vlastní jméno a heslo dlouhé alespoň 4 znaky. Použít může libovolnou kombinaci znaků. Přihlašovací jména se porovnávají bez ohledu na velikost písmen. Přihlášený uživatel má vlastní recepty, složky, fotky a nastavení.

### Jednorázová příprava v Google

1. Otevři Apps Script ze své soukromé přihlašovací tabulky přes **Rozšíření → Apps Script**. Do **Kód.gs** vlož celý obsah [Kucharka.gs](gas/Kucharka.gs) a ulož.
2. V horním seznamu funkcí vyber **pripravKucharku** a klikni na **Spustit**. Přihlas se jako vlastník projektu a schval oprávnění k tabulkám, Disku a vnějším požadavkům. Funkce založí potřebné úložiště nebo použije stávající.
3. V **Implementovat → Spravovat implementace** uprav tužkou existující webovou aplikaci. Vyber **Nová verze**, **Provést jako Já** a **Kdo má přístup Kdokoli**. Potvrď implementaci. Při prvním nasazení zvol **Nová implementace → Webová aplikace**.
4. Adresa nasazení končící **/exec** patří do **endpoint** v [config.js](config.js). Po ověření lze tuto adresu otevřít v anonymním okně. Připravený Apps Script vrátí **ok: true** a **registration: true**. Poté znovu načti kuchařku a zvol přihlášení nebo registraci.

Google právě vyžaduje autorizaci, pokud na veřejné adrese místo odpovědi aplikace vidíš **Authorization needed**. Vlastník schvaluje potřebné rozsahy při spuštění **pripravKucharku** přímo z editoru. Přihlašovací tabulku i tabulku receptů ponech soukromé.

Výchozí adresa je **https://martin-cht.github.io/kucharka/**. Pro vlastní adresu nastav **COOKBOOK_SITE_URL** ve vlastnostech Apps Scriptu. List **Přístup** obsahuje HMAC přihlašovacího jména, Argon2id hash hesla s náhodnou solí a ID účtu. Nové účty mají oddělené listy receptů a oddělené složky pro přílohy. Původní online účet používá svůj dosavadní list a složku. U nových účtů se složka vytvoří při prvním nahrání přílohy.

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
