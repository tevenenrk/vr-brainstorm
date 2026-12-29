# Stół Artyleryjski VR + Makieta Katastrof (Meta Quest 3 / 3S)

Strona startowa (`index.html`) to **menu główne** ze wszystkimi 16 trybami — na stronie i w VR:
- **Artyleria** (`artyleria.html`): bronisz wioski przed piechotą i czołgami.
- **Makieta katastrof** (`disasters.html`): kwadratowy miniaturowy świat, na którym wywołujesz katastrofy.
- **Stół pinów** (`pins.html`): matryca wysuwanych pinów (shape display), z której rzeźbisz powierzchnie i która manipuluje przedmiotami.
- **Flak** (`flak.html`): obrona przeciwlotnicza na makiecie z artylerii, ze strefą wybuchów, synchronizacją salw i rolą pilota.
- **Bitwa** (`battle.html`): dwie armie walczą same, a Ty obserwujesz i dosyłasz posiłki.
- **Bomba w skali** (`nuke.html`): makieta 40 × 40 km z miastem i wybuch jądrowy w prawdziwych proporcjach, ze zwolnionym tempem.
- **Bitwa średniowieczna** (`medieval.html`): miecznicy, łucznicy, włócznicy, kawaleria i katapulty; rozstawiasz i dowodzisz oddziałami albo wcielasz się w żołnierza.
- **Kostucha** (`reaper.html`): horror w Mixed Reality na zeskanowanym pokoju. Z Twoich drzwi wychodzi kostucha i powoli idzie do Ciebie. Tryb „Twój pokój” (`src/reaper/mojpokoj.js`) zamiast obrazu z kamer pokazuje model prawdziwego pokoju: na miejscu nakłada się na skan, gdzie indziej stoi swobodnie. Domyślny model to `assets/reaper/salon_na_skan.glb`; na stronie można wybrać inny plik GLB z danymi `extras.pokoj`.
- **Obrona okopów** (`trench.html`): stoisz w okopie ze swoją drużyną i odpierasz kolejne fale wroga; amunicja się kończy, a magazynki noszone są w kieszeniach.
- **Godzilla** (`godzilla.html`): jesteś potworem wysokości ok. 95 m i rozbijasz miasto, a budynki rozpadają się stopniowo, zależnie od siły i miejsca uderzenia.
- **Bitwa na orbicie** (`space.html`): dwie floty nad planetą — krążowniki wypuszczają myśliwce; oglądasz z zewnątrz, pilotujesz myśliwiec z kokpitu (start z hangaru, znaczniki, flary, reaktor jako słaby punkt) albo jako żołnierz z oddziałem robisz abordaż krążownika wroga i odpalasz jego autodestrukcję; łodzie desantowe wbijają się w burty i wypuszczają po 20 żołnierzy, a Ty możesz lecieć w jednej z nich.

- **Plastelina** (`clay.html`): bryła plasteliny na obrotowym talerzu, którą formujesz dłońmi (śledzenie dłoni) albo kontrolerami — wgniatasz, wyciągasz, wygładzasz, dokładasz i malujesz.
- **Postać** (`character.html`): manekin ze stawami w naturalnej wielkości — stoi, chodzi i odtwarza wczytane pliki ruchu (BVH, JSON, CSV). Można na niego nałożyć jedną z 9 postaci z takielunkiem (ASSETY_VR) albo własny plik GLB, a postać wykonuje te same ruchy oraz ruchy z paczki (taniec, siadanie, gesty…). Umie też walczyć: ciosy, kopnięcia, uniki, akrobacje, upadki liczone fizyką i sparing dwóch postaci.

Przed powrotem do menu w każdym trybie pojawia się napis „Wracam do menu głównego…” (`src/powrot.js`), więc wiadomo, że to wczytywanie, a nie zacięcie.
Tryb zmieniasz zawsze przez menu główne: „☰ Menu główne” na stronie albo w menu VR trybu. Każdy tryb to osobna strona, więc przy
wyjściu przeglądarka zwalnia całą jego pamięć (`src/powrot.js` dodatkowo od razu oddaje pamięć karty graficznej i dźwięku).
W goglach, które to potrafią, następna strona otwiera się od razu w VR; w pozostałych trzeba kliknąć „Wejdź w VR”.

Symulator WebXR: przed Tobą lewituje prostokątna platforma, a na niej miniaturowy kawałek
świata 1 km × 4 km (skala 1:2000, czyli 0,5 m × 2 m). Są tam pagórki, lasy, jezioro, stawy
i pola. Przy bliższej krawędzi stoją Twoje działa, a **za nimi Twoja wioska**. Z dalekiego
końca nadciągają fale piechoty i **czołgów**, omijając wodę, i palą domy we wiosce. Gra kończy
się, gdy spłonie cała wioska. Kolejną falę możesz wysłać w każdej chwili, nawet gdy
poprzednia jeszcze trwa.

Nie trzeba niczego budować ani instalować. To czysty HTML i JavaScript (Three.js jest
dołączony w `vendor/`), który działa w przeglądarce Meta Quest.

## Sterowanie (Quest)

| Przycisk | Akcja |
|---|---|
| **Promień z kontrolera** | celowanie w teren na stole |
| **Spust** | salwa ze wszystkich gotowych dział |
| **Spust 2× szybko** | ogień ciągły: każde działo strzela, gdy tylko się załaduje (kolejny spust = stop) |
| **Prawa gałka ↑/↓** | kąt lufy 15°–85° (im wyżej, tym bardziej pocisk spada z góry) |
| **Prawa gałka ←/→** | zmiana amunicji |
| **Klik prawej gałki** | zablokuj / odblokuj cel w miejscu |
| **Trzymaj A i przesuń promień** | wyznacz prostokątny obszar ostrzału (pociski spadają losowo w obszarze) |
| **A krótko** | usuń obszar |
| **B** | menu opcji (klikasz promieniem i spustem) |
| **Grip, jedna ręka** | chwyć platformę: przesuwanie i obrót |
| **Grip, obie ręce** | skalowanie (0,15× – 25×), obrót i przesuwanie |
| **Lewa gałka** | obrót platformy (←/→) i zoom (↑/↓) wokół punktu, w który celujesz |
| **X** | ustaw platformę przed sobą |
| **Y** | wyślij kolejną falę (nawet gdy poprzednia trwa) |

Na lewym kontrolerze jest panel z falą, liczbą trafień, stanem wioski, kątem lufy,
paskami ładowania każdego działa i odległością/czasem lotu do celu. Menu pojawia się
w tym samym miejscu.

### Amunicja
| Rodzaj | Działanie |
|---|---|
| **Odłamkowo-burząca** | wybuch o promieniu 40 m i lej w ziemi. Niszczy czołg przy bliskim trafieniu, dalsze tylko go uszkadza. |
| **Kasetowa** | rozrywa się ok. 140 m nad celem i rozrzuca 18 podpocisków w promieniu ~65 m. Świetna na piechotę, słaba na czołgi. |
| **Zapalająca** | rozprysk płonących odłamków i strefa ognia (50 m, 14 s). Pali drzewa i domy, zabija piechotę w ogniu i powoli niszczy czołgi. |
| **Głowica atomowa** | strzela tylko jedno działo (środkowe), potem 25 s przerwy. Wybuch to błysk, kula ognia, **grzyb atomowy** i **fala uderzeniowa**. Fala rozchodzi się po terenie i niszczy piechotę, czołgi, drzewa i domy do ok. 450–520 m. Zostawia ogromny lej. |

Czołgi mają 3 punkty wytrzymałości. Uszkodzone jaśnieją, a zniszczone zostają jako dymiące wraki.
Czołgi palą domy z dystansu i szybciej niż piechota.

### Opcje (menu)
- **liczba dział:** 1–8;
- **czas ładowania:** każde działo ma swój, ±15% od wartości z menu;
- **kąt lufy;**
- **szybkość pocisków:** 25%–300%;
- **trudność;**
- **amunicja.**

W menu są też przyciski **Następna fala** i **Nowa gra**.

Ustawienia są zapamiętywane w przeglądarce.

### Balistyka
Kąt lufy ustawiasz sam, a gra dobiera ładunek (prędkość wylotową), żeby trafić w cel.
Kolory toru:
- **zielony:** pocisk spadnie tam, gdzie celujesz;
- **pomarańczowy:** tor zasłania wzgórze (zwiększ kąt);
- **czerwony:** cel poza zasięgiem przy tym kącie (zmniejsz kąt).

### Zniszczenia
- Każdy pocisk zostawia **lej** (wgłębienie z wałem ziemi) i osmalony teren.
- Pociski palą drzewa i burzą domy, także Twoje, więc uważaj przy ostrzale wioski.

Tryby:
- **Wejdź w VR:** wirtualny pokój.
- **Mixed Reality:** passthrough, czyli platforma unosi się w Twoim prawdziwym pokoju.

## Tryb: Strzelanka (drużynowa)

`strzelanka.html` — dwie drużyny (Jastrzębie i Skorpiony, 4–8 na 4–8), do 50 trafień albo 10 minut. Grasz razem z botami.

- **Mapy:** Osada (miasteczko z piętrowymi domami) i Port (kontenery, hale, suwnica). `?mapa=port` otwiera od razu Port.
- **Broń:** karabin, pistolet maszynowy, strzelba, snajperka z działającą lunetą, zawsze pistolet i dwa granaty. Można uderzyć kolbą.
- **VR:** lewa gałka ruch, prawa obrót / skok / kucnięcie, spust strzał, chwyt drugą dłonią przy lufie, A przeładuj, B zmiana broni, spust drugiej ręki granat, X wyniki, Y menu.
- **Komputer:** WASD, Shift, Spacja, C, mysz, R, Q, G, V, Tab, Esc.

## Tryb: Walka na ulicy

`walka.html` — bijatyka wręcz: dziesięć fal z dwoma szefami (Żelazny Książę, Smok) albo gra bez końca o rekord.

- **VR:** liczy się prawdziwy ruch pięści (szybciej = mocniej), obie pięści przed twarzą to blok. A kopnięcie, X kolano, B furia, prawa gałka w górę odskok, Y menu.
- **Komputer:** lewy przycisk myszy seria ciosów, prawy blok, E / Q / F kopnięcia i podbródkowy, Spacja odskok, R furia.
- Blok w ostatniej chwili to kontra, trafienia ładują furię, w co drugiej fali pojawia się apteczka.

## Tryb: Pojedynek na miecze

`miecze.html` — szermierka jeden na jednego na zamkowym dziedzińcu: turniej z sześcioma przeciwnikami, pojedynek z wybranym albo trening z drewnianym partnerem.

- **Miecz jest bryłą z masą:** ma środek ciężkości, bezwładność i ostrze. Dłonie ciągną go z ograniczoną siłą (480 kroków fizyki na sekundę), a rysowane ręce trzymają prawdziwą pozycję miecza. Klingi zderzają się, ślizgają po sobie, zatrzymują w zasłonie i na ścianach. Mocna część klingi (przy jelcu) wygrywa ze słabą.
- **Skutek trafienia** wynika z energii, ustawienia ostrza, miejsca i zbroi (`skutek` w `bron-miecze.js`): płaz obija, płyty trzeba omijać albo ogłuszać, koszula, przeszywanica i kolczuga chronią inaczej. Jeden zamach to jedna rana. Pchnięcie wchodzi w ciało i trzeba je wyjąć tą samą drogą.
- **Przeciwnik** używa tej samej fizyki i nie ma nagranych cięć: wybiera gardę, dystans i miejsce, którego gracz nie zasłania, zasłania się klingą w torze cięcia, odpowiada po zasłonie, przepycha się, kopie i robi zwody. Widzi zamach z opóźnieniem, więc zwody i szybkie cięcia działają też na niego.
- **Rany:** zraniona ręka słabnie i może upuścić miecz (podniesie go albo się podda), noga kuleje, głębokie rany krwawią i osłabiają, cios w głowę ogłusza. Mocne, czyste cięcie może odciąć kończynę (opcja „Krew i rany” to wyłącza). Gracz ma takie same rany.
- **Tępa broń:** sparing do pięciu trafień. **Trening** pokazuje prędkość i ustawienie ostrza każdego cięcia.
- **VR:** miecz w prawej albo lewej dłoni (kąt do wyboru), druga dłoń łapie rękojeść przyciskiem bocznym, A kopnięcie, prawa gałka odskok / kucnięcie, Y menu.
- **Komputer:** WASD, lewy przycisk cięcie w stronę ruchu myszy, prawy zasłona, E lub kółko pchnięcie, F kopnięcie, Spacja odskok, X zmiana miecza, C kucnięcie.

Pliki w `src/arena/`: `miecze.js` (gra), `klinga.js` (fizyka klingi), `szermierka.js` (tory cięć, zasłony, praca nóg), `szermierz.js` (przeciwnik), `bron-miecze.js` (miecze i skutki trafień), `dziedziniec.js` (mapa). Tekstury zamku robi `narzedzia/arena-tekstury-zamek.py`.

## Tryb: Jeden na wszystkich

`jeden.html` — brutalna bijatyka „sam na wszystkich” w nocnym klubie: siedem sal na jednej trasie (hol → magazyn → kuchnia → bilard → sala taneczna → VIP → gabinet Barona) albo gra bez końca.

