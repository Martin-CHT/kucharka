# Moje kuchařka pro Android

Aplikace používá stejný účet, recepty, složky, štítky a přílohy jako webová kuchařka. V telefonu běží rozhraní zabalené v APK. Stažené recepty tak otevřeš i bez přístupu ke GitHub Pages. Potřebuješ Android 8 nebo novější s aktuálním Android System WebView.

## Jednorázová aktualizace pro správce kuchařky

Původní přístup do Googlu platí 12 hodin. Následující změna přidá obnovu přístupu na telefonu a výběrové stahování. Stávající web funguje dál.

1. V soukromé přihlašovací tabulce otevři **Rozšíření → Apps Script**. Použij projekt, se kterým funguje web. Zálohuj si původní kód, zvlášť pokud sis jej upravil.
2. Otevři [celý soubor Kucharka.gs](gas/Kucharka.gs) a tlačítkem **Copy raw file** zkopíruj jeho obsah. V editoru nahraď dosavadní kód kuchařky a ulož ho. Při standardním nasazení je celý skript v jednom souboru. Nepřidávej druhou kopii funkcí ani starší soubor Code.gs.
3. Vyber **Implementovat → Spravovat implementace**, u používané webové aplikace klikni na tužku, zvol **Nová verze** a potvrď **Implementovat**. Zachovej stávající nasazení i adresu končící na `/exec`. U funkčního webu se znovu nezakládají tabulky, účty ani složky.
4. V anonymním okně otevři svou adresu z [config.js](config.js). V odpovědi hledej `"ok":true`, `"registration":true` a `"mobile":1`. Při požadavku na autorizaci může vlastník spustit v editoru funkci **pripravKucharku** a schválit oprávnění.
5. Pokud ses do Android aplikace přihlásil před touto změnou, nech odeslat rozpracované úpravy. V části **Profil** se jednou odhlas a znovu přihlas. Stav má uvádět, že telefon obnovuje přihlášení automaticky.

U vlastní instalace s upraveným `INSTALL_` zachovej vlastní hodnotu a původní nastavení. Postup se týká víceuživatelské verze [Kucharka.gs](gas/Kucharka.gs) používané v tomto projektu.

## První použití

1. Na telefonu otevři podepsaný soubor APK. Pokud Android požádá o povolení instalace z použitého zdroje, po instalaci můžeš toto povolení opět vypnout.
2. Poprvé se přihlas s internetem stejným jménem a heslem jako na webu. Heslo se do aplikace neukládá. Telefon chrání přístupový klíč pomocí Android Keystore.
3. Otevři **Stažené → Stáhnout vybrané nebo vše**. Buď označ jednotlivé recepty, nebo zapni **Stahovat vše včetně nových receptů**. Volbu potvrď. U položky pouze v cloudu stačí také klepnout na **Stáhnout a otevřít**.
4. Zkontroluj počet receptů v telefonu a stav příloh v **Profilu**. Fotky se ukládají automaticky, videa na přání. Soubor nad 12 MiB je dostupný jen přes odkaz na Disk Google.
5. Nový recept můžeš napsat i bez signálu. V horní liště klepni na stav uložení pro ruční synchronizaci nebo řešení střetu změn. Před odinstalací, vymazáním dat nebo změnou telefonu počkej na potvrzení zápisu do Googlu.

**Odebrání z telefonu** provedeš zrušením výběru ve správě stahování. **Smazat recept** v editoru odstraní recept i v cloudu. Neodeslané záznamy zůstávají chráněné před odebráním ze stažených.

## Během vaření

