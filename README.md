# Moje kuchařka

Osobní kuchařka v češtině. Otevři soubor **index.html** a můžeš si prohlédnout tři ukázkové recepty, vyzkoušet přepočet porcí nebo rovnou přidat vlastní recept. Místní režim ukládá změny do stejného prohlížeče. Přenos do Google tabulky zpřístupní přihlášení.

## 1. Nahrání na GitHub Pages

1. Rozbal ZIP. V kořeni repozitáře musí být **index.html**, ostatní webové soubory a složky **assets** a **gas**. Přenes také soubor **.nojekyll**. Adresář celého projektu můžeš otevřít i pomocí lokálního serveru, například příkazem **python -m http.server 8000**.
2. V repozitáři otevři **Settings → Pages → Build and deployment**. Zvol **Deploy from a branch**, větev **main** a složku **/ (root)**. Pokud se tvoje výchozí větev jmenuje jinak, vyber ji.
3. Otevři zveřejněnou adresu z nastavení Pages. U projektového webu se typicky podobá **https://uzivatel.github.io/kucharka/**. Celou adresu včetně cesty použiješ v následujícím postupu.

## 2. Google tabulky a Disk

1. Vytvoř dvě samostatné prázdné Google tabulky. První slouží pro recepty, nastavení kuchařky a průběh vaření. Druhá obsahuje přihlašovací jméno, sůl a hash hesla.
2. Vytvoř soukromou složku na Disku Google pro fotky a videa. Připrav si ID obou tabulek, což je text mezi **/d/** a **/edit** v jejich adresách. ID složky je část adresy za **/folders/**.
3. Otevři [Google Apps Script](https://script.google.com/), založ **samostatný nový projekt** a ponech zapnutý V8 runtime. Soubory ze složky **gas** vlož do editoru podle této tabulky. V rozhraní webu stejné soubory najdeš v **Nastavení → Návod k propojení s Google a zdrojový kód**.

| Soubor v balíčku | Typ a název v Apps Scriptu |
| --- | --- |
| Code.gs | Skript Code nebo výchozí skript projektu |
| Kdf.gs | Skript Kdf |
| Secure.html | HTML soubor Secure |
| Relay.html | HTML soubor Relay |

4. Otevři **Nastavení projektu → Vlastnosti skriptu** a přidej následující hodnoty.

| Vlastnost | Hodnota |
| --- | --- |
| **COOKBOOK_DATA_SHEET_ID** | ID tabulky s recepty |
| **COOKBOOK_AUTH_SHEET_ID** | ID samostatné tabulky pro účet |
| **COOKBOOK_MEDIA_FOLDER_ID** | ID složky na Disku Google |
| **COOKBOOK_SITE_URL** | Úplná adresa kuchařky včetně cesty, například **https://uzivatel.github.io/kucharka/** |
| **COOKBOOK_SETUP_USERNAME** | Zvolené uživatelské jméno od 2 do 64 znaků |
| **COOKBOOK_SETUP_PASSWORD** | Zvolené jedinečné heslo od 14 do 256 znaků |

5. V Apps Scriptu ulož projekt, vyber funkci **setupCookbook_** a spusť ji v editoru. Při prvním spuštění potvrď přístup skriptu k tabulkám a Disku. Po úspěchu vzniknou listy **Kuchařka** a **Přístup**. Skript uloží hash Argon2id se solí a odebere obě dočasné vlastnosti pro zřízení účtu.
6. Vpravo nahoře otevři **Nasadit → Nové nasazení** a vyber typ **Webová aplikace**. Nastav **Spouštět jako Já** a u **Kdo má přístup** vyber **Kdokoli** s možností přístupu bez účtu Google. Tabulky i složku ponech soukromé. U spravovaného pracovního nebo školního účtu může veřejnou dostupnost adresy skriptu omezit správce.
7. Zkopíruj adresu nasazení končící **/exec**. Na GitHub Pages otevři **Nastavení**, vlož adresu, klikni na **Použít adresu** a zvol **Přihlásit se**. Formulář se otevře v Apps Scriptu. Po ověření vyber **Otevřít kuchařku**. Zůstaň přitom ve stejné kartě prohlížeče.
8. První přihlášení otevře prázdnou online kuchařku. Pokud už máš recepty v místním režimu na stejné adrese, zkopíruješ je přes **Nastavení → Přenést místní recepty**.

Pro test z počítače můžeš v **COOKBOOK_SITE_URL** dočasně použít **http://localhost:8000/** a otevřít kuchařku na téže adrese. Pokud po prvním nasazení upravíš kód Apps Scriptu, otevři **Nasadit → Spravovat nasazení** a přepni existující nasazení na novou verzi. Vlastní přístupové údaje do repozitáře nepatří.

### Účet, heslo a dostupnost

Jedno nasazení obsluhuje jednu osobní kuchařku a jeden přihlašovací účet. Pro jinou osobní kuchařku použij samostatné nasazení a vlastní Disk a tabulky. Heslo měníš opakováním kroků 4 a 5 s novými dočasnými údaji. Spuštění znovu ověří přístup k úložišti a ukončí existující přihlášení.

Chybu spojení zkontroluješ tlačítkem **Ověřit spojení** v nastavení. Pokud veřejná adresa vrátí přihlašovací stránku Googlu nebo chybovou hlášku, zkontroluj typ nasazení, přístup pro kohokoli a koncovku **/exec**. Podrobnosti k serverovým chybám hledej pod **Spuštění** v editoru Apps Scriptu.

