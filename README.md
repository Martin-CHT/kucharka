# Moje kuchařka

## Začni hned

1. Rozbal balíček a otevři **index.html**. Klikni na **Vytvořit vlastní kuchařku**.
2. Vyplň jméno a zvol heslo o délce alespoň 12 znaků. Můžeš použít i krátkou větu. U hesla jde přepnout **Ukázat** a **Skrýt**.
3. Klikni na **Vytvořit moji kuchařku**. Můžeš rovnou přidávat recepty a měnit název kuchařky v **Nastavení**.

Místní profily a recepty jsou uložené v prohlížeči na daném zařízení. Svoje recepty otevřeš přes **Přihlásit se**. Když je tu víc profilů, nejprve vyber své jméno. Kuchařka zůstává otevřená při obnovení stejné karty. Zavřeš ji pomocí **Nastavení → Odhlásit se**. Kuchařka podporuje i více samostatných místních profilů na jednom zařízení.

V **Nastavení → Změnit heslo** zadáš současné a nové heslo. V **Další nastavení → Stáhnout zálohu receptů** získáš soubor s recepty, poznámkami, složkami a štítky. **Přidat recepty ze zálohy** je načte do otevřené místní kuchařky. Záloha obsahuje samotný obsah receptů v čitelné podobě. Ulož si ji tam, kde ji později najdeš.

První místní profil převezme původní místní kuchařku z předchozí verze v témže prohlížeči na téže adrese. Pokud kuchařku přesuneš na jinou adresu webu, použij zálohu nebo připojovací odkaz.

## Kuchařka na webu

1. Rozbal ZIP. V kořeni repozitáře musí být **index.html**, ostatní webové soubory a složky **assets** a **gas**. Přenes také soubor **.nojekyll**. Při aktualizaci dřívějšího vydání přepiš soubory na stejné webové adrese.
2. V repozitáři otevři **Settings → Pages → Build and deployment**. Zvol **Deploy from a branch**, svoji hlavní větev a složku **/ (root)**.
3. Otevři zveřejněnou adresu z nastavení Pages. U projektového webu se typicky podobá **https://uzivatel.github.io/kucharka/**. Pro běžnou práci stačí otevřít tuto adresu a založit místní profil.

## Recepty na více zařízeních

### Když už máš odkaz

Na druhém telefonu či počítači otevři připojovací odkaz. Stiskni **Přejít k přihlášení**, zadej jméno a heslo své online kuchařky a zvol **Otevřít kuchařku**. Zůstaň přitom ve stejné kartě. Příště najdeš profil také přes **Přihlásit se**.

Pokud už máš kuchařku v prohlížeči otevřenou, připojovací odkaz najdeš v **Nastavení → Otevřít na dalším zařízení**. Odkaz pomůže najít správnou kuchařku. Přístup k receptům ověří přihlášení. Fungují také adresy dříve připojených Google Apps Scriptů končící **/exec**.

### První připojení Disku

Tuto část provádí vlastník kuchařky jednou. Ostatním zařízením pak stačí připojovací odkaz a přihlášení.

1. Na zveřejněné adrese se přihlas do místní kuchařky. Otevři **Nastavení → Připojit Google Disk → Odkaz ještě nemám**.
2. Klikni na **Zkopírovat můj kód**. Kuchařka do něj přidá svou webovou adresu a ověření pro první připojení. Pokud prohlížeč schránku zablokuje, ukáže označený text ke zkopírování.
3. Klikni na **Otevřít Apps Script** a zvol **Nový projekt**. V editoru vyber celý výchozí ukázkový kód a vlož místo něj připravený kód z kuchařky. Ulož projekt, například pod názvem *Moje kuchařka*.
4. Vpravo nahoře vyber **Nasadit → Nové nasazení** a typ **Webová aplikace**. Nastav **Spouštět jako Já** a u **Kdo má přístup** zvol **Kdokoli** s možností přístupu bez účtu Google. Potvrď oprávnění k vlastnímu Disku a tabulkám. Pracovní nebo školní účet může tento typ nasazení omezit.
5. Zkopíruj adresu webové aplikace končící **/exec**. Vlož ji do pole **Odkaz ke kuchařce** ve stejné kartě a zvol **Připojit kuchařku**. Chceš-li vzít vlastní recepty s sebou, ponech zaškrtnuté **Přidat k ní moje recepty z tohoto zařízení**.
6. V Google formuláři potvrď jméno, zvol heslo pro online kuchařku a stiskni **Připravit online kuchařku**. Můžeš použít stejné heslo jako v místním profilu. Po dokončení klikni na **Otevřít kuchařku**.

Google vytvoří složku **Moje kuchařka** s tabulkou receptů, samostatnou tabulkou pro hash hesla se solí a složkou **Fotky a videa**. Složka i tabulky zůstávají soukromé. Jedno Google nasazení obsluhuje jednu osobní kuchařku a její účet. Pro jinou online kuchařku použij samostatné nasazení.

Ve složce **gas** je samostatný **Kucharka.gs** se vším, co nový projekt Apps Script potřebuje. K prvnímu připojení použij tlačítko **Zkopírovat můj kód**, aby se do něj doplnila adresa a jednorázové ověření. Stávající online kuchařka z předchozí verze funguje se svou dosavadní adresou a přihlašovacími údaji. Její původní server dál ovládá své dvě tabulky a složku.

Pro místní zkoušku propojení může vlastník spustit **python -m http.server 8000** ve složce webu, otevřít **http://localhost:8000/** a zkopírovat připravený kód z té adresy.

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