- **Srdce** uloží recept mezi oblíbené. Spodní lišta umožňuje přepínat všechny, oblíbené a stažené recepty.
- **Displej** zabrání zhasnutí obrazovky při otevřeném receptu. Po opuštění receptu se běžný režim obnoví.
- **Minutka** předá dobu a název jídla aplikaci Hodiny. **Sdílet** nabídne text receptu se zvolenými porcemi a bez soukromých poznámek.
- **Přidat na nákupní seznam** převezme nezaškrtnuté suroviny a množství podle porcí. Při dalším přidání stejné suroviny z téhož receptu se množství aktualizuje. V části **Nákup** můžeš připsat vlastní položky, odškrtávat koupené a sdílet zbývající nákup.
- **PDF** a **zálohu JSON** uložíš systémovým dialogem. Úplná záloha vyžaduje předchozí stažení všech receptů. Záloha obsahuje text a odkazy na přílohy, její obsah je čitelný.
- **Místní profily a ukázka** fungují samostatně. Místní profil se s Googlem propojí až přes **Profil → Připojit Google Disk**.

## Co se synchronizuje

Po otevření aplikace, návratu z pozadí, obnovení připojení a přibližně po 70 sekundách při používání se obnoví seznam receptů. Úpravy se odesílají po krátké pauze v psaní. Po úplném zavření aplikace počká fronta na další spuštění. Úpravy při výpadku zůstávají v telefonu. Při současné změně na dvou zařízeních vybereš svou nebo serverovou verzi.

V režimu výběru obsahuje místní rejstřík i názvy, štítky, časy a názvy surovin ostatních receptů. Postup, množství, poznámky, stav vaření a přílohy se trvale stahují pro vybrané recepty. Nové recepty napsané na telefonu se do výběru přidají automaticky. Vlastní výběr, oblíbené a nákupní seznam platí jen pro příslušný profil v tomto zařízení.

Google vydává krátkodobé relace jako dřív. Aplikace si navíc vyžádá klíč pro obnovu, který nemá časové omezení. Server uchovává jeho otisk a ověřuje verzi hesla při každé obnově. Změna hesla ruší přístupy, stejně jako online odhlášení z konkrétního telefonu. Při odhlášení bez internetu se přístup smaže z telefonu, server se o odhlášení nedozví. Server ponechává nejvýše 12 naposled používaných mobilních přístupů na účet. Stažené recepty jsou v soukromém prostoru aplikace. Používej zámek obrazovky, odemčený telefon umožní číst uložené recepty i bez signálu.

## Sestavení a aktualizace

- [Sestavení APK](https://github.com/Martin-CHT/kucharka/actions/workflows/android.yml) běží na GitHubu při změnách aplikace. [Test v emulátoru](https://github.com/Martin-CHT/kucharka/actions/workflows/android-test.yml) kontroluje přihlašovací formulář Google, otevření místního profilu po restartu a odhlášení. Online test závisí na dostupnosti stávajícího nasazení.
- Pro vlastní sestavení otevři složku **android** v Android Studiu s JDK 17, Android SDK 36 a Gradle 8.11.1. Z kořene repozitáře můžeš spustit `node --test android/tests/*.test.cjs` a `gradle -p android :app:assembleRelease`. Výstup je v `android/app/build/outputs/apk/release`.
- Pro aktualizaci zachovej identifikátor `cz.martincht.kucharka`, zvyš `versionCode` a použij **stejný podpisový klíč**. Výchozí testovací soubor z GitHub Actions má při každém běhu nový podpis, pokud vlastník nenastaví tajné hodnoty `ANDROID_KEYSTORE_BASE64` a `ANDROID_KEYSTORE_PASSWORD`. Ty do zdrojových souborů nepatří.
- Pro podpis přímo na počítači rozbal artefakt **Kucharka-pro-vlastni-podpis**. Připrav si vlastní soubor `kucharka.p12` s aliasem `kucharka` a v rozbalené složce spusť `java -cp apksig.jar Sign.java app-release-unsigned.apk kucharka.p12 Kucharka.apk`. Skript požádá o heslo a ověří oba podpisy. Soukromý klíč s heslem uschovej mimo veřejný repozitář.
- Technické podklady jsou v dokumentaci [nasazení Apps Scriptu](https://developers.google.com/apps-script/concepts/deployments), [Android Keystore](https://developer.android.com/privacy-and-security/keystore), [podpisů Android aplikací](https://developer.android.com/studio/publish/app-signing) a [načítání místního obsahu ve WebView](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content).