- **Przedmioty:** ponad 40 rodzajów rzeczy (butelki, krzesła, kije, patelnie, noże, siekiery, gaśnice, broń palna…), około 285 sztuk na mapie. Każdą można złapać, bić nią i rzucać. Szkło pęka, kije i krzesła się łamią, ostrza wbijają się po rzucie, gaśnica wybucha obłokiem, który oślepia.
- **Przeciwnicy:** oprychy, osiłki, ochroniarze, miecznicy i najemnicy. Każdy wygląda inaczej (cera, włosy, zarost, ubranie, czapki, okulary, kominiarki — nakrycie głowy spada po ciosie). Biją tym, co mają, strzelają, rzucają i biegną po rzeczy leżące na podłodze. Kolega na linii strzału wstrzymuje ogień tylko na chwilę. Pięści, kije, rzucone rzeczy i kule ranią także swoich, a oślepiony macha na oślep. Ranny wolniej chodzi, zgina się i opuszcza gardę. Gdy ktoś obok padnie, potrafią się zawahać. Jęczą i krzyczą nagranymi głosami (`assets/okopy`). Broń można im wyrwać z ręki, a ich samych złapać i rzucić w kolegów.
- **Broń w ciele:** rana jest kanałem w ciele. Tą samą drogą, którą ostrze weszło, wychodzi lekko i bez szarpania. Ciągnięte pod kątem klinuje się i ciągnie za sobą ciało (żywe i martwe), a mocne szarpnięcie w bok (mniej więcej od 2 m/s) przecina ciało, aż ostrze wyjdzie bokiem; miecz, tasak i siekiera mogą tak odciąć rękę. Młotek, łom, rura, kij i podobne tępe narzędzia grzęzną po bardzo mocnym ciosie w głowę albo tułów (progi `GRZEZNIE` w `jeden.js`) i trzeba je wyszarpnąć. Broń można też zostawić w ciele i wyjąć później.
- **Trzymanie jedną ręką:** dłoń łapie to miejsce, którego dotyka (kark, ręka, noga), a ciało wisi na niej fizycznie. Drugą ręką można bić trzymanego, użyć broni albo strzelać. Przyciągnięty do siebie jest żywą tarczą przed ciosami i kulami, a wyrzucony zamachem przewraca innych. Zdrowy po chwili się wyrwie, osłabiony słabiej się broni. Działa też na leżących i zabitych.
- **Trafienia bez gotowych animacji:** ciało przeciwnika jest liczone fizycznie. Cios, kopniak czy kula popycha dokładnie trafione miejsce w kierunku i z siłą uderzenia, a przeciwnik sam ratuje równowagę krokami, łapie się za ranę, utyka albo pada. Śrut i mocne kopnięcia odrzucają go do tyłu, a uderzenie o ścianę dodatkowo boli.
- **Rany:** siniaki, dziury po kulach i rozcięcia zostają na ciele w miejscu trafienia, krew ścieka i plami podłogę. Katana, siekiera, tasak, strzelba z bliska i wybuch mogą odciąć rękę, nogę lub głowę. Opcja „Krew i rany” w menu wyłącza krew, rany i odcinanie (reakcje fizyczne zostają).
- **Zwolnione tempo:** zużywa pasek skupienia (albo bez limitu — opcja w menu). Pociski lecą naprawdę, więc widać je i można zejść z drogi.
- **VR:** chwyt łapie rzecz, broń przeciwnika albo jego samego, puszczenie w ruchu to rzut, spust strzela, B zwalnia czas, A kopnięcie, X kolano, prawa gałka unik / kucnięcie, Y menu. Drugą ręką można podtrzymać długą broń palną i białą (cios oburącz jest mocniejszy). Rzecz puszczona przy biodrze zostaje za pasem, a rzuconą w gracza można złapać w locie zaciśniętą, pustą dłonią. W goglach gra prosi o 72 obrazy na sekundę, a gdy nie nadąża, ogranicza dym, leżące ciała i liczbę ludzi naraz.
- **Komputer:** WASD, Shift, lewy przycisk cios / zamach / strzał, prawy blok / celowanie, E weź lub odbierz, Q rzuć, X za pas / wyjmij, F kopnięcie, V chwyć i rzuć przeciwnikiem (gdy go trzymasz: lewy przycisk bije, prawy zasłania się nim), trzymany lewy przycisk prowadzi przeciwnika na wbitej broni, puszczony wyjmuje ją tą samą drogą (tępą wyszarpuje), a prawy szarpie w bok i rozcina, R zwolnione tempo, Spacja unik, C kucnięcie.

**Na telefonie (Android, przeglądarka Chrome):** „Jeden na wszystkich” i „Pojedynek na miecze” mają sterowanie dotykowe, które włącza się samo (`?dotyk=1` wymusza je na komputerze, `?dotyk=0` wyłącza).

- Lewy kciuk to gałka ruchu, prawy — rozglądanie się; przyciski ciosu, bloku i zasłony pozwalają przy okazji przesuwać palec. W „Jeden na wszystkich” widok lekko dociąga się do celu przy ciosie i strzale. W „Pojedynku” sam pilnuje przeciwnika, a miecz tnie w stronę machnięcia palcem.
- „Graj” włącza pełny ekran w poziomie. Wyjście z pełnego ekranu, inna aplikacja albo obrót do pionu zatrzymuje grę i pokazuje menu.
- Rozdzielczość zaczyna od najwyżej 1,5 piksela na punkt i schodzi, gdy telefon nie nadąża. Całość jest w `src/arena/dotyk.js`; gra podaje tylko listę przycisków.

**Jedna trasa i prawdziwe drzwi:**

- **Trasa bez wracania:** każda sala ma jedno wejście i jedno wyjście do następnej. Dawniej bilard był ślepą salą (trzeba było wracać przez salę taneczną), a z holu dało się wejść od razu na parkiet — teraz przejście z holu zasłania roleta, a z kuchni prowadzą nowe drzwi prosto do bilardu.
- **Zamki:** drzwi do następnej sali są zamknięte (czerwona lampka nad futryną), dopóki w obecnej ktoś stoi na nogach. Po wyczyszczeniu sali zamek szczęka, lampka robi się zielona, a skrzydła odchylają się od gracza. Kolejna sala jest obsadzana, zanim drzwi się otworzą, więc nikt nie pojawia się na oczach gracza.
- **Posiłki wychodzą z drzwi:** każda sala ma drzwi służbowe z wnęką za ścianą (zaplecze, wyjście na zewnątrz) albo zamknięte drzwi do sąsiedniej sali. Nowy przeciwnik staje za nimi, drzwi otwierają się z hukiem, a on wychodzi do sali i dopiero wtedy zaczyna walczyć; potem drzwi się zamykają. Gracza zatrzymuje próg — do wnęk i zamkniętych sal wejść się nie da, także gdy skrzydło jest akurat uchylone.
- W trybie bez końca drzwi między salami są otwarte, a posiłki wychodzą z drzwi służbowych w całym klubie.
- Opis drzwi jest w mapie (`B.drzwi` w `klub.js`: środek otworu, strona, sale po obu stronach), a strefy mówią, którymi drzwiami się wchodzi (`wej`) i z których wychodzą posiłki (`drzwi`). Skrzydła, zamki i kolizję prowadzi `drzwi.js`.

**Światło, cienie i dźwięk:**

- **Światło z lamp sali na postaciach:** każda postać (także własne ręce i odcięte części) dostaje trzy najmocniejsze lampy ze swojego pomieszczenia — z kierunkiem, kolorem i odblaskiem — oraz jasną obwódkę pod światło. Wcześniej postacie były oświetlone płasko, samym kolorem z mapy światła. Na parkiecie świeci na nie od dołu podłoga, a reflektory omiatają je kolorem. Wystrzał na ułamek sekundy rozświetla wszystkich obok. Liczy to shader postaci, liczba świateł sceny jest stała, więc nic się nie kompiluje w trakcie walki.
- **Cienie:** zamiast jednej plamy pod biodrami każda część ciała (głowa, tułów, kolana, przedramiona, stopy) rzuca miękką plamę odsuniętą od najmocniejszej lampy, a przy samej podłodze dochodzi ciemny cień kontaktu. Leżące ciało ma cień w swoim kształcie. Wszystkie cienie to jedno polecenie rysowania.
- **Klub:** poświata wokół lamp i neonów, cętki z lustrzanej kuli wędrujące po ścianach i podłodze, plamy światła pod reflektorami, dym w snopach, membrany głośników drgające w rytm. Każdy z tych efektów to jedno polecenie rysowania, a ruch liczy karta graficzna.
- **Trafienia:** błysk w miejscu mocnego ciosu, pierścień przy nokaucie, kurz, gdy ciało pada na podłogę.
- **Rzeczy zderzają się ze sobą:** rzucona butelka tłucze butelki na stole, krzesło zmiata kufle. Każda rzecz jest do tego kapsułą wzdłuż swojej najdłuższej osi, a lekkie muśnięcie nie budzi leżących rzeczy.
- **Dźwięk:** wszystkie odgłosy walki idą przez wspólny pogłos sali i kompresor, są słyszalne z lewej albo prawej strony, a wysokość każdego uderzenia jest lekko losowana. Doszły: trzask przy mocnym ciosie w głowę, tąpnięcie nokautu, własny ból, bicie serca przy małym życiu, kroki zależne od podłogi (marmur, beton, kafle, dywan), kroki przeciwników, sygnał wyczyszczonej sali i wejście szefa. Pogłos i cichy szum zmieniają się z pomieszczeniem, a muzyka poza salą taneczną dochodzi stłumiona, jak zza ściany.
- **Płynność:** nowe efekty korzystają z gotowych pul i stałej liczby shaderów. Gdy gogle nie nadążają, gra najpierw wyłącza cętki i dalekie cienie, potem poświaty.
- **Muzyka szefa:** przy wejściu do sali z szefem dochodzi trzecia, cięższa warstwa muzyki.

**Fizyka i poprawki błędów:**

- **Ciało nie wylatuje przez sufit ani przez ścianę:** podłogą dla części ciała jest tylko to, na czym ta część już prawie leży (dawniej każdy blat do 35 cm wyżej jednym szarpnięciem wyrzucał całe ciało w górę — aż na dach, co blokowało etap). Nad głową jest strop, a szybka część ciała sprawdza tor od poprzedniej klatki, więc nie przelatuje przez cienką ścianę do sąsiedniej sali ani poza budynek.
- **Rzucone rzeczy nie zawisają w powietrzu:** zderzenie w locie liczone jest względem ściany, a nie wzdłuż toru (dawniej co trzecia rzecz rzucona wzdłuż ściany albo nisko nad podłogą stawała w miejscu). Rzeczy leżące na rozbitym krześle czy skrzynce spadają.
- **Blok pustą ręką w goglach** nie zatrzymuje już gry, a pojedynczy błąd w klatce nie zamraża obrazu.
- **Przeciwnicy:** strzelec, któremu skończyły się naboje, nie blokuje ognia pozostałym; ten, kto podniósł broń palną, oddaje kolejkę do ataku wręcz; rozbita butelka w ręku przeciwnika zostaje w jego ręku jako tulipan (dawniej dawała nieskończone punkty za „odebranie”).
- **Etapy:** sala nie jest „czysta” w chwili, gdy właśnie wchodzi ostatni z posiłków; żywy przeciwnik, który mimo wszystko znalazł się poza areną, wraca wejściem do sali; nowa gra nie dziedziczy dymu, komunikatów ani odporności z poprzedniej.
- **Sterowanie:** unik w goglach naprawdę przesuwa gracza; z jednym kontrolerem widać drugą rękę; rozłączony kontroler puszcza spust i chwyt; przełączenie okna nie zostawia wciśniętego bloku ani ognia; pauza blokuje rzut trzymanym; próba odebrania broni nieoszołomionemu szefowi nie wyrzuca własnej.
- **Dźwięk przestrzenny** zaczyna się od razu we właściwym miejscu (dawniej początek strzału brzmiał z miejsca poprzedniego dźwięku), a promień wzroku i kul idący dokładnie wzdłuż osi mapy nie przechodzi przez ściany.

**Wydajność (żeby nie cięło):**

- **Nic nie doczytuje się w walce:** zaraz po wczytaniu jedna klatka rysuje w rogu ekranu wszystko, co czeka w zapasie, więc karta dostaje siatki i kości każdej postaci od razu (dawniej ok. 0,5 MB przy pierwszym pojawieniu się każdego przeciwnika — razem ponad 2 MB w trakcie gry).
- **Odblaski lamp na podłodze** są pogrupowane salami: piksel podłogi liczy tylko lampy swojej sali zamiast sprawdzać wszystkie 40. Obraz jest identyczny, a ujęcia na podłogę rysują się w teście o 30–65% szybciej.
- **Mniej śmieci w pamięci:** fizyka ciała, pozy postaci, przenoszenie pozy na model i zderzenia ze światem nie tworzą już co klatkę tablic, napisów ani obiektów — w ustalonej walce z pięcioma przeciwnikami zostaje ok. 49 kB na klatkę zamiast 115 kB, czyli rzadsze przerwy na sprzątanie pamięci.
- **Strzał ze śrutówki** zostawia najwyżej trzy rany na osobę (osiem naraz przycinało klatkę).

Pliki: `jeden.js` (gra), `napastnik.js` (przeciwnik z bronią), `bezwlad.js` (fizyka trafionego ciała), `rany.js` (rany, odcinanie, krew), `przedmioty.js` (rzeczy i ich fizyka), `wyglad.js` (różny wygląd ludzi, czapki i okulary), `klub.js` (mapa), `drzwi.js` (drzwi: skrzydła, zamki, próg), `klub-swiatla.js` (parkiet, ekran, reflektory, lustrzana kula), `blask.js` (światło lamp na postaciach, poświaty). Dźwięki walki są w `src/character/dzwiek.js`, muzyka w `muzyka.js`. Tekstury klubu robi `narzedzia/klub-tekstury.py`.

Kod tych trybów jest w `src/arena/`. Mapy są opisane w `mapy.js`, a ich światło jest policzone z góry — po każdej zmianie mapy trzeba uruchomić `node narzedzia/arena-swiatlo.mjs assets/arena <osada|port|zaulek|klub|dziedziniec> 80` (inaczej gra ostrzega w konsoli, że światło jest nieaktualne).

## Tryb: Makieta katastrof

Kwadratowy świat 2 × 2 km (0,8 m × 0,8 m na stole). Są w nim:
- miasteczko z siatką ulic, wieżowcami, blokami, domkami i kościołem;
- plaża z parasolami, hotelami i molo, przylądek z latarnią i kawałek morza;
- ośnieżone góry ze zbiornikiem i **tamą**;
- **wulkan**;
- pustynia z wydmami i mesami, pola z farmami, lasy;
- rzeka do morza z mostami i sieć dróg.

Po ulicach i plaży chodzi ~430 ludzików, a po drogach jeździ 80 samochodów. Woda i lawa to prawdziwa
symulacja przepływu po terenie, więc powódź, fala z tamy i tsunami płyną dolinami i ulicami,
a lawa spływa zboczem.

| Katastrofa | Jak działa |
|---|---|
| 🎯 **Lawina** | Śnieg zsuwa się z gór, zasypuje drzewa, drogi i ludzi. Zostawia jęzor śniegu. |
| **Powódź** | Ulewa, wezbrana rzeka i podnoszący się poziom morza zalewają niżej położone tereny. |
| 🎯 **Trzęsienie ziemi** | Makieta się trzęsie, pękają szczeliny, walą się budynki, schodzą osuwiska. Blisko tamy może ją urwać, a pod morzem wywołuje tsunami. |
| 🎯 **Bomba atomowa** | Błysk, grzyb, fala uderzeniowa, lej, wywołane pożary. |
| **Tsunami** | Morze się cofa, potem nadchodzi wysoka fala. Zalewa plażę i miasto, porywa ludzi i auta. |
| 🎯 **Pożar lasu** | Ogień przenosi się z drzewa na drzewo z wiatrem z zachodu i zapala domy. |
| **Urwanie tamy** | Tama pęka, a fala ze zbiornika rusza doliną przez miasto do morza. |
| **Superwulkan** | Wstrząsy i puchnięcie stożka, potem erupcja. Jest kolumna popiołu z błyskawicami, bomby wulkaniczne, spływy piroklastyczne, lawa, opad popiołu i ciemne niebo. |
| 🎯 **Godzilla** | Płynie od morza, wstaje na płyciźnie i idzie w miejsce, które wskażesz. Depcze i przewraca domy, zieje promieniem, zmiata wszystko ogonem. Wojsko wysyła czołgi i samoloty. Kolejne wskazanie zmienia jej kierunek, a po kilku minutach wraca do morza. Silny wybuch obok niej ją rozwściecza albo przepędza. |
| 🎯 **Meteoryt: mały, średni, wielki, zagłada** | Leci z ognistym warkoczem i wybija krater (im większy, tym głębszy). Fala uderzeniowa wali domy, wybuchają pożary, na dnie krateru świeci stopiona skała. Uderzenie w morze wywołuje tsunami, a obok tamy ją urywa. |
| 🎯 **Deszcz meteorytów** | Przez pół minuty spadają dziesiątki mniejszych kamieni wokół wskazanego miejsca. |