## 3. Připojení Groq

1. Vytvoř klíč v [Groq Console](https://console.groq.com/keys).
2. V přihlášené kuchařce otevři **Nastavení → Nastavit Groq**. V Google formuláři se ověř, vlož klíč a zvol model GPT-OSS 20B nebo GPT-OSS 120B. Po potvrzení pokračuj zpět do kuchařky.
3. V **Import přes AI** vlož volný text nebo načti textový soubor. Při potvrzení importu se obsah předá Groq. Po zpracování se otevře editor automaticky přidaného receptu.

Import má limit 40 000 znaků. Podporuje vkládání textu a načítání běžných textových souborů v UTF-8. Z dokumentu nebo PDF zkopíruj text. Model dostává pokyn označit chybějící údaje a nejednoznačně rozdělené množství ke kontrole. Importované přílohy přidáš k receptu samostatně.

## 4. Každodenní práce

- U původních porcí nastav počet, pro který je recept napsaný. Posuvník a číselné pole v otevřeném receptu mění zobrazovaný počet porcí. Přepočítají suroviny i jejich odkazy v postupu. Časy a teploty zůstávají podle zadaného receptu.
- Množství v editoru může být desetinné, jako zlomek nebo rozsah. Zápisy **0,5**, **½**, **1 1/2** a **2–3** mají samostatnou podporu. Jednotku vyber z návrhů nebo ji napiš. Při neurčitém množství nech pole prázdné a přidej například poznámku **podle chuti**.
- Tlačítko **Vložit množství** vloží do kroku odkaz na vybranou surovinu. Zápis **[[1]]** je první celá surovina, **[[1:1/2]]** je její polovina a **[[1:=100]]** použije 100 jednotek z původního receptu. Pokud je třeba jiný gramatický tvar, zadej jej v upřesnění suroviny.
- Suroviny i kroky při vaření odškrtávej jednotlivě. **Nové vaření** checklist vynuluje a ponechá zvolený počet porcí.
- Složky mohou mít podsložky. V hledání můžeš zadat několik slov nebo surovin. Například **rajčata, česnek** zobrazí recepty, které odpovídají oběma termínům. Každý recept může mít vlastní poznámky a více barevných štítků.
- Fotku nebo video můžeš nahrát z editoru nebo vybrat přímo ze složky na Disku. Pro soubory přes 12 MiB použij nahrání v Disku a připojení odkazem. Soubory do 12 MiB lze načíst v kuchařce podle podpory formátu v prohlížeči. Větší soubory otevře Disk Google s oprávněním k danému souboru.
- **PDF** stáhne soubor A4 s titulní stranou, obsahem a recepty. Lze vybrat celou kuchařku, výsledek hledání nebo otevřený recept. Přílohy lze otevřít z odkazů v PDF.

## Ukládání a limity

Kuchařka zapisuje změny nejdřív do úložiště prohlížeče. Po krátké prodlevě posílá do Google tabulky skupinu změněných záznamů. Zobrazení editoru na odeslání nečeká. Skutečná doba synchronizace závisí na připojení, Apps Scriptu a jeho kvótách. Stav **Uloženo v Googlu** potvrzuje serverový zápis. Při výpadku zůstane čekající změna uložená v prohlížeči a znovu se zkusí odeslat po obnově spojení.

Při rozdílných úpravách stejného receptu na více zařízeních se zobrazí **Střet změn**. V něm vyber, kterou verzi uložit. Mazání receptu v kuchařce odebere recept a jeho poznámky. Původní soubory na Disku můžeš spravovat přímo na Disku.

Přihlášení platí až 12 hodin. Po vypršení přístupu se znovu přihlas. Data ve frontě zůstávají v prohlížeči. Smazáním dat webu v prohlížeči se odstraní místní kuchařka i případné neodeslané změny. Klíč Groq spravuje Apps Script a jeho vlastník, který má přístup k vlastnostem projektu.

## Podklady a licence

Návrh členění inspirovaly [Apetit Online](https://www.apetitonline.cz/recept/zakladni-recept-na-palacinky), [Good Food](https://www.bbcgoodfood.com/recipes/classic-spaghetti-bolognese), [King Arthur Baking](https://www.kingarthurbaking.com/recipes/small-batch-cinnamon-rolls-recipe) a [dokumentace strukturovaných receptů Google](https://developers.google.com/search/docs/appearance/structured-data/recipe). Ukázkové recepty v aplikaci mají vlastní text.

Ukázkové fotky jsou pod [licencí Unsplash](https://unsplash.com/license). Penne fotografoval [Zoshua Colah](https://unsplash.com/photos/penne-pasta-with-tomato-sauce-dinner-ywly0g7pU1w), lívance [Amber Fisher](https://unsplash.com/photos/a-stack-of-pancakes-covered-in-blueberries-and-syrup-krqTbKwuFgw), salát pochází ze [snímku focaccie a salátu Caprese](https://unsplash.com/photos/focaccia-bread-with-tomato-and-mozzarella-salad-MIRVYFqC3oo).

Licence pro Fraunces, DM Sans, DejaVu, jsPDF a noble-hashes jsou přiložené ve složkách **assets** a **gas**.