🎯 oznacza, że wybierasz katastrofę w menu, potem wskazujesz miejsce promieniem i naciskasz spust.
Pozostałe startują od razu. Katastrofy mogą trwać jednocześnie.

Dym, ogień, pył i piana to miękkie obłoki rysowane jednym poleceniem (`src/disasters/czastki.js`), więc wyglądają lepiej,
a kosztują mniej niż dawne kule. Gdy gogle nie nadążają, nowych obłoków powstaje automatycznie mniej.
Domy osiadają albo przewracają się w kierunku siły i zostawiają gruz, drzewa padają, a auta i ludzi wyrzuca w powietrze.

Sterowanie w VR:
- spust: uruchom (albo kliknij w menu);
- **B**: menu katastrof;
- **A**: pauza;
- prawa gałka ↑/↓: tempo czasu 0,25×–4×;
- **Y**: odbuduj świat;
- **X**: makieta przed siebie;
- grip: chwyć i skaluj makietę, tak jak w artylerii.

Na komputerze:
- `1`–`8`: wybór katastrofy, `9`: Godzilla;
- `Z`, `X`, `C`, `N`: meteoryt mały, średni, wielki, zagłada; `M`: deszcz meteorytów;
- klik: uruchom w miejscu kursora;
- `Spacja`: pauza;
- `+`/`-`: tempo;
- `R`: odbuduj świat;
- `O`: menu;
- `H`: zostań mieszkańcem.

**Zostań mieszkańcem** (przycisk w menu, na komputerze `H`):
1. Wybierasz katastrofę i jej siłę. Nic się jeszcze nie zaczyna.
2. Wskazujesz, gdzie ma uderzyć (jeśli dana katastrofa tego wymaga).
3. Wskazujesz, gdzie chcesz stać. Świat staje się naturalnej wielkości i widzisz go oczami człowieka.
4. Chodzisz po spokojnym mieście, a katastrofę uruchamiasz przyciskiem **A** (na komputerze `Enter`). Słychać wtedy syrenę.

W skórze mieszkańca: lewa gałka — chodzenie (wciśnięta: bieg), prawa — obrót, **B** — menu (od nowa, inna katastrofa, tempo),
**X** — nieśmiertelność, lewy **Y** — powrót do makiety. Na komputerze: `WSAD`, `Shift`, przeciąganie myszą, `I`, `R` — od nowa, `Esc`.
Woda porywa, ogień parzy, walące się domy zasypują, a jeśli dotrwasz do końca, gra powie, że przeżyłeś.
Po śmierci zaczynasz od nowa w tym samym miejscu, z odbudowanym światem.

## Tryb: Stół pinów

Stół 1,5 × 2 m z matrycą kwadratowych pinów: domyślnie **300 × 400 = 120 000 pinów po 5 mm**, wysuw do 12 cm.
Wysokości pinów siedzą w teksturze, a karta graficzna ustawia każdy pin sama, więc ruch tysięcy pinów naraz nie
obciąża JavaScriptu. Rozdzielczość zmienisz w menu, od 150 × 200 (10 mm) do 400 × 533 (3,75 mm).
Jeśli gogle nie nadążają, zmniejsz ją albo wyłącz „Cienie”.

| Narzędzie | Działanie |
|---|---|
| **Pędzel** | Trzymasz spust i malujesz po pinach. Tryby: podnieś, opuść, wygładź, wyrównaj, zeruj. Prawa gałka ↑/↓ wysuwa lub chowa piny pod promieniem w każdym narzędziu, a ←/→ zmienia wielkość pędzla. |
| **Splajny** | Trzymasz spust na obu rękach i rysujesz w powietrzu dwie krzywe. Po puszczeniu piny wyjeżdżają do powierzchni rozpiętej między nimi. Jedna krzywa daje grzbiet. |
| **Przedmioty** | Prostopadłościan, sześcian, kula i walec z fizyką. Chwytasz je gripem, możesz rzucać. |
| **Wciskanie** | Końcówką kontrolera wciskasz piny jak w glinie (można wyłączyć opcją „Dotyk”). |

Programy, w których piny manipulują przedmiotami (wybierasz w menu, potem spust na przedmiocie):

| Program | Działanie |
|---|---|
| **Podpieraj** | Piny podjeżdżają pod spód, także pod przechylony przedmiot. Gdy puścisz przedmiot w powietrzu, zawisa, aż piny go podeprą. |
| **Przenieś** | Wskazujesz przedmiot i cel. Ściana z pinów pcha przedmiot do celu i hamuje przy nim. |
| **Obracaj** | Trzy obrotowe ramiona z pinów kręcą przedmiotem w miejscu. |
| **Przewróć** | Piny unoszą połowę podstawy i przedmiot przewraca się na inną ścianę. Ogranicznik nie pozwala mu się toczyć dalej. |
| **Podrzuć** | Szybkie wybicie pinami. |
| **Kopiuj kształt** | Piny w innym miejscu odtwarzają kształt przedmiotu na żywo. |

Gotowe kształty:
- płasko;
- teren;
- fale (animacja);
- makieta miasta;
- płaskorzeźba twarzy;
- piramidy;
- kopuła;
- napis;
- **obraz z pliku**: jasność daje wysokość, a piny dostają kolory zdjęcia.

Nad stołem wisi **kamera na bramownicy**. Obok stołu jest monitor z obrazem głębi, na którym widać rozpoznane
przedmioty, ich wymiary, kąt obrotu i wysokość.

Sterowanie w VR:
- spust: narzędzie;
- **A**: tryb pędzla albo program;
- **B**: menu;
- grip przy przedmiocie: chwyć go, w innym miejscu: chwyć stół (oburącz: skala);
- lewa gałka: obrót i zoom stołu;
- **X**: stół przed siebie;
- **Y**: cofnij.

Na komputerze:
- klik: narzędzie;
- `Shift` + przeciągnięcie: maluj albo rysuj splajn (dwa razy, `Enter` dla jednej krzywej);
- `Q`/`E`: podnieś albo opuść;
- `[`/`]`: pędzel;
- `1`–`5`: tryby pędzla;
- `T`: narzędzie;
- `A`: program;
- `Z`: cofnij;
- `O`: menu.

## Tryb: Flak (obrona przeciwlotnicza)

Ta sama makieta 1 × 4 km co w artylerii. Klucze bombowców (a od 3. fali także myśliwców) lecą nad
Twoją wioskę i zrzucają bomby. Klucze manewrują, a gdy obok wybucha flak, robią uniki. Masz do **30 dział**
przeciwlotniczych na krzyżowych podstawach.

- **Strefa wybuchów:** prostopadłościan w powietrzu. W VR **trzymasz A** i rozciągasz go między końcówkami obu
  kontrolerów. Prawa gałka ↑/↓ zmienia wysokość strefy, a ←/→ jej wielkość. Nad strefą widać,
  **za ile sekund** wybuchną pociski.
- **Tryby ognia:**
  - **Zsynchronizowany:** działa same dobierają opóźnienia strzałów, tak by wszystkie pociski wybuchły
    w strefie w jednej chwili, i odliczają czas do wybuchu.
  - **Pojedyncza salwa:** wszystkie gotowe działa strzelają od razu.
  - **Ogień ciągły:** każde działo strzela, gdy tylko się przeładuje. Włącza go **podwójny spust** w każdym
    trybie (albo pojedynczy w trybie „ciągły”), a kolejny spust zatrzymuje.
- **Ustawienia w menu:**
  - promień rażenia pojedynczego pocisku (20–250 m);
  - prędkość samolotów (30–250%);
  - poziom manewrowania: brak, lekkie, średnie albo agresywne. Od niego zależy, jak często i jak ostro klucze
    skręcają, zmieniają wysokość i robią uniki;
  - liczba dział (1–30).
- **Pociski** mają zapalnik czasowy i wybuchają w powietrzu: błysk, czarny obłok i drobne odłamki. Trafienie
  zależy od prawdopodobieństwa (im bliżej samolotu wybuch, tym większa szansa). Trafiony samolot dymi,
  a zestrzelony spada korkociągiem i rozbija się.
- **Predykcja:** cienkie przerywane linie pokazują tor każdego samolotu na 30 s naprzód, z kropkami co 10 s.
  Żółte romby pokazują, gdzie samoloty będą w chwili wybuchu. Gdy klucz zmienia manewr, predykcja się zmienia.
- **Pilot:** w menu wybierasz rolę „Pilot samolotu”. **Siedzisz w kabinie bombowca**, a makieta w skali 1:1 przesuwa się
  i obraca wokół Ciebie (deska rozdzielcza i rama kabiny są stałe, dla wygody). Prowadzisz prawą gałką,
  a spustem zrzucasz bomby. Działa AI celują w Ciebie z wyprzedzeniem.
- **Podgląd z samolotu (rola działa):** obraz w obrazie zza samolotu albo z kokpitu wybranego samolotu.
  W VR jest na panelu nad lewą ręką, a na komputerze w rogu ekranu. Klik prawej gałki zmienia widok,
  a klik lewej wybiera następny samolot.

Sterowanie w VR:
- spust: ognia (albo bomby jako pilot);
- **B**: menu;
- **Y**: następna fala;
- **X**: makieta przed siebie;
- grip: chwyć makietę;
- lewa gałka: obrót i zoom.

Na komputerze:
- `Spacja`/klik: ognia;
- `Shift` + przeciągnięcie: rzut strefy na teren;
- `W`/`S`: wysokość strefy;
- `Q`/`E`: grubość;
- strzałki: przesuń strefę;
- `1`–`3`: tryb ognia;
- `V`: podgląd;
- `N`: samolot;
- `P`: pilot (strzałki/WASD);
- `F`: fala;
- `L`: predykcja.

## Tryb: Bitwa (obserwator)

Na makiecie artylerii walczą dwie armie: **Niebiescy** (bliższy koniec) i **Czerwoni** (daleki koniec). Każda ma
piechotę (oddziały po 8), czołgi i działa artyleryjskie.

- **Piechota** idzie naprzód, a gdy widzi wroga, zatrzymuje się i strzela (widać smugi). W lesie ma osłonę.
- **Czołgi** strzelają pociskami odłamkowymi na większy dystans.
- **Artyleria** ostrzeliwuje skupiska wrogów z daleka. Wybuchy zostawiają leje i ranią każdego w zasięgu,
  także własnych.

W menu ustawiasz skład obu armii i zaczynasz nową bitwę. Przyciskami „Posiłki” dosyłasz w trakcie oddziały,
czołgi lub działa dowolnej stronie. Można też zmieniać tempo (0,25–4×) i pauzować. Panel pokazuje siły
obu stron i zwycięzcę.

## Tryb: Bomba w skali

Makieta 40 × 40 km w skali 1:20 000 (2 × 2 m na stole) z miastem z kilku tysięcy budynków, rzeką i wybrzeżem.
Do wyboru są bomby od Little Boy (15 kt) przez W76, W88 i B83 po Castle Bravo i Car-bombę (50 Mt), wybuch
powietrzny lub naziemny.

Wielkości liczone są z przybliżonych wzorów skalujących (rząd wielkości jak w NUKEMAP / Glasstone & Dolan):
- kula ognia;
- strefy 20, 5 i 1 psi;
- oparzenia III stopnia;
- wysokość grzyba i średnica jego czapy.

Strefy widać jako kolorowe pierścienie, a wartości w kilometrach na panelu. Podziałka 10 km przy krawędzi
pomaga ocenić skalę.

Przebieg wybuchu:
1. błysk rozjaśnia całą scenę;
2. kula ognia rośnie, a przy wybuchu powietrznym pojawia się chmura kondensacyjna (Wilsona);
3. fala uderzeniowa biegnie po ziemi z prędkością dźwięku i niszczy budynki według stref;
4. miasto płonie;
5. grzyb wznosi się przez kilka minut.

**Tryb filmowy** sam zwalnia błysk i kulę ognia (nawet 50×), pokazuje falę w normalnym tempie i przyspiesza
wznoszenie chmury. Tempo można też ustawiać ręcznie (0,02–40×).

## Tryb: Bitwa średniowieczna

Pole bitwy 480 × 640 m w skali 1:400 (1,2 × 1,6 m na stole) z pagórkami, lasami, stawem, potokiem, polami, wioskami i drogą. Piesze oddziały liczą
~20 ludzi, konne 12, każdy oddział ze sztandarem w kolorze strony i literą rodzaju:

| Oddział | Działanie |
|---|---|
| **Miecznicy** | Szybkie ciosy i tarcza, która zatrzymuje większość strzał lecących z przodu. |
| **Włócznicy** | Dłuższy zasięg i mocniejszy pierwszy cios na nadbiegającego wroga. |
| **Łucznicy** | Strzelają jak najpłaściej (najmniejszy kąt, który doleci do celu, z wyprzedzeniem). Gdy płaski tor zasłaniają swoi, podnoszą łuk tylko tyle, ile trzeba, a jeśli to nie wystarcza, odsuwają się w bok. Nie strzelają w kłębowisko, gdzie przy wrogu stoją swoi. Strzała może zranić swojego. W zwarciu walczą słabo. |
| **Katapulty** | Trzy machiny na kołach, powolne. Rzucają kamieniem po stromym łuku na 45–270 m, niecelnie; kamień rani wszystkich wokół miejsca upadku (także swoich), więc nie strzelają tam, gdzie ich ludzie walczą z wrogiem. Ramię wyrzuca kamień i powoli się naciąga. Słabo wrażliwe na strzały. |
| **Kawaleria** | Jeźdźcy z kopiami, szybcy w galopie. Cios w pędzie (**szarża**) zawsze trafia i zadaje ×2,4 obrażeń. Po kilku sekundach zwarcia odskakują i szarżują znowu. Konie mają pancerz, więc strzały zadają im połowę obrażeń. |

Kawaleria rozbija łuczników i zwykle wygrywa z miecznikami, ale **włócznicy** są jej kontrą: zadają koniom
×2,5 obrażeń.

Oddział, który straci 2/3 ludzi przy wrogu, **ucieka** i po kilkunastu sekundach się zbiera. Oddział stojący
bez rozkazu albo po dojściu na miejsce sam kontratakuje wroga, który podejdzie.

**Dowodzenie (widok makiety):**
- Przeciągnięcie spustem po terenie zawsze zaznacza prostokątem wszystkie oddziały w środku i zastępuje
  poprzednie zaznaczenie.
- Krótkie kliknięcie na żołnierza albo sztandar dodaje oddział do zaznaczenia albo go z niego usuwa.
- **Dwuklik** w ten sam cel wysyła oddziały **biegiem** (szybki marsz albo atak biegiem).
- Maszerujące oddziały słychać: tupot kroków z pobrzękiwaniem zbroi, jazda niżej i ciężej.
- Klik prawej gałki odznacza wszystko.
- Gdy kontroler celuje w teren, w miejscu docelowym widać **zarys szyku**, czyli kropki w miejscu każdego żołnierza:
  - piechota (żółte) stoi w linii frontu, łucznicy (zielone) za nią, a jazda (pomarańczowa) na skrzydłach;
  - kolejność oddziałów zostaje taka jak obecnie, więc się nie krzyżują;
  - strzałka pokazuje, gdzie będzie front.
- Front jest zgodny z kierunkiem kontrolera: wojsko patrzy tam, gdzie celujesz. Skręt nadgarstka obraca linię,
  a prawa gałka ←→ ją dokręca. Przytrzymanie spustu blokuje miejsce, więc możesz spokojnie obrócić linię,
  a puszczenie spustu wydaje rozkaz marszu.
- Spust na wroga: wszystkie zaznaczone oddziały atakują.

**Wygląd:** piechota (miecznicy, włócznicy, łucznicy) to model rycerza z animacją biegu, przyciemniony na kolor
strony. Animacja jest „wypieczona” do 10 klatek i rysowana instancyjnie: setki żołnierzy kosztują kilkanaście
wywołań rysowania. Model ma dwa poziomy szczegółów: ok. 700 trójkątów na makiecie i ok. 2400 z bliska oraz
po wcieleniu. Broń i tarcza (w barwach strony) trzymają się dłoni.

**Teren:** łąki z kwiatami, zaorane i zbożowe pola, skarpy, droga z koleinami, chaty, wiatrak, ruina wieży, płoty, świerki,
dęby, brzozy, krzaki i głazy. Ziemia jest malowana raz przy starcie, a trawa, zboże i dokładne drzewa pojawiają się tylko
wokół Ciebie w widoku żołnierza. Za krawędzią mapy widać wtedy dalsze wzgórza i niebo z chmurami. Wojsko obchodzi budynki.

**Płynność:** cienie terenu, drzew i chat są policzone raz przy starcie i wtopione w obraz ziemi, a wojsko ma lekkie, miękkie
plamy cienia. Na stole cała makieta to jedna siatka terenu i jedna siatka drzew; dokładne wersje włączają się dopiero z bliska.
Tryb prosi gogle o 72 klatki na sekundę i sam mierzy płynność: gdy klatki się spóźniają, po kolei zmniejsza liczbę szczegółów,
dymu i trawy, a po dłuższym spokoju je przywraca (`src/plynnosc.js`).

**Umieranie:** sposób upadku zależy od ciosu: na plecy, na twarz, na bok, na kolana i na twarz albo powolne osunięcie się.
Broń wypada z ręki, jeździec spada z konia, a koń wali się na ziemię albo ucieka sam.

**Dźwięki:** prawdziwe nagrania (zgiełk, miecze, tarcze, strzały, konie, okrzyki, katapulty) rozmieszczone w przestrzeni:
słychać, skąd dochodzą. Pochodzą z gry 0 A.D. (Wildfire Games, licencja CC BY-SA 3.0); autorzy są
w `assets/medieval/dzwieki/LICENCJA.txt`.

**Rozstawianie:** przed startem bitwy (pauza) oddział od razu staje we wskazanym miejscu na Twojej połowie.
Przed startem możesz rozstawić także czerwonych. W trakcie bitwy czerwoni walczą sami.

Przyciski:
- **A**: start/pauza;
- **B**: menu (dodawanie oddziałów obu stron, gotowe armie, tempo);
- lewy **Y**: wcielenie w żołnierza.

**Wcielenie w żołnierza** (lewy **Y**, na komputerze `E`): bitwa się zatrzymuje, wskazujesz oddział (niebieski albo czerwony),
stół przybliża się do niego, a potem wskazujesz konkretnego żołnierza. Spust i świat robi się 1:1, a Ty nim jesteś. **B** cofa wybór.
- **Ruch:** chodzisz lewą gałką (albo fizycznie po pokoju), a prawą gałką obracasz się skokowo.
- **Jeździec:** jako kawalerzysta siedzisz wyżej i poruszasz się szybciej. Cios kopią w pędzie to szarża.
- **Walka:** w VR mieczem, włócznią i kopią nie trzeba klikać. Liczy się fizyczne trafienie: ostrze musi przeciąć
  sylwetkę wroga w zamachu, a szybszy zamach zadaje większe obrażenia. Na komputerze bijesz kliknięciem. Łuk napinasz,
  trzymając spust, i strzelasz, puszczając go. Siła strzału zależy od tego, jak długo napinasz.
- **Rozkazy:** wydajesz tylko swojemu oddziałowi, a pozostałe oddziały walczą same:
  - lewy spust na ziemię: „tam!”;
  - lewy spust na wroga: „atak!”;
  - **X**: „za mną!”;
  - **Y**: „do ataku!”.

Twój oddział chodzi za Tobą. Lewy spust na wrogi oddział (wskazany oddział podświetla się na czerwono) sprawia,
że oddział rusza na niego **biegiem**, a po rozbiciu wroga wraca za Tobą. Każde trafienie mieczem, włócznią
albo strzałą daje wibrację kontrolera, białe **X** na środku widoku i krótkie „tyk”. Zabicie daje czerwone,
większe X i podwójny dźwięk.

Gdy zginiesz, wracasz do widoku makiety.

Na komputerze w roli żołnierza:
- `WASD`: chód;
- prawy przycisk myszy: rozglądanie;
- klik: cios albo strzał;
- `F`, `G`, `T`: rozkazy;
- `Q`: wyjście.

## Tryb: Kostucha (Mixed Reality)

Horror na Twój prawdziwy pokój. Strona prosi o dostęp do skanu przestrzeni (WebXR `plane-detection` i
`mesh-detection`) i odczytuje z niego podłogę, ściany, meble i ramy drzwi.

**Przebieg:**
1. Pokój lekko ciemnieje i zaczyna buczeć niskie tło. W pokoju zastępczym mruga lampa, tyka zegar i słychać burzę za oknem.
2. Za drzwiami słychać ciężkie, zbliżające się kroki (dźwięk przestrzenny).
3. Zapalają się **całe drzwi**: płonie cała powierzchnia i rama. Po chwili ogień przepala je na wylot
   w portal, a za nim jest ciemny, rozżarzony korytarz z kostuchą o żarzących się oczach. Kostucha
   przechodzi przez ognistą zasłonę. Ściana wokół osmala się i pęka żarem (w MR także Twoja prawdziwa ściana),
   a na podłogę pada łuna ognia i cień postaci.
4. Kostucha przechodzi przez ogień — brzegi szaty jeszcze się żarzą, za nią ciągnie się czarny dym — i powoli (0,5 m/s) idzie do Ciebie, chrapliwie oddychając. Omija meble ze skanu (siatka nawigacyjna
   z marginesem i A*), a gdy się ruszasz, przelicza trasę. Gdy jest już w pokoju, portal gaśnie.
   Pokój ciemnieje, a bicie serca przyspiesza.
5. Z odległości ok. 1,8 m staje, przechyla głowę, wskazuje Cię kościstym palcem, mówi **„Już czas”** i bierze zamach kosą.
6. Tnie poziomo na wysokości szyi. W chwili cięcia obraz robi się **całkowicie czarny**.
7. Po kilku sekundach w oddali pojawia się małe światło. Rośnie i oświetla otoczenie, a wtedy widać, że stoisz
   w skalnym tunelu, a obok płyną do światła szepczące dusze.
8. Światło zbliża się najpierw powoli, potem coraz szybciej, aż wszystko zalewa biały blask.
9. Za blaskiem jest **miejsce sądu**: lewa połowa to niebo z marmurową bramą, skrzydłami i złotymi kratami, prawa to piekło
   z bramą z rogów, czaszek i łańcuchów oraz wirem ognia. Pod stopami po lewej są chmury, po prawej lawa.
10. Przed Tobą stoi **waga**. Każde kliknięcie lewego spustu dokłada jasną kulkę na lewą szalę, a prawego
    rozżarzoną na prawą. Po ok. 11 kliknięciach przewagi waga się przechyla.
11. Lewa szala w dół: biały błysk i stoisz na marmurowym tarasie w **chmurach**: schody do świątyni, gołębie, słońce i chór.
    Prawa szala w dół: ognisty błysk i stoisz na skale w **piekle**: lawa, iglice, klatki na łańcuchach, wulkan na horyzoncie, a z sąsiedniej skały patrzy na Ciebie kostucha.
12. Po kilku sekundach spust zaczyna scenę od nowa.

Na komputerze w miejscu sądu: lewy lub prawy przycisk myszy (albo strzałki ← →) dokłada na szale.

**Zasłanianie:** meble i ściany ze skanu są w scenie jako niewidoczne bryły. Kostucha chowa się za kanapą,
a zza drzwi widać ją tylko przez uchyloną szczelinę.

**Drzwi:**
- Brane są ze skanu. Przy kilku drzwiach wybierane są najdalsze od Ciebie.
- Jeśli skan nie ma drzwi, kostucha wychodzi ze środka najdalszej ściany.
- Jeśli nie ma żadnego skanu, przed Tobą otwiera się portal.
- Przycisk „Wskaż drzwi ręcznie” pozwala wskazać miejsce promieniem kontrolera.

**Przygotowanie na Queście:**
- Zrób skan pokoju: Ustawienia → Przestrzeń fizyczna → Ustawienia przestrzeni. Jeśli drzwi nie zostały wykryte,
  dodaj je ręcznie. Przycisk „Zeskanuj pokój” w trybie też uruchamia skanowanie.
- Przy wejściu w Mixed Reality zezwól na dostęp do danych przestrzeni.
- Najlepiej w słuchawkach.

Sterowanie: spust — przyciski panelu, **B** w trakcie sceny — przerwij. „Skan: pokaż” rysuje wykrytą
podłogę, ściany, meble, drzwi i trasę kostuchy.

Tryb VR i podgląd na komputerze używają pokoju zastępczego: starego salonu nocą (4,2 × 5 m, stół ze świecą, kanapa, regał
z książkami, okno z księżycem, portret).
Na komputerze:
- `Spacja`: start;
- `WASD` i przeciąganie myszą: ruch i rozglądanie;
- `M`: widok z góry;
- `K`: skan i ścieżka;
- `P`: wskaż drzwi;
- `Esc`: przerwij.

Postać to model `assets/reaper/reaper.glb` (szkielet Mixamo, tekstury skompresowane do WebP, ok. 2 MB). Wszystkie
ruchy są liczone w kodzie (`src/reaper/reaper.js`): stopy stoją na podłodze, a ciało przechodzi nad nimi, tkanina
faluje, ręce trzymają kosę dzięki kinematyce odwrotnej (IK), a głowa śledzi gracza. Kosa z wyrytymi znakami powstaje
w `src/reaper/kosa.js`. Jeśli modelu nie uda się wczytać, pojawia się prosta kostucha zastępcza.

Dźwięki (oprócz głosu) są generowane w osobnym wątku (`src/reaper/dzwieki.js`), a wszystkie sceny rysują się raz zaraz
po wczytaniu, żeby nic nie przycinało w trakcie.

Głos „Już czas” to plik `assets/reaper/juz_czas.mp3` (syntezator mowy obniżony i z pogłosem). Możesz go podmienić
na własne nagranie o tej samej nazwie. Jeśli pliku brak, mówi syntezator przeglądarki.

## Plany na później

- W trybie bitwy: samoloty i flak obu stron.

## Podgląd na komputerze (artyleria)

- klik / `Spacja`: salwa;
- 2× klik: ogień ciągły (`C` przełącza);
- `Shift` + przeciągnięcie: obszar ostrzału;
- `L`: zablokuj cel (`Esc` odblokowuje);
- `W` / `S`: kąt lufy;
- `1`–`4`: amunicja (odłamkowa, kasetowa, zapalająca, atomowa);
- `F`: następna fala;
- `O`: opcje;
- `N`: nowa gra;
- przeciąganie: obrót kamery, kółko: zoom.

## Jak uruchomić na Queście

WebXR wymaga **HTTPS**. Masz dwie możliwości.

### A) GitHub Pages (najprościej)
1. Na GitHubie wejdź w repozytorium, potem *Settings → Pages*.
2. W polu *Source* wybierz *Deploy from a branch*, wskaż gałąź z tym kodem i folder `/ (root)`.
   W aplikacji GitHub na Androidzie tej opcji nie ma, więc zrób to na github.com w przeglądarce.
3. Po chwili strona będzie pod adresem `https://<użytkownik>.github.io/vr-brainstorm/`.
4. Otwórz ten adres w przeglądarce na Queście i kliknij **Wejdź w VR** albo **Mixed Reality**.

### B) Lokalnie, przez kabel USB (adb)
```bash
python3 -m http.server 8000            # w katalogu repozytorium
adb reverse tcp:8000 tcp:8000          # Quest podłączony kablem, tryb deweloperski
```
Potem otwórz na Queście `http://localhost:8000` (localhost traktowany jest jak bezpieczny kontekst).

## Tryb: Obrona okopów

**Dwie mapy** (menu albo panel startowy: „Mapa”): **Okopy** (ziemia niczyja) i **Plaża (desant)** — piasek z zaporami, wał
z kamieni, skarpa z drutem i jarami, a na górze te same okopy z dwoma betonowymi bunkrami i ciężkimi karabinami maszynowymi.
Morze, okręty na horyzoncie, moździerze bijące w plażę. Atakujący przypływają **łodziami desantowymi**: łódź dobija do brzegu,
opuszcza rampę, żołnierze wybiegają rzędami, a pusta łódź wraca. Dwa trafienia granatnikiem lub artylerią zatapiają łódź.

**Dwie strony** („Strona”): **obrońcy** odpierają fale (opis niżej), a **atakujący** mają zdobyć okopy. Gracz biegnie z oddziałem
albo płynie w łodzi i wybiega po opuszczeniu rampy. Posiłki przybywają co ok. 30 s, dopóki ich starcza; po śmierci wraca się
z następną grupą. Linia jest zdobyta, gdy nie ma już obrońców ani odwodów — następna jest mocniej obsadzona.
Zmiana mapy i strony w trakcie gry działa po „Od nowa”. Adres z `?mapa=plaza&strona=atak` ustawia wybór od razu.

**Nieśmiertelność** — przełącznik w menu, działa natychmiast: trafienia czuć, ale nie odbierają zdrowia. Wybory są pamiętane.

**Modele broni** (`src/trench/bron.js`) mają pracujący zamek, wyrzucane łuski i prostszą wersję z daleka. Krzyki rannych pochodzą
z gry 0 A.D. (Wildfire Games, CC BY-SA 3.0; `assets/okopy/LICENCJA.txt`).

### Obrona

Widok 1:1 (VR albo komputer). Stoisz w linii okopów z drużyną 8 obrońców. Z mgły po drugiej stronie ziemi niczyjej
(ok. 130–150 m, leje po pociskach, dwa pasy drutu kolczastego z przejściami) nadciągają **fale** wroga: biegną
skokami, przyklękają za osłoną i strzelają, a z bliska rzucają granaty. Każda fala jest większa (8 + 5 × numer fali).
Kto dobiegnie, wskakuje do okopu i ściga obrońców po **labiryncie** łączników, ślepych zaułków i okopu wspierającego
(znajduje drogę A*). Z okopu można **wyjść po drabince** (cztery przy stanowiskach strzeleckich — na przedpole,
dwie przy tylnej ścianie okopu wspierającego): podejdź i idź w jej stronę albo chwyć szczebel, a wspinasz się sam.
Na przedpolu chodzisz swobodnie (przez drut kolczasty powoli), ale jesteś odsłonięty; wracasz po drabince albo
wskakując do okopu. Między falami masz 25 s na uzupełnienie amunicji; po każdej fali przychodzi najwyżej 3 obrońców
w posiłkach. Falę możesz też **wezwać sam** w każdej chwili (menu → „Wezwij falę teraz”, na komputerze `N`), nawet gdy
poprzednia trwa; przełącznik „Fale: automatyczne / na żądanie” wyłącza samoczynne nadchodzenie fal.

Część atakujących niesie **granaty dymne**: z 30–95 m od okopu rzucają je przed siebie i biegną za zasłoną. Dym
(chmura ok. 15 m, ~40 s, znosi go wiatr) zasłania widok Tobie i obrońcom, a wrogom za nim — Ciebie.

**Wsparcie artylerii** (raz na minutę; wciśnięcie gałki dowolnego kontrolera albo przycisk „Artyleria” w menu): wskaż cel na przedpolu, a po ~2 s spada salwa 9 pocisków w promieniu 9 m
(świst nadlatujących pocisków, potężne wybuchy). Celu nie da się wskazać tuż przed własnym okopem.

**Okop:** stanowiska strzeleckie przy przedpiersiu z workami — stojąc, widzisz i strzelasz ponad workami, a gdy
**kucniesz**, chowasz się (wróg widzi tylko to, co wystaje). Łączniki i okop wspierający są głębsze — głowa jest
poniżej gruntu. Wysokość dopasowuje się sama do Twojego wzrostu po wejściu w VR (w menu: „Dopasuj wzrost”).

**Broń** jest przedmiotem: puszczona przy kaburze / na plecach chowa się, a puszczona gdziekolwiek indziej upada na
ziemię (można ją podnieść chwytem albo przyciągnąć spustem pustej ręki). Chwyt drugą dłonią na broni trzymanej w pierwszej
przekłada ją do tej dłoni (chwyt na łożu broni długiej = trzymanie oburącz). Broń główna (do wyboru w menu, pozostałe leżą
na stole w ziemiance; można też zabrać broń poległego):
- **karabin** (seria, kolimator), **snajperka** (5 naboi, zamek po każdym strzale, luneta 12× — w goglach na tylnej
  soczewce widać powiększony obraz z krzyżem), **granatnik** (pocisk po łuku, wybuch przy uderzeniu; ładuje się pojedynczo
  — wyrzuć łuskę A/X i włóż nowy nabój do komory).
Sojusznicy i wrogowie też mają różną broń: strzelcy wyborowi wroga zatrzymują się 85–135 m od okopu i strzelają z daleka,
grenadierzy (od 2. fali) ostrzeliwują okopy granatami. Amunicja do każdej broni jest osobna (5 skrzyń w arsenale, łup z
poległych zależy od ich broni).
- karabin automatyczny (30 naboi, licznik naboi na boku) z **kolimatorem**: czerwona kropka w pierścieniu jest widoczna
  temu oku, które patrzy przez okienko wzdłuż lufy (każde oko liczone osobno) — i wtedy wskazuje dokładnie miejsce trafienia,
- pistolet (12 naboi),
- granaty (zapalnik 3,6 s),
- nóż (trafienie ostrzem w ruchu),
- **miniguny** na trzech stanowiskach: amunicja bez końca, ale po ~7 s ciągłego ognia lufy rozgrzewają się
  do czerwoności i broń się **przegrzewa** — trzeba poczekać, aż ostygnie (wskaźnik na broni, para z luf).

**Amunicja jest skończona** — dla wszystkich. Magazynki nosisz w **kieszeniach** (ładownice na pasie: 4 magazynki
karabinu, 3 pistoletu, 3 granaty). Więcej jest w **arsenale** w ziemiance za okopem wspierającym (skrzynie z licznikiem
zapasu). Poległym (swoim i wrogom) można zabrać magazynki i granaty. Obrońcy też mają ograniczony zapas: gdy go
wystrzelają, idą do arsenału, a gdy ten jest pusty — szukają amunicji przy poległych.

**Sterowanie VR (wszystko fizycznie):**
- **chwyt (grip)** przy prawym biodrze (z tyłu) — pistolet; za prawym ramieniem — karabin; wysoko na lewej piersi — nóż;
  puszczona broń wraca na swoje miejsce;
- **chwyt przy pasie z przodu** — magazynek karabinu z lewej ładownicy, granat z prawej; magazynki pistoletu na lewym
  boku. Łapie zawsze najbliższy slot, a slot pod wolną dłonią podświetla się kolorową kulką i lekko drga;
- **pusta ręka + spust** — wskazany kontrolerem najbliższy przedmiot (magazynek, granat — także cudzy, uzbrojony,
  do odrzucenia — łup z poległego albo zapas ze skrzyni arsenału, do 15 m) **przylatuje do dłoni**;
- **wciśnięcie gałki** (dowolnej) — artyleria: promień z kontrolera i okrąg celu na ziemi (zielony = można strzelać),
  spust tej ręki = ogień, ponowne wciśnięcie gałki = anuluj;
- **spust** — strzał (karabin seriami, pistolet pojedynczo); z granatem w dłoni spust wyciąga zawleczkę,
  puszczenie chwytu = rzut (siła z najszybszej chwili ruchu ręki, wzmocniona — granat leci kilkadziesiąt metrów);
- **A / X** — wyrzuć magazynek z broni w tej dłoni; nowy magazynek **przyłóż do gniazda** broni (pod spodem),
  a sam wskoczy na miejsce;
- puszczony **przy ładownicy** magazynek albo granat trafia do kieszeni (jeśli jest miejsce, pusty magazynek nie);
- chwyt w skrzyni arsenału — magazynek/granat z zapasu; chwyt przy ciele poległego — jego magazynek albo granat;
- lewa dłoń na łożu karabinu — trzymanie oburącz;
- **minigun:** chwyć uchwyty z tyłu (jedną albo dwiema rękami), celujesz, przesuwając dłonie, spust — ogień;
- lewa gałka — chód po okopie, prawa — obrót o 30°, **Y / B** — menu (pauza, od nowa, wzrost, inne tryby);
- panel na lewym nadgarstku: życie, naboje, kieszenie, arsenał, fala.

Trafienie wroga daje znacznik X, „tyk” i wibrację. Gdy dostajesz, ekran czerwienieje; życie odnawia się po kilku
sekundach bez trafień. Kule przelatujące obok świszczą.

**Na komputerze:** klik — przechwyć mysz, `WASD` (`Shift` bieg), `C` — kucnij, LPM — strzał, PPM — celowanie przez
przyrządy, `1`–`4` — karabin/pistolet/granat/nóż, `R` — przeładuj z kieszeni, `G` — granat, `E` — minigun (wejdź/zejdź)
albo uzupełnij w arsenale / zabierz poległemu / podnieś, `F` — przyciągnij wskazany przedmiot (trafia do kieszeni),
`T` — artyleria (cel celownikiem, LPM — ogień), `Q` — upuść broń, `E` przy leżącej broni — weź ją (zamiana), `N` — wezwij falę, `Spacja` — drabinka, `Enter` — start/pauza, `O` — menu.

## Tryb: Godzilla

Strona zaczyna się od **menu głównego z ośmioma trybami** (wybór trybu, potem „Wejdź w VR” albo „Graj na
komputerze”). Przycisk „⌂ Menu główne” w menu gry przeładowuje stronę, co czyści pamięć; tryby można też
przełączać w trakcie gry (w VR z menu Y/B) — wtedy miasto, gruz, pożary i mieszkańcy są czyszczeni na miejscu.
Olbrzymy poruszają się ciężko i naturalnie. Stopy stoją w miejscu, dopóki ciało nie wymusi kroku (chód, cofanie, obrót,
zataczanie się po ciosie), ciężar przechodzi z nogi na nogę, barki i ogon pracują przeciwnie do bioder.
- **Potwory:** pazury, zamach, podbródek, młot oburącz, pchnięcie, ugryzienie, kopniak, szarża barkiem, dwa ciosy ogonem, cztery ryki,
  węszenie, rozglądanie się, tupanie, walenie ogonem w ziemię, garda, uniki, reakcje zależne od miejsca trafienia, nokaut i wstawanie.
- **Robot:** ciosy proste, krzyżowe, sierpowe, na korpus, podbródkowy, młot, kopniak, kolano, zryw na dyszach, uniki, gesty przed walką i po wygranej.

Tryb można podać w adresie: `godzilla.html?mode=free|robot|rival|watch|rampage|resident|residentFight|hero`.

**Miejscowość.** Na stronie, w menu na komputerze i w menu gogli (Y/B → „Miejscowość”) wybiera się:
- **Metropolia** — wymyślone miasto z wieżowcami nad zatoką;
- **Kołobrzeg** — od portu, latarni i mola przez dworzec, Wyspę Solną i starówkę z ratuszem i katedrą po ul. Budowlaną nad Parsętą (ok. 1,3 km² lądu). Ulice, ścieżki, kształty i wysokości budynków,
  linia brzegu, kanał portowy, falochrony i molo pochodzą z prawdziwej mapy. Elewacje, balkony i dachy są odtworzone w przybliżeniu.
  Burzyć można 934 obiekty (w tym latarnię, molo, katedrę, ratusz, dworzec i mosty); domy poza tym obszarem stoją w tle jako proste bryły. Drzewa się przewracają, łodzie toną.
  Druga wersja makiety: jezdnie, chodniki, ścieżki i trawniki mają ostre krawędzie z każdej odległości, są pasy, przejścia i tory,
  a budynki i drzewa rzucają cienie, które znikają po ich zburzeniu. Rodzaje elewacji jest kilkanaście (apartamenty, klinkier, mur
  pruski, kamienice, bloki, smażalnie, kawiarnie), na dachach są attyki, kominy i panele. Doszedł Pomnik Zaślubin Polski z Morzem,
  żurawie, wagony, kontenery, kutry, żaglowiec, jachty, plac zabaw, ogródki, wieże ratowników. Lampy, ławki, kosze, przystanki,
  płoty i żywopłoty stoją tam, gdzie na mapie; wystrój portu, plaży i lokali, wygląd elewacji i kształt pomnika są przybliżone.
  Prawie wszystko z tego można przewrócić, zgnieść albo zatopić.
  Trzecia wersja: teren sięga ul. Budowlanej. Żeby gra się nie przycinała, miasto jest podzielone na kwartały po 150 m: bliżej niż
  ok. 200 m widać dokładne budynki, dalej proste bryły z tymi samymi oknami (ruiny też), a drobiazgów i drzew poza polem widzenia
  gra nie rysuje. Ludzie i auta są tam, gdzie jest gracz. Kształt katedry, ratusza i dworca jest uproszczony.
  Czwarta wersja: doszła cała Wyspa Solna między Parsętą a Kanałem Drzewnym — Marina Solna z pomostami i jachtami, Reduta Bagienna,
  Źródło Solanki, domy przy Zygmuntowskiej i Warzelniczej, bloki, cerkiew, apartamenty przy Szpitalnej i mosty. Ratusz ma prawdziwy obrys:
  trzy skrzydła wokół dziedzińca, wieżę z zegarem, blanki i okrągłą wieżyczkę; na Placu Ratuszowym jest fontanna „Kula ziemska”,
  wzór z kostki, klomby i ogródki kawiarni, kamienice mają lukarny, a katedra trzyczęściową wieżę (48,6 m) z trzema dachami i iglicą do 65 m, szeroki korpus pod jednym stromym dachem, prezbiterium,
  przypory, wysokie okna i portal; wymiary jej brył są z mapy, okna, blendy i portal są przybliżone. Położenie i liczba pięter pochodzą
  z mapy; wysokość wieży, zdobienia, wzór kostki, ogródki, liczba jachtów i wygląd cerkwi są przyjęte na oko.

W adresie: `godzilla.html?miasto=kolobrzeg`. Dane mapy: © autorzy OpenStreetMap (licencja ODbL, https://www.openstreetmap.org/copyright)
oraz Overture Maps Foundation.

**Walenie się budynków.** Każdy budynek to siatka segmentów 4 m z policzonym obciążeniem. Uszkodzona strona dostaje większy ciężar i pęka
pierwsza, a gdy środek ciężkości góry wyjdzie poza podpory, budynek się przewraca (długie budynki — odcinkami). Spadające bryły łamią się
przy uderzeniu, zgniatają dolne piętra, zostawiają zwały gruzu, a pył toczy się ulicami i odbija od ścian. Przeciążone ściany najpierw pękają.

| Tryb | Kim jesteś | Co się dzieje |
|---|---|---|
| Swobodnie (`free`) | potworem | miasto bez przeciwnika (robota i rywala można wezwać z menu: `B` / `N`) |
| Walka z robotem (`robot`) | potworem | robot-bokser nadchodzi od razu, po nokaucie przychodzi następny |
| Walka z potworem (`rival`) | potworem | czerwony potwór SI: pazury, doskok, garda, obrót z uderzeniem ogonem, ognisty oddech, ryk; po nokaucie wstaje na drugą rundę |
| Obserwacja walki (`watch`) | latającą kamerą | potwór SI kontra robot; po nokaucie robota nadchodzi nowy |
| Obserwacja potwora (`rampage`) | latającą kamerą | potwór SI wychodzi z zatoki i niszczy miasto |
| Mieszkaniec (`resident`) | człowiekiem (1:1) | potwór SI wychodzi z zatoki i burzy budynki w Twojej okolicy — przeżyj |
| Mieszkaniec w czasie walki (`residentFight`) | człowiekiem (1:1) | potwór SI i robot walczą na alei, przy której stoisz — przewracają się na budynki, depczą ulice; przeżyj |
| Superbohater (`hero`) | latającym bohaterem (1:1) | potwór SI niszczy miasto, dopóki nie podlecisz — wtedy walczy z Tobą |

**Superbohater.** Lewa gałka — lot tam, gdzie patrzysz (także w górę i w dół), prawa gałka w górę/dół — wysokość,
**lewy spust — turbo** (ok. 600 km/h), `A`/`X` — zryw do przodu. **Taran**: wbij się w potwora z dużą prędkością —
obrażenia rosną z prędkością, odbijasz się. Szybki lot przebija budynki. **Prawy spust — laser z oczu** (dwie
wiązki zbiegają się tam, gdzie patrzysz; ranią potwora, rozgrzewają i rozsadzają segmenty, podpalają; ok. 7 s, potem
oczy stygną). **Chwyt** łapie auto, gruz albo wyrywa kawałek budynku — każdy ciężar; puszczony w zamachu leci bardzo
daleko (prędkość ręki × 16, co najmniej ok. 250 km/h) i rani potwora. Pięści też ranią (siła z szybkości dłoni)
i kruszą ściany. **Cios potwora** (pazury, ogon) odrzuca Cię na kilkadziesiąt metrów — przez budynki; jego oddech
parzy i spycha. Po nokaucie spadasz i po chwili wracasz do walki. Trafiony potwór widocznie reaguje: odchyla się od
ciosu, głowa odskakuje, skóra błyska czerwienią, ryczy z bólu, leci pył. Na komputerze: `WASD` lot, `Spacja`/`C`
wysokość, `Shift` turbo, `Q` zryw, LPM — cios, PPM / `F` — laser, `E` — chwyć / rzuć.

**Tempo olbrzymów.** Potwory SI i robot poruszają się w tempie ok. 0,6 prawdziwego (kroki, ciosy, obroty, upadki),
a potwór gracza chodzi wolniej i cięższym krokiem — czuć masę, jak w filmie. Siła uderzeń w miasto się nie zmienia.

**Ruch uliczny.** Ok. 110 aut jeździ prawym pasem ulic, skręca na skrzyżowaniach, trzyma odstęp, zawraca przed
gruzem i zatrzymuje się przed mieszkańcem na jezdni; przed potworem ucieka szybciej i skręca od niego. Popchnięte,
zgniecione albo złapane auto przestaje jechać i staje się zwykłym przedmiotem.

**Potwór SI** ma ten sam model co gracz, ale z głową (pysk, żuchwa, świecące oczy). Bez przeciwnika depcze niskie
domy, okłada pazurami wysokie, zieje w budynki przed sobą, ryczy (pękają szyby) i zamiata ogonem. W walce podchodzi,
zadaje ciosy z doskokiem i kombinacje, zasłania się przed nadlatującą pięścią, a seria ciosów nie ogłusza go bez końca.

**Płonące ruiny.** Rozgrzane promieniem segmenty zawsze zapalają się, zniszczone budynki (od 20% i 50% zniszczeń)
płoną w kilku miejscach, ogień pojawia się też tam, gdzie spadła bryła. Pożar to płomienie (jeden draw call),
ciemny dym unoszący się wysoko i migoczące światło przy najbliższym ognisku; ogień powoli osłabia sąsiednie segmenty
i czasem przeskakuje dalej, spada razem z gruzem, gaśnie po 1–2 minutach. Liczba ognisk jest ograniczona (64).

**Mieszkańcy** (300) chodzą chodnikami, skręcają na skrzyżowaniach, a gdy zbliża się potwór albo robot — uciekają
biegiem (część z rękami w górze), wybierając ulice prowadzące dalej od zagrożenia. Giną pod stopami, od lecącego
gruzu i aut, pod walącymi się bryłami, od promienia, ogona i pazurów oraz w ogniu; licznik ofiar jest na nadgarstku.

**Mieszkaniec (tryb).** Skala 1:1 — potwór ma 95 m. Lewa gałka / `WASD` — chód, chwyt / `Shift` — bieg, prawa
gałka — obrót; ściany budynków zatrzymują, gruz można przechodzić. Zabija stopa potwora i robota, lecący gruz,
walące się bryły, promień, ogon i pazury; ogień parzy. Na nadgarstku: czas przetrwania (i rekord), odległość do
potwora, zdrowie. Po śmierci odradzasz się jako ktoś inny, na ulicy dalej od potwora.

**Obserwator.** Latająca kamera w skali 1:1: lewa gałka / `WASD` — lot, prawa gałka w górę/dół / `Spacja`, `C` —
wysokość, chwyt / `Shift` — szybciej, `A`/`X` / `G` — kamera śledzi akcję (przesuwa się razem z walczącymi).

**Własne ciało.** Tułów jest wysunięty pod oczy i odchylony do tyłu, więc patrząc w dół widać pierś z pasami brzucha,
barki, ręce z pazurami, a przy kroku stopy. W VR ciało dopasowuje się do wysokości głowy (na siedząco nie jesteś
„w środku” tułowia). W goglach ciało i dłonie wcześniej znikały: WebXR liczy wspólny frustum obu oczu z pozycji oczu
w świecie, a przy rig-u powiększonym 60× jego bliska płaszczyzna wypadała ok. 2 m (gracza) przed oczami i odcinała
wszystko bliżej — teraz obiekty sceny nie są odrzucane frustumem.

**Wydajność.** Mniej segmentów budynków (budżet 12 500), mniej odłamków na pęknięcie i niższy limit gruzu (1500),
limit dymu z pożarów, jedno światło dla wszystkich ognisk (światła są przeliczane względem skali widza). Na komputerze
pełny krok symulacji w najcięższej scenie (walka + 64 ogniska) to ok. 2,5 ms.

Widok potwora jest 1:1 w jego skali (rig powiększony ok. 60×, więc miasto wygląda jak makieta pod stopami, a zawalenia
trwają tyle, ile trwałyby naprawdę). Miasto ma ok. 120 budynków: kamienice z cegły, biurowce z betonu i szklane
wieżowce w śródmieściu, plus zaparkowane auta.

**Jak rozpadają się budynki.** Każdy budynek składa się z segmentów (jedno piętro × 4 m × 4 m). Segment ma strop,
słupy, ściankę działową i — na zewnątrz — płyty fasady (okna, okładzinę, dach). Uszkodzenia są liczone, a nie
odgrywane z gotowej animacji:
- **siła ciosu** = prędkość ręki² (lub ogona, tułowia, rzuconego przedmiotu). Lekkie pchnięcie tylko zbija szyby
  i rysuje okładzinę (płyty fasady pękają, potem odpadają), średni cios wybija segment, mocny przebija się w głąb;
- **energia rozchodzi się po konstrukcji** — najwięcej w kierunku ciosu, mniej na boki. To, czego nie zniszczy,
  zostaje jako pęknięcia (ciemniejsze segmenty), więc kolejne ciosy w to samo miejsce kruszą coraz łatwiej;
- **podparcie**: po każdej zmianie liczona jest ścieżka obciążenia do gruntu. Wspornik ma ograniczony zasięg
  (kamienica 1 segment, biurowiec 2, wieżowiec 3). Co traci podparcie, odpada jako **bryła sztywna** — spada,
  obraca się, odbija i przechyla na resztkach konstrukcji;
- **spadająca bryła miażdży** to, na co spadnie (energia zależy od jej masy i prędkości uderzenia), a sama też się
  kruszy. Wysoka bryła oparta o grunt albo ruinę kruszy się od dołu warstwa po warstwie pod własnym ciężarem
  (jak przy wyburzeniu), zamiast stać jako sztywna, przechylona wieża; podpory pod nią też pękają;
- **bryły zderzają się ze sobą** (kule segmentów nie przenikają się), a gdy leżący fragment zostanie rozbity,
  podłoże w tym miejscu opada — gruz nie wisi już na niewidzialnych słupach;
- **przeciążenie**: ciężar pięter nad brakującymi segmentami przechodzi na sąsiednie słupy. Nadwyrężone
  i przeciążone segmenty pękają po chwili (słychać trzeszczenie), więc podcięty z jednej strony budynek łamie się
  stopniowo i przechyla w stronę zniszczeń;
- gruz, odłamki szkła, płyty stropów i pył lecą zgodnie z kierunkiem ciosu, a gruz układa się w hałdy.

**Sterowanie VR:** pazury biją, gdy w coś trafisz (siła z szybkości ruchu ręki); **chwyt (grip)** przy budynku wyrywa
segment, przy aucie albo dużym kawałku gruzu — łapie go; puszczony w ruchu przedmiot leci i uderza w budynki;
**spust** — oddech atomowy (tam, gdzie patrzysz; rozgrzewa i rozsadza segmenty, ok. 6 s, potem odpoczynek);
**A/X** — ryk (pękają szyby w okolicy); lewa gałka — chód (stopy depczą auta i to, co pod nimi), prawa — obrót,
klik prawej gałki — zamach ogonem, ogon zahacza o budynki także przy skrętach; **Y/B** — menu: odbudowa miasta,
rozmiar potwora (55 / 95 / 145 m), zwolnione tempo. Na lewym nadgarstku: procent zniszczeń, zburzone budynki,
siła ostatniego i najmocniejszego ciosu, zapas oddechu.

**Walka z robotem** (tryb „Walka z robotem” albo menu → „Robot”, na komputerze `B`): nadchodzi robot podobnej wielkości i boksuje —
proste, sierpowe i podbródkowe, czasem kombinacja; robi gardę, gdy widzi nadlatującą pięść. Twoje ciosy liczą się
z szybkości ręki (głowa ×1,5, garda pochłania większość), trafiony robot się zatacza i bywa odrzucony na budynki.
Jego ciosy zablokujesz dłonią przed twarzą; trafienie czerwieni obraz i odpycha cię do tyłu. Robot depcze i taranuje
miasto, a po nokaucie wali się na budynki. Oddech atomowy i rzucone przedmioty też go ranią.

**Na komputerze:** `WASD` (`Shift` szybciej), mysz — rozglądanie, LPM / PPM — lewa / prawa pięść (przytrzymaj, by
uderzyć mocniej), `F` (trzymaj) — oddech, `R` — ryk, `E` — chwyć / rzuć, `T` — ogon, `B` — robot, `N` — rywal,
`M` — zwolnione tempo, `1`–`3` — rozmiar, `Enter` — odbuduj miasto, `O` — menu (tryby, menu główne).

## Tryb: Bitwa na orbicie

Nad planetą (oceany, kontynenty, chmury, światła miast po nocnej stronie, poświata atmosfery) stoją naprzeciw siebie
dwa krążowniki: **Aurora** (jasny, czerwone lasery) i **Morok** (ciemny, z pierścieniami, zielone lasery); w menu można
wybrać po dwa na stronę. Krążowniki są bardzo wytrzymałe (sama wymiana ognia trwa kilka minut), ostrzeliwują się z ciężkich baterii, a ich wieżyczki strzelają do myśliwców wroga.
Z hangarów co kilka sekund startują myśliwce (**Jaskółka** i **Kosa**): walczą w powietrzu (pościg z wyprzedzeniem,
uniki, gdy ktoś siedzi im na ogonie, odejście po przelocie), a część z nich atakuje wieżyczki krążowników i odpala
torpedy. Zniszczony krążownik eksploduje seriami, pęka na części, a po chwili jego miejsce zajmuje nowy, który
wyskakuje z nadprzestrzeni.

**Widz:** lecisz swobodnie (VR: lewa gałka, spust — szybciej, prawa — obrót i góra/dół; komputer: `WASD`, `Q`/`E`,
`Shift`). `A` / `V` — kolejny punkt widzenia: panorama, przy jednym i drugim krążowniku, w środku walki i **za myśliwcem**.

**Hangar i start:** każdy krążownik ma pod spodem duży **hangar** — otwarty w stronę kosmosu, z polem siłowym
w wylocie i sztuczną grawitacją w środku. Po hangarze chodzą żołnierze obsługi, stoją zaparkowane myśliwce, skrzynie
i konsole. Z tylnej ściany zaczyna się **pokład** z siecią korytarzy: długi korytarz główny (strzałki na podłodze
prowadzą do centrum dowodzenia), trzy korytarze poprzeczne od burty do burty, dwa korytarze boczne, koszary
(prycze), magazyn (skrzynie), mesa (stoły, lada) i maszynownia (świecące generatory). Na końcu korytarza głównego
jest **centrum dowodzenia** (ekran taktyczny, hologram, czerwony przycisk autodestrukcji pod żółtą osłoną). Na
skrzyżowaniach stoją strażnicy (część z mieczami świetlnymi), po pomieszczeniach chodzi załoga. Na końcach korytarzy
poprzecznych, przy burtach, są zaślepione włazy — tam wbijają się łodzie desantowe.

**Łodzie desantowe („kleszcze”):** co mniej więcej minutę każdy krążownik wystrzeliwuje z hangaru pancerną łódź
desantową w krążownik wroga. Łódź leci pod kadłubem, ustawia się dziobem do burty, taranuje ją i wbija się w nią
sześcioma odnóżami jak kleszcz — zaślepka znika, kabina łodzi staje się częścią korytarza. Z kabiny wybiega
**20 żołnierzy**: co trzeci z **mieczem świetlnym** (niebieskim u Aurory, pomarańczowym u Moroka; odbija część strzałów,
tnie z bliska), reszta z pistoletami. Desant przebija się korytarzami do centrum dowodzenia; obrońcy dostają meldunek,
a dopóki desant jest na pokładzie, z koszar i mesy wybiegają posiłki. Wieżyczki ostrzeliwują lecące łodzie — da się je
zestrzelić. Żołnierze z mieczami walczą też między sobą (blok, odbity zamach, zachwianie).

**Desant z graczem** (menu → „Desant: Aurora / Morok”, komputer `8`/`9`): nowa bitwa, siedzisz na ławce w kabinie łodzi
razem z 19 żołnierzami (VR: prawa gałka — obrót). Po taranie wstajesz w kabinie wbitej w burtę i biegniesz z nimi
(niebieskie znaczniki — nasi, żółty — przycisk autodestrukcji). Zielony znacznik pokazuje naszą łódź: w jej kabinie
`X` — **odlot**: łódź odrywa się od burty (zaślepka wraca) i leci do Twojego hangaru, gdzie wysiadasz.

**Bitwa za burtą a wydajność:** gdy jesteś pieszo w głębi krążownika (za hangarem), bitwa na zewnątrz **stoi** —
myśliwce i krążowniki nie są liczone, lecące lasery znikają, a statek nie może zostać zniszczony pod Twoimi nogami;
biegnie tylko odliczanie autodestrukcji. Gdy wrócisz do hangaru, bitwa toczy się dalej. Menu → „Bitwa za burtą”
(komputer `P`) — można to wyłączyć, wtedy wszystko dzieje się naraz.

**Modele z paczki ASSETY_VR** (menu → „Modele z paczki”, komputer `L` — włącz/wyłącz): w tle stoi flota — szary
niszczyciel za liniami Aurory, krążownik z pomarańczowymi światłami za Morokiem i zielonoszary transportowiec — oraz
pas meteorów; gracz pieszo trzyma pistolet z paczki. Najbliżsi żołnierze z bronią (do 3, do ok. 11 m od Ciebie)
zmieniają się w pełne postacie z ruchem ProcAnim: Aurora — strażnik kosmiczny, Morok — kosmita; idą, celują z pistoletu,
po trafieniu przewracają się. Dalsi żołnierze zostają lekkimi bryłami, bo 300 pełnych postaci to za dużo dla gogli.
Koszt (pomiar na komputerze, bez gogli): flota i meteory ok. 160 tys. trójkątów i prawie zero obliczeń; 3 pełne
postacie ok. 1 ms na klatkę (ruch ciała liczony co drugą klatkę). Jeśli gogle przez 2–3 s nie nadążają (klatka dłuższa
o 30%), gra sama zmniejsza liczbę pełnych postaci aż do zera; flota zostaje. Menu → „Pełne postacie”
(komputer `H`) ustawia ich liczbę: 0, 1, 2, 3, 4, 6 albo 8 — wybór jest pamiętany w przeglądarce. Wszystko wczytuje się raz, przy starcie strony.

**Pilot** (menu → „Pilotuj: Aurora / Morok”, na komputerze `1`/`2`): zawsze zaczynasz zaparkowany w hangarze swojego
krążownika; prawa gałka do przodu — start. W kokpicie widać nos i skrzydła maszyny, ramę owiewki, drążek, przepustnicę
i niski ekran (radar, osłony, kadłub, ciąg, torpedy, flary, cel, oddział) — schowany nisko, żeby nie zasłaniał widoku.
Sterowanie VR: **wyciągnij obie ręce przed siebie na wysokości barków** (mniej więcej na szerokość barków, trzymane
równo przez ćwierć sekundy) — między dłońmi pojawia się kierownica; dłonie trzymane przy ciele jej nie włączają.
Statek leci tam, gdzie wskazują dłonie, a obrót dłoni jak kołem obraca go wokół osi. Lewa gałka — przesuw w bok
i w górę/dół, prawa gałka ↑/↓ — szybciej/wolniej (←/→ — dodatkowy przechył); można też **chwycić drążek
i przepustnicę**. **Prędkość czuć**: obok kokpitu przelatuje kosmiczny pył — smugi wydłużają się z prędkością,
przy przyspieszaniu kontrolery lekko wibrują, a przy dużej prędkości trzęsie obrazem. Prawy spust — szybka seria
laserów, lewy spust — torpeda (namierza cel trzymany przy osi ok. 1 s), `A` — następny cel, **klik lewej gałki** —
wybór celu wzrokiem (myśliwiec albo element krążownika, na który patrzysz). Po zestrzeleniu wracasz do trybu widza.

**Znaczniki na polu bitwy** (menu „Znaczniki”): czerwone romby — wrogie myśliwce, niebieskie pierścienie —
sojusznicze, zielone pierścienie z kropką — Twój oddział. Nad krążownikami pasek kadłuba, a z bliska paski życia
każdego elementu: wieżyczek, baterii głównych i reaktora. Żółty celownik — **reaktor wroga**.

**Ostrzeżenia i flary:** gdy wrogi myśliwiec trzyma Cię na celowniku, słychać przerywany sygnał, na ekranie pojawia
się „NAMIERZA CIĘ”, a jego znacznik zmienia się w pulsujący czerwony romb. Torpeda lecąca w Ciebie — szybki pisk,
czerwony krzyżyk na torpedzie i odległość na ekranie. `X` w locie — **flary**: wabiki, które w większości przypadków
ściągają torpedę na siebie (12 salw).

**Słaby punkt krążownika:** na grzbiecie każdego krążownika świeci rdzeń **reaktora** (kopuła z pierścieniem). Trafienie
laserem w sam rdzeń, torpeda w reaktor albo zniszczenie reaktora powoduje wielki wybuch i natychmiastowy koniec krążownika.
Elementy mają własne paski życia: wieżyczki, baterie główne (po zniszczeniu przestają strzelać) i reaktor.

**Lądowanie i pieszo:** wleć do hangaru (swojego albo wroga) i wciśnij `X` — myśliwiec ląduje na wolnym stanowisku.
Drugie `X` — wysiadasz z **pistoletem laserowym** w prawej dłoni (lewa gałka — chód, prawa — obrót skokowy, prawy
spust — strzał; komputer: `WASD`, mysz, LPM). W hangarze wroga żołnierze strzelają do Ciebie (strzał w głowę — podwójne
obrażenia, zdrowie odnawia się po chwili bez trafień). Przejdź korytarzem do centrum dowodzenia i **dotknij dłonią
czerwonego przycisku** (albo wyceluj w niego i pociągnij spust; komputer `E`) — włącza się alarm, światła robią się
czerwone, na całym krążowniku podnosi się alarm, a po **minucie** krążownik wybucha.

**Miecz świetlny:** pieszo `A` (komputer `Q`) przełącza pistolet ↔ miecz świetlny w prawej dłoni. Szybkie cięcie
przez przeciwnika przecina go na pół; ostrzem trzymanym na drodze strzału odbijasz go z powrotem w strzelca (na
komputerze: LPM — zamach, PPM — garda, strzały z przodu odbijają się same). Tuż przy przycisku pilnuje **szermierz
z czerwonym mieczem**: na alarm zapala miecz, podchodzi, zamierza się (widać zamach) i tnie (35 obrażeń). Paruje
część Twoich cięć i odbija strzały z pistoletu — trzeba go pokonać mieczem. Jeśli zablokujesz jego zamach ostrzem
(komputer: PPM), zachwieje się na chwilę — wtedy tnij. Wróć do myśliwca (`X` przy
zielonym znaczniku), pchnij gałkę i uciekaj — kto zostanie w środku, zginie razem z krążownikiem.

**Tryb żołnierza** (menu → „Żołnierz: Aurora / Morok”, komputer `3`/`4`): nowa bitwa, Ty i Twój **oddział**
(liczba ludzi w menu „Oddział”, 0–8) siedzicie w myśliwcach w swoim hangarze. Gdy wystartujesz, oddział startuje za
Tobą i leci w szyku. **Klik prawej gałki** — panel rozkazów (wybór gałką, puszczenie — wykonanie; komputer `5`/`6`/`7`):
- **Atakujcie mój cel** — cel zaznaczony kliknięciem lewej gałki (myśliwiec albo element krążownika),
- **Osłaniajcie mnie** — lecą przy Tobie i atakują tych, którzy Cię gonią,
- **Abordaż krążownika** — lecą do hangaru wroga (zaznaczonego albo najbliższego krążownika), lądują, wysiadają
  i czekają; gdy wylądujesz tam też, idą za Tobą i strzelają do strażników. Jeśli wylądujesz w hangarze wroga przy
  rozkazie osłony, oddział sam leci za Tobą.

Pieszo panel rozkazów ma: „Do ataku!”, „Za mną”, „Czekajcie tutaj”. Oddział widać zawsze: zielone pierścienie
z kropką nad żołnierzami i myśliwcami oddziału (także przez ściany), a pasek u dołu widoku (VR) / panel (komputer)
pokazuje „ODDZIAŁ żywi/wszyscy · w myśliwcach · pieszo (tutaj)”. Komunikat mówi, gdy ktoś zginie i ilu zostało.
Swoich nie da się postrzelić ani przeciąć. Gdy wylądujesz w hangarze wroga, oddział (przy każdym rozkazie) leci za Tobą. Gdy odlecisz z abordowanego krążownika,
oddział wraca do maszyn i leci za Tobą.

**Nieśmiertelność** (menu, komputer `K`): nic Cię nie niszczy (trafienia tylko migają osłoną, wybuch krążownika
wyrzuca Cię w kosmos), torpedy i flary się nie kończą — do przećwiczenia wszystkiego, zanim zginiesz.

W menu: „Wyśrodkuj kokpit” ustawia głowę w fotelu pilota. Komputer — pilot: mysz — drążek, `A`/`D` — przechył,
`W`/`S` — ciąg, strzałki — przesuw, LPM/spacja — lasery, PPM — torpeda, `T` — następny cel, `Z`/środkowy przycisk —
cel na środku ekranu, `F` — flary, `X` — lądowanie/wysiadanie, `B` — tryb widza.

## Tryb: Plastelina
Strona `clay.html`. Na stole stoi obrotowy talerz z kulą plasteliny (ok. 15 cm). Najlepiej działa ze **śledzeniem dłoni**: odłóż kontrolery.
- **Menu**: dotknij przycisku palcem lub końcówką kontrolera albo wskaż go z daleka i naciśnij spust (dłonią: szczypnięcie).
- **Dotyk**: każdy staw palców i wnętrze dłoni wgniatają plastelinę. Wypchnięty materiał tworzy wałek wokół wgniecenia, więc masa się nie gubi.
- **Szczypta** (kciuk + wskazujący) chwyta kawałek, który możesz wyciągnąć. Między miejscem chwytu a palcami rozciąga się szyjka. Im dalej ciągniesz, tym jest cieńsza, a w końcu pęka (z wibracją i kikutem przy bryle). Mały, osobny kawałek (np. jedna z kulek) podnosisz w całości. **Pięść** chwyta większą grudkę albo całą małą bryłę. Szczypta przy krawędzi talerza obraca talerz.
- **Narzędzia** (menu obok stołu, przyciski wciskasz palcem): Formuj, Wygładź, Dokładaj (wybranym kolorem), Maluj; 10 kolorów, rozmiar narzędzia, Cofnij (12 kroków), nowe bryły: kula, wałek, kostka, placek, kolorowe kulki; „Przysuń do mnie” ustawia talerz przed Tobą (także na siedząco i w Mixed Reality).
- **Kontrolery**: kulka na końcu kontrolera działa jak palec, a spust daje szeroką dłoń; chwyt łapie i ciągnie. Prawa gałka obraca talerz i zmienia jego wysokość, lewa gałka zmienia rozmiar narzędzia. `A`/`X` cofa, `B`/`Y` przełącza narzędzie.
- **Komputer**: LPM na bryle używa narzędzia, `Shift`+LPM chwyta i ciągnie, a LPM obok bryły obraca talerz. PPM obraca kamerę, kółko przybliża. `1`–`0` zmienia kolor, `T` narzędzie, `[` `]` rozmiar, `Q`/`E` obraca talerz, `Ctrl+Z` cofa, `N` daje nową kulę.

Technika: plastelina to pole gęstości 80³ (komórka 5 mm). Powierzchnię wyznacza metoda „surface nets” w kawałkach 8³ komórek, a po zmianie przeliczane są tylko zmienione kawałki. Wgniatanie przesuwa masę poza kulę narzędzia. Wyciąganie liczy każdą klatkę od stanu z chwili chwytu: grudka w dłoni plus szyjka o objętości zabranej grudce, dzięki czemu nie narasta rozmycie.

## Tryb: Postać
Strona `character.html`. Manekin o wzroście 1,75 m stoi na okrągłej scenie 2,4 m przed Tobą. Ma 32 stawy w jednej hierarchii: biodra, 3 odcinki kręgosłupa, szyję, głowę, a po obu stronach obojczyk, ramię, łokieć, nadgarstek, dłoń, biodro, kolano, kostkę i palce stóp. Pomarańczowe kule to stawy, a kliknięcie stawu pokazuje jego nazwę i obrót.
- **Tryby**: Stój (oddech, lekkie kołysanie), T-poza (poza spoczynkowa), Chód w miejscu, Spacer po okręgu, Plik ruchu. Przejścia między nimi są płynne. Są też pauza, tempo, przewijanie i klatka po klatce (`,` `.`).
- **Pliki ruchu**: przeciągnij plik na stronę, użyj „Wczytaj plik ruchu…” albo podaj `character.html?motion=ścieżka/do/pliku`. Obsługiwane formaty:
  - `.bvh`: mocap (Mixamo, CMU i podobne), z obrotami stawów. Przeniesienie ruchu zakłada pozę spoczynkową w T-pozie.
  - `.json` z **obrotami**: `{ "fps": 30, "joints": ["Hips", ...], "rotation": "quat", "frames": [{ "hips": [x,y,z], "rot": [[x,y,z,w], ...] }] }`. Dozwolone są też klatki w postaci `{ "Hips": [...], "LeftArm": [...] }`, a zamiast kwaternionu kąty Eulera w stopniach (`"rotation": "euler", "order": "XYZ"`). Przykład daje przycisk „Zapisz przykład JSON”.
  - `.json` z **pozycjami stawów** (wyniki symulacji, mocap z kamery): `{ "fps": 30, "positions": [{ "pelvis": [x,y,z], "l_knee": [x,y,z], ... }] }` albo `{ "joints": [...], "positions": [[x,y,z, x,y,z, ...], ...] }`. Oś pionowa (Y albo Z) i skala są wykrywane automatycznie (`"up": "z"` wymusza oś).
  - `.csv` z pozycjami: kolumny `Staw_x, Staw_y, Staw_z` (albo `Staw.x`), opcjonalnie `time`.
  
  Nazwy stawów są dopasowywane automatycznie (Mixamo, CMU, `l_knee`/`LeftKnee`/`LeftLeg`, `pelvis`, `chest`…). Niebieski „Szkielet z pliku” obok postaci pokazuje oryginał do porównania.
- **VR**: celujesz kontrolerem albo dłonią w menu, a klikasz spustem lub szczyptą. Menu ma cztery karty (Walka, Ruch, Taniec i gesty, Widok). Prawa gałka obraca i przesuwa scenę, lewa zmienia tempo, „Przed Tobą” ustawia postać przed Tobą. Działa też w Mixed Reality.
- **Postacie z takielunkiem**: w wierszu „Postać” (na komputerze) albo strzałkami ◀ ▶ w menu VR podmieniasz manekina na żołnierza, manekina drewnianego, cywila, kosmitę, strażnika kosmicznego, dwóch rycerzy, kostuchę albo upiora (modele z paczki ASSETY_VR w `assety-vr/gotowe/postacie/`). Postać robi dokładnie to, co szkielet: stoi, chodzi, spaceruje, odtwarza wczytane pliki ruchu. „Wczytaj własny GLB…” albo przeciągnięcie pliku `.glb` na stronę dogrywa własną postać (szkielet jak z Mixamo/Meshy). „Sam szkielet” (klawisz <kbd>N</kbd>) wraca do manekina ze stawami. Adres `character.html?postac=zolnierz&ruch=dance` od razu wybiera postać i ruch.
- **Ruchy z paczki**: idź, biegnij, tańcz, skocz, usiądź, połóż się, kucnij, klęknij, podnieś, ukłoń się, kopnij i gesty („Gest ▶” przełącza kolejne: machanie, salut, kciuk, klaskanie, wzruszanie ramionami…). Liczy je na żywo ProcAnim z paczki; ruch przechodzi przez ten sam szkielet, więc działa i na manekinie, i na każdej postaci (z palcami).
- **Walka**: 6 ciosów (z serią), 8 kopnięć (także z obrotu, z wyskoku i podcięcie), blok, uniki, przewrót i salto. Stopy trzymają się ziemi, a pięść trafia tam, gdzie celuje, bo pozę liczy kinematyka odwrotna (`src/character/walka.js`). Działa na manekinie i na każdej postaci, z zaciśniętymi pięściami.
- **Upadki**: do tyłu, do przodu, na bok, po podcięciu i od wybuchu. Każdy wygląda inaczej, bo ciało jest liczone fizyką (`src/character/upadek.js`): najpierw odruchowo podpiera się rękami, potem wiotczeje, a po chwili wstaje z pleców albo z brzucha.
- **Sparing** (<kbd>8</kbd>): dwie postacie walczą ze sobą; liczą się tylko prawdziwe trafienia, można je zablokować, a mocne kończą się nokautem. Przeciwnika zmieniasz strzałkami.
- **Ty też możesz uderzyć**: w VR własną ręką (im szybciej, tym mocniej), na komputerze kliknięciem (<kbd>Shift</kbd>: mocno). Klawisze walki: <kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> <kbd>R</kbd> <kbd>T</kbd> ciosy, <kbd>Y</kbd> <kbd>U</kbd> <kbd>I</kbd> <kbd>P</kbd> kopnięcia, <kbd>H</kbd> upadek, <kbd>K</kbd> wybuch, <kbd>L</kbd> salto.
- **W innych trybach**: `src/character/rig.js` (klasa `Rig`) i `src/character/motion.js` (`gaitPose`, `standPose`, `sampleClip`, `loadMotionFile`) to moduły do wielokrotnego użytku. Każdy tryb może wstawić `new Rig()` i odtwarzać na nim te same klipy.

## Modele z paczki i szczegóły zależne od odległości

Modele z paczki ASSETY_VR zastępują proste bryły w siedmiu trybach. Rzeczy małe na ekranie są rysowane w lekkiej wersji
(ok. 130–400 trójkątów), bliższe w dokładniejszej, a pełny model (ok. 2–30 tys.) wczytuje się dopiero, gdy podejdziesz albo
powiększysz makietę, i znika z pamięci 25 s po odejściu. Gdy robi się gęsto, progi same się przesuwają (limit trójkątów na scenę).

| Tryb | Co jest z paczki |
|---|---|
| Artyleria | żołnierze, czołgi, domy i kościół, nowy **nalot**: 3 samoloty z bombami (menu „✈ Nalot” albo `J`, co 25 s) |
| Bitwa | piechota, czołgi (niebiescy i czerwoni mają inne), wioski |
| Flak | bombowce, myśliwce, wioski |
| Bitwa średniowieczna | miecznicy, włócznicy, łucznicy, konie z jeźdźcami |
| Obrona okopów | żołnierze obu stron (broń gracza bez zmian — ma działające magazynki i celownik) |
| Katastrofy | budynki, kościół, auta, ludzie, meteoryty, czołgi i samoloty przeciw Godzilli |
| Godzilla | auta i przechodnie (budynki bez zmian — rozpadają się na kawałki) |

**Powrót do starego wyglądu:** `U`, przycisk w rogu strony albo „Modele z paczki” w menu VR; każdy tryb pamięta wybór osobno
(także `?modele=0` w adresie). Zasady gry są w obu wersjach te same. Cała wersja sprzed zmiany to commit `9361c80`.

Technicznie: `src/lod.js` (wybór wersji, wczytywanie i zwalnianie), `src/modele.js` (co gdzie trafia, skale i barwy), `src/nalot.js`,
`assety-vr/lod/` (lekkie wersje `.lod` i nagrane ruchy tłumu `.ruch`, animowane na karcie graficznej).
Narzędzia: `narzedzia/lod-buduj.mjs` (robi lekkie wersje), `narzedzia/lod-ruchy.cjs` (nagrywa ruchy).

## Płynność i pamięć

- Drzewa, teren, ludziki i stół pinów mają kilka wersji: im dalej, tym prostsza. Cienie też liczą się z prostszych kształtów.
  W porównaniu z wersją `cfb4004` gogle rysują 2–4 razy mniej trójkątów w artylerii, bitwie, flaku i na stole pinów.
- Drobne części (działa, mosty, okna statków, drabinki) są sklejone w całość, więc w artylerii i bitwie karta dostaje o ponad połowę mniej poleceń.
- Materiały przygotowują się z wyprzedzeniem, a duże obrazki wczytują się po jednym, żeby gra nie przycinała na początku.
- Nowa gra nie zostawia już w pamięci rzeczy z poprzedniej.
- Artyleria, bitwa, flak i symulator bomby mają ten sam miękki dym i ogień co katastrofy. Gdy gogle nie nadążają, obłoków powstaje mniej.

- Wszystkie tryby przygotowują materiały przy wczytaniu, także potwora i falę uderzeniową w katastrofach. Dawne liczenie planety i mgławicy w każdym pikselu zastąpiły gotowe mapy robione raz na starcie.

## Wygląd otoczenia i materiałów

- Makiety stoją w pomieszczeniach zamiast w pustce: sala sztabowa (artyleria, bitwa, flak), sala zamkowa (średniowiecze), obserwatorium w górach (katastrofy, bomba, stół pinów), sala treningowa (postać).
  Przy bardzo dużym powiększeniu stołu ściany znikają i widać krajobraz. W trybie MR sali nie ma, widać prawdziwy pokój.
- Ziemia, woda, dym, skóra Godzilli, metal robota, poszycie statków i chmury mają szczegóły dorysowywane przez kartę graficzną, bez dodatkowych trójkątów.

Technicznie: `src/sala.js` (`sala(styl, {stol, pol})`), `src/szczegol.js` (`grunt`, `woda`, `plamy`, `skora`, `metal`, `CHMURY`), `src/space/backdrop.js` (`wypal` — mapy planety i mgławicy).

Technicznie: `src/usprawnienia.js` (`sklej` — łączenie części, `wyrzuc` — usuwanie ze zwolnieniem pamięci, `rozgrzej` — przygotowanie materiałów),
`src/drzewa.js` (wersje drzew i cień terenu), `src/lod.js` (tłum). Usuwając coś ze sceny na stałe, użyj `wyrzuc`, nie samego `scene.remove`.

## Język: polski / English

Przy pierwszym wejściu na dowolną stronę pojawia się wybór języka. Przeglądarka go pamięta we wszystkich trybach; zmienisz go
przyciskiem `PL / EN` w panelu każdej strony (strona wczytuje się wtedy od nowa, więc trwająca gra zaczyna się od początku)
albo adresem z `?lang=en` / `?lang=pl`. W goglach wybierz język przed wejściem w VR.

Technicznie: gry piszą teksty po polsku, a `src/jezyk.js` podmienia je na angielskie przy wyświetlaniu (strona, menu VR, napisy).
Słownik to `src/jezyk-en.js` — dodając w grze nowy tekst, dopisz tam jego tłumaczenie, inaczej pokaże się po polsku.
Kostucha po angielsku mówi „It is time” (`assets/reaper/its_time.mp3`, syntezator mowy).

## Parametry URL
- `?seed=42`: inny losowy teren (las, kolory, ukształtowanie).
- `?shadows=0`: wyłącza cienie, jeśli brakuje płynności (artyleria, bitwa, flak, bomba, katastrofy, piny).

## Struktura
- `src/menu/tryby.js` (lista trybów — nowy tryb dopisuje się tutaj), `src/menu/main.js` (strona menu), `src/menu/sala.js` (menu w VR), `src/powrot.js` (powrót do menu i zwalnianie pamięci; wczytuje go każda strona), `assets/menu/` (obrazki).
- `src/config.js`: stałe (skala, balistyka, amunicja, kratery) i opcje z menu.
- `src/terrain.js`: generowanie terenu, wody, lasu i wiosek, przecięcie promienia z terenem, kratery i zniszczenia.
- `src/artillery.js`: modele dział, rozwiązanie balistyczne (zadany kąt lufy), podgląd toru, obszar ostrzału, ogień ciągły i pociski.
- `src/enemies.js`: fale piechoty i czołgów, marsz z omijaniem wody, atak na wioskę i obrażenia.
- `src/effects.js`: wybuchy, źródła dymu i ognia, zasięg fali uderzeniowej i dźwięk przestrzenny (generowany proceduralnie).
- `src/disasters/czastki.js`: miękkie obłoki dymu i ognia, gruz, grzyb atomowy i fala uderzeniowa (używane przez wszystkie makiety).
- `src/sala.js`, `src/szczegol.js`: pomieszczenia wokół makiet i szczegóły materiałów (opis w „Wygląd otoczenia i materiałów”).
- `src/usprawnienia.js`, `src/drzewa.js`: wspólne przyspieszenia (opis w „Płynność i pamięć”).
- `src/table.js`: chwytanie, obracanie i skalowanie platformy jedną albo dwiema rękami.
- `src/hud.js`: panel na nadgarstku i menu opcji.
- `src/main.js`: scena, sesja XR, kontrolery, sterowanie na komputerze i pętla gry.
- `src/disasters/world.js`: świat makiety katastrof (teren, drogi, mosty, miasto, tama, drzewa).
- `src/disasters/fluid.js`: symulacja wody i lawy (płytka woda, metoda „wirtualnych rur”).
- `src/disasters/agents.js`: ludziki i samochody (ruch, ucieczka, porwanie przez wodę).
- `src/disasters/scenarios.js`: skrypty katastrof i system pożarów.
- `src/disasters/czlowiek.js`, `src/disasters/okolica.js`: widok oczami mieszkańca oraz niebo, ulice, trawa, drzewa z bliska i okolica za krawędzią makiety.
- `src/disasters/ui.js`, `src/disasters/main.js`: panel, menu i pętla trybu katastrof.
- `src/pins/pinfield.js`: matryca pinów renderowana na GPU (wysokości w teksturze), ruch pinów i przecięcie promienia.
- `src/pins/physics.js`: fizyka brył sztywnych na powierzchni pinów.
- `src/pins/programs.js`: programy manipulacji przedmiotami (podpieranie, przenoszenie, obracanie, przewracanie, podrzut, kopia).
- `src/pins/tools.js`, `src/pins/presets.js`: pędzel, wciskanie, splajny i powierzchnie oraz gotowe kształty.
- `src/pins/ui.js`, `src/pins/main.js`: panel, menu, monitor kamery i pętla trybu stołu pinów.
- `src/flak/guns.js`: działa przeciwlotnicze (instancje), zapalniki czasowe, synchronizacja salw, wybuchy.
- `src/flak/planes.js`: klucze samolotów, manewry, predykcja toru, bomby, zestrzelenia.
- `src/flak/ui.js`, `src/flak/main.js`: panel, menu, strefa wybuchów, podgląd obraz-w-obrazie, kabina pilota i pętla trybu.
- `src/battle/army.js`, `src/battle/main.js`: symulacja dwóch armii (piechota, czołgi, artyleria) i tryb obserwatora.
- `src/nuke/world.js`, `src/nuke/blast.js`, `src/nuke/main.js`: makieta 40 × 40 km z miastem, model i wizualizacja wybuchu jądrowego.
- `src/medieval/knight.js`: wypiekanie animacji modelu rycerza (`assets/medieval/knight_*.glb`) do klatek.
- `src/medieval/grunt.js`, `src/medieval/przyroda.js`: malowanie ziemi, woda, niebo; drzewa, trawa i budowle.
- `src/medieval/dzwieki.js`: dźwięki bitwy (plik robi `narzedzia/dzwieki-sredniowiecze.py`).
- `src/medieval/world.js`, `src/medieval/army.js`, `src/medieval/main.js`: pole bitwy, oddziały średniowieczne (szyki, walka wręcz, łucznictwo, morale), dowodzenie i wcielenie w żołnierza.
- `src/reaper/szum.js` (wspólne szumy i cząstki ognia, dymu, iskier), `src/reaper/pokoj.js` (salon), `src/reaper/kosa.js`, `src/reaper/rzezba.js` (kolumny, skały, czaszki, obłoki), `src/reaper/dzwieki.js`, `src/reaper/judgement.js`, `src/reaper/room.js`, `src/reaper/reaper.js`, `src/reaper/fire.js`, `src/reaper/afterlife.js`, `src/reaper/audio.js`, `src/reaper/main.js`: tryb Kostucha.
  - Odczyt skanu pokoju z WebXR i siatka nawigacyjna z A*.
  - Model z IK rąk i kosą.
  - Płonący portal w drzwiach (stencil, cząsteczki ognia).
  - Tunel ze światłem.
  - Miejsce sądu z wagą, niebo i piekło (`judgement.js`).
  - Dźwięki proceduralne i przebieg sceny.
- `src/godzilla/city.js` (miasto, segmenty, uderzenia, podparcie i obciążenia), `src/godzilla/physics.js` (gruz, bryły sztywne, pył), `src/godzilla/kolobrzeg.js` i `kolobrzeg-dane.js` (Kołobrzeg: teren, port, molo, dane mapy), `src/godzilla/kwartaly.js` (dokładne i dalekie wersje kwartałów), `src/godzilla/nawierzchnia.js` (ulice, chodniki, trawa, znaki i tory), `src/godzilla/cienie.js` (cienie budynków i drzew), `src/godzilla/rekwizyty.js` i `kol-rekwizyty.js` (lampy, ławki, port, plaża, pomnik), `src/godzilla/kolobrzeg-szczegoly.js` (położenie drobnych rzeczy z mapy), `src/godzilla/fasady.js` (elewacje, dachy, balkony), `src/godzilla/drzewa.js` (drzewa), `src/godzilla/siec.js` (sieć ulic i ścieżek), `src/godzilla/ruch.js` (siatka z kośćmi, sprężyny, stopy), `src/godzilla/ruchy.js` (biblioteka ruchów potwora), `src/godzilla/kaiju.js` (ciało, głowa, ogon, oddech), `src/godzilla/ai.js` (potwór sterowany przez SI), `src/godzilla/robot.js` (robot-bokser), `src/godzilla/fire.js` (pożary i dym), `src/godzilla/people.js` (mieszkańcy), `src/godzilla/traffic.js` (ruch uliczny), `src/godzilla/audio.js`, `src/godzilla/main.js`: tryb Godzilla.
- `src/space/models.js` (krążowniki z reaktorem, myśliwce, kokpit), `src/space/interior.js` (hangar, sieć korytarzy i pomieszczeń z siatki 1 m, centrum dowodzenia, miejsca wbicia łodzi, nawigacja po grafie), `src/space/pods.js` (łódź desantowa: kadłub z odnóżami, kabina, siedzący żołnierze), `src/space/troops.js` (żołnierze, oddział, desant, miecze świetlne, posiłki, strzały z pistoletów), `src/space/markers.js` (znaczniki, paski życia, smugi prędkości), `src/space/saber.js` (miecz świetlny), `src/space/backdrop.js` (planeta, gwiazdy, mgławica), `src/space/battle.js` (lot, AI, oddział, lądowanie, lasery, torpedy, flary, elementy krążowników, autodestrukcja, wybuchy), `src/space/packAssets.js` (modele z paczki ASSETY_VR: flota w tle, meteory, pistolet, pełne postacie najbliższych żołnierzy z samoograniczaniem), `src/space/audio.js`, `src/space/main.js`: tryb Bitwa na orbicie.
- `src/clay/clay.js` (pole gęstości, wgniatanie, wyciąganie z szyjką, wygładzanie, malowanie, siatka „surface nets”), `src/clay/main.js`: tryb Plastelina.
- `src/character/skin.js` (postać GLB z takielunkiem sterowana szkieletem `Rig` przez `retarget.js` z paczki, ruchy ProcAnim przeniesione na `Rig`), `assety-vr/` (z paczki ASSETY_VR, skopiowane `pobierz.mjs`: 9 postaci, miniatury, `katalog.json`, biblioteka `procanim/` bez zmian), `src/character/rig.js` (szkielet humanoida i manekin), `src/character/motion.js` (chód i postawa proceduralna, BVH/JSON/CSV, przenoszenie ruchu, klipy), `src/character/walka.js` (ruchy walki), `src/character/upadek.js` (fizyka upadku), `src/character/zawodnik.js` (sterowanie walczącą postacią, wstawanie, sparing), `src/character/dzwiek.js`, `src/character/main.js`: tryb Postać.
- `src/trench/world.js`, `src/trench/plaza.js` (mapa plaży i łodzie desantowe), `src/trench/soldiers.js`, `src/trench/bron.js` (modele broni), `src/trench/gear.js`, `src/trench/smoke.js` (zasłony dymne), `src/trench/audio.js`, `src/trench/main.js`: tryb Obrona okopów.
  - Mapa okopów na siatce 1 m (stanowiska, łączniki, ziemianka), teren z lejami i drutem, linia wzroku i A*.
  - Żołnierze z części instancjonowanych, AI natarcia, walki w okopie i zaopatrzenia.
  - Broń, magazynki, granaty z fizyką, miniguny z przegrzewaniem, efekty.
  - Kieszenie, kabury, interakcje VR, sterowanie na komputerze, fale i dźwięki proceduralne.
