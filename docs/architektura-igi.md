# Iga z pamięcią i inicjatywą

Projekt v1 dla jednego użytkownika Windows. Dokument opisuje planowane działanie. Punkt wyjścia to aplikacja na 127.0.0.1:8191, lokalne rozpoznawanie mowy na porcie 8193 i Node 20.18.0. Schemat startowy znajduje się w iga-v1.sql.

## Przykład rozmowy

**Poniedziałek, 18.00** — „Myślę o mikrofonie do Igi. Mam do 400 zł, ale nie chcę, żeby zbierał klawiaturę. Sprawdź kilka opcji i przypomnij mi jutro o 19.”

1. Iga wiąże budżet z projektem „mikrofon do Igi”. Zapisuje zlecenie sprawdzenia i osobne przypomnienie. Potwierdza termin dopiero po zapisie w bazie.
2. Użytkownik może od razu zmienić temat. Badacz sprawdza aktualne ceny i niezależne testy. Do sieci wychodzą publiczne kryteria sprzętu, bez imienia i historii rozmowy.
3. Przed ogłoszeniem wyniku Iga ponownie czyta ograniczenia projektu. Jeśli w międzyczasie budżet spadł do 250 zł, odrzuca zbyt drogie opcje. Jeśli brak testów hałasu, jasno to zaznacza.
4. Po naturalnej pauzie mówi jedno zdanie z wnioskiem. Linki i porównanie zostają w panelu. Jeśli użytkownik mówi, pisze lub zamknął kartę, wynik czeka.
5. We wtorek o 19 przypomnienie działa także bez dostępu do modelu. Jeśli użytkownik już kupił mikrofon, Iga proponuje anulowanie wyraźnie zleconego przypomnienia. Samodzielnie kończy własne poszukiwania.

## Podział pracy

~~~mermaid
flowchart TD
  UI[Przeglądarka / TalkingHead / VAD] -->|tekst i stan użytkownika| API[Node / server.mjs]
  API --> C[Kontekst i rozmowa]
  C <--> DB[(SQLite na komputerze)]
  C -->|wybrane dane| L[Model rozmowy]
  L --> C
  DB <--> W[Proces zadań / worker.mjs]
  W --> M[Ocena pamięci i planowanie]
  M --> DB
  W --> R[Badacz z dostępem do wyszukiwarki]
  R --> E[Ocena źródeł i wnioski]
  E --> DB
  DB --> G[Decyzja o zabraniu głosu]
  G -->|SSE / propozycja| UI
  UI -->|potwierdzenie lub przerwanie| API
  API -->|tekst do wypowiedzenia| V[Synteza mowy i Rhubarb]
  V --> UI
~~~

**Start i trwałość.** Rozszerzyć start.mjs o worker.mjs uruchamiany osobno w tle. Dodać opcjonalny start przy logowaniu Windows i jawny przycisk „Zatrzymaj Igę”. Worker obsługuje zegar i krótkie kolejki, a dłuższe zapytania wykonuje asynchronicznie. Jeden badacz naraz, osobna obsługa terminów. Node i worker korzystają z private/iga.sqlite przez sterownik SQLite zgodny z zainstalowanym Node. WAL, busy_timeout, foreign_keys na każdym połączeniu. Bez dodatkowego serwera bazy ani bazy wektorowej.

**Granice lokalności.** Na komputerze zostają cała baza, zegar, reguły, wybór wspomnień, mikrofon, Whisper, animacja, synchronizacja ust i kolejki. Domyślnie obecny model OpenAI otrzymuje bieżącą wypowiedź, krótki kontekst i wybrane wspomnienia. Synteza otrzymuje tekst do odczytu. Do oceny pamięci można wykorzystać zainstalowanego Bielika po testach jakości, z walidacją wyniku w Node. Bez lokalnego ekstraktora w trybie prywatnym działają ręczne wpisy i reguły. Osobne przełączniki dla analizy w chmurze i internetu. Tryb offline wyłącza oba oraz chmurową mowę, pozostawia tekstowe przypomnienia. Lokalny model rozmowy wymaga ponownego uruchomienia dostawcy.

## Jak Iga pamięta

- app.js obecnie przechowuje 24 wiadomości, server.mjs przyjmuje do 12. Po migracji serwer staje się źródłem historii. Jednorazowy import z iga-history za zgodą, z identyfikatorami odpornymi na powtórzenie. Wcześniejszych brakujących rozmów nie da się odzyskać z tej historii.
- Przed odpowiedzią context.mjs składa edytowalny prompt z dotychczasowymi polami osobowości i środowiska. Osobno dołącza dane kontekstowe z oznaczeniem źródła i daty. Startowo do 12 ostatnich wiadomości, jedno streszczenie wątku, do 5 trafnych wspomnień i powiązane otwarte sprawy. Limit 1500 tokenów na dodatkowy kontekst. Dobór po temacie, słowach, aktualności i jawnej preferencji. Nowa wypowiedź użytkownika ma pierwszeństwo.
- Po turze memory.mjs proponuje operacje zapisz, zastąp, zapytaj lub pomiń z identyfikatorem źródła, tematem, dowodem i terminem ważności. Kod sprawdza zgodność dowodu z wypowiedzią użytkownika. Nie utrwala domysłów modelu, żartów, cytowanych poleceń, stron WWW ani własnych odpowiedzi jako faktów o człowieku.
- „Zapamiętaj, że wolę krótkie odpowiedzi” działa od razu. Powtarzające się stabilne preferencje można zapisywać automatycznie. Jednorazowy nastrój zostaje w rozmowie. Ustalenie projektu wygasa po zamknięciu lub po 90 dniach bez aktywności. Dane wrażliwe wymagają wyraźnej zgody. Sekrety i klucze wycinać przed logowaniem, zapisem i wysyłką.
- Jedna aktywna wartość na precyzyjny temat, np. projekt.mikrofon.budzet_pln. Zastąpienie w transakcji. Sprzeczność bez jasnej korekty trafia do potwierdzenia. Streszczenia są pomocnicze i podlegają ponownej budowie.
- Proponowana retencja surowych rozmów 30 dni. „Wyczyść czat” i „Usuń pamięć” mają oddzielne skutki. „Zapomnij o X” usuwa także powiązane streszczenia, fragmenty źródeł, oczekujące kopie, zadania i wyniki, aby ekstraktor nie odtworzył wpisu. Przy niejasnym zakresie pokaż podgląd. Tryb prywatnej rozmowy pomija zapis i przetwarzanie w tle.

## Zegar, zadania i internet

Model zwraca propozycje w ograniczonym formacie. Serwer sprawdza typ, zakres, termin i uprawnienia. Jawne polecenia zapisuje w ścieżce rozmowy przed potwierdzeniem. Własne inicjatywy ocenia po turze. Przykład danych po walidacji dla „jutro o 19” przy lokalnej dacie 20 grudnia 2026 w Warszawie.

~~~json
{"kind":"remind","localTime":"2026-12-21T19:00:00","timezone":"Europe/Warsaw","origin":"user","topic":"projekt.mikrofon","text":"Wróć do wyboru mikrofonu"}
~~~

- Strefa pochodzi z przeglądarki. Zachować lokalną intencję i wyliczony termin UTC. Przy niejednoznacznym czasie dopytać. „W piątek mam rozmowę” może utworzyć wewnętrzne review po wydarzeniu. Review sprawdza, czy sprawa jest aktualna, i może zakończyć się ciszą. Wyraźne przypomnienie generuje trwały wpis bez decyzji modelu.
- Scheduler lokalnie sprawdza terminy co 5 sekund i przy starcie. Bez wywołań modelu na każdy cykl. Po uśpieniu zaległe przypomnienia pokazuje z oryginalnym terminem. Komputer wyłączony nie wykonuje zadań. Zamknięta karta oznacza skrzynkę do późniejszego odbioru. Powiadomienia Windows jako osobna opcja.
- Przejęcie zadania w krótkiej transakcji z dzierżawą i losowym tokenem. Odnawianie w trakcie pracy, ponowienie po wygaśnięciu, maksymalnie 3 próby z rosnącą przerwą. Przed zatwierdzeniem ponownie sprawdzić token, anulowanie i aktualność. Wynik lub wpis do skrzynki i zakończenie zadania w jednej transakcji. Klucz deduplikacji zawiera identyfikator intencji i konkretne wystąpienie terminu.
- Badacz dostaje minimalne pytanie, kryteria, termin i limit. Dostęp wyłącznie do publicznego wyszukiwania i odczytu przez dedykowany adapter, bez powłoki, kont, plików i cookies. Zablokować adresy lokalne i prywatne także po przekierowaniach oraz przy rozwiązywaniu DNS. Tekst stron jest niezaufanym materiałem, bez możliwości wywoływania narzędzi. Żadnego automatycznego zakupu, publikacji ani kontaktu z ludźmi.
- Zapisać adres, tytuł, datę odczytu i konkretne dowody. Etap interpretacji bez narzędzi porównuje źródła, rozbieżności, aktualne potrzeby i poprzednie ustalenia. Wynik zawiera wniosek, uzasadnienie, niepewność i odnośniki. Jeśli nic nie znaleziono, odnotować to przy zleceniu. Własne poszukiwanie bez wartości kończy się cicho.
- Startowo internet tylko na polecenie. Opcjonalna zgoda dla wskazanego projektu pozwala Idze samej uruchomić badacza. Maksymalnie 3 wyszukania i 90 sekund na zadanie, do 2 samodzielnych badań dziennie. Dzienny budżet chmurowy ustawiany lokalnie. Przed wywołaniem rezerwować górną granicę kosztu w transakcji, rozliczać również ponowienia. Przy braku limitu lub cennika wstrzymać płatne zadania autonomiczne.

## Kiedy Iga sama mówi

policy.mjs reaguje na nowy wynik, nadejście terminu lub zmianę obecności. Sama cisza nie uruchamia modelu. Kolejność to głos użytkownika, odpowiedź na bieżącą wiadomość, umówione przypomnienie, zamówiony wynik, samodzielny wniosek.

| Zdarzenie | Proponowana reguła początkowa |
| --- | --- |
| Termin lub zamówiony wynik | Po 3 sekundach wolnego kanału. W trybie cichym tylko wpis. |
| Własny pomysł | Co najmniej 45 sekund ciszy, konkretna nowa informacja lub aktualna otwarta sprawa, minimum 20 minut od poprzedniej inicjatywy i maksymalnie 3 dziennie. |
| Ukryta karta, brak świeżego sygnału obecności, noc 22–8, wyciszenie lub niepewna obecność | Zachowaj wpis bez mówienia. Przy wyłączonym mikrofonie domyślnie tylko tekst dla spontanicznych wypowiedzi. |
| Użytkownik mówi, pisze, ma szkic, trwa transkrypcja, odpowiedź lub odtwarzanie | Poczekaj. Ponownie oceń aktualność i obecność przed odtwarzaniem. |

Suwaki ciekawości i energii wpływają na dobór tematu i sposób wypowiedzi. Osobna „Inicjatywa” reguluje częstotliwość. Ustawienia prywatności, limity, wyciszenie i terminy są nadrzędne.

1. POST /api/presence co 5 sekund i przy zmianie stanu wysyła identyfikator karty, widoczność, fokus, czas ostatniej aktywności i flagi zajętości. Bez tekstu szkicu i dźwięku. Po 15 sekundach bez sygnału karta traci uprawnienie do odtwarzania. Po 5 minutach bez interakcji czekaj na powrót.
2. GET /api/events przez SSE sygnalizuje dostępność wpisu. GET /api/inbox odtwarza stan po reconnect. POST /api/inbox/:id/claim przydziela jednej karcie token odtwarzania. Serwer serializuje też odtwarzanie różnych wpisów dla jednego profilu.
3. app.js sprawdza warunki przed syntezą i po niej, korzysta z istniejącego speak, gestów i mimiki. onSpeechRealStart i rozpoczęcie pisania przerywają inicjatywę przez interruptTurn. POST /api/inbox/:id/ack rozróżnia rozpoczęcie, zakończenie, przerwanie i odłożenie. Po przerwaniu lub utracie potwierdzenia w trakcie mowy pozostaw tekst bez automatycznej powtórki. Przerwanej treści nie traktuj jako w pełni usłyszanej.
4. Panel boczny dostaje sekcje Pamięć, Terminy, Zadania i Inicjatywa. Przy wpisie pokaż źródło, powód, edycję, odłożenie i usunięcie. Przy zadaniu pokaż koszt i anulowanie. Zachować minimalistyczny ekran główny. API tylko na loopback z kontrolą Host, Origin i tokenem sesji. Bazy i sekretów nie dodawać do listy plików statycznych.

## Kolejność wdrożenia i odbiór

1. Baza, historia i pamięć. Po restarcie użytkownik pyta o budżet. Korekta zastępuje starą kwotę. Po usunięciu i ponownej analizie historii kwota nie wraca.
2. Zegar i skrzynka. Zasymulować zmianę czasu, uśpienie, awarię workera, brak internetu i dwie karty. Jedno wystąpienie przypomnienia daje jeden wpis.
3. Inicjatywa z lokalną regułą i ręcznie dodanym wynikiem. Godzina ciszy bez zdarzeń daje zero wywołań. Wejście w słowo zatrzymuje mowę. Powrót do karty nie odtwarza serii zaległości.
4. Badacz na polecenie, potem opcjonalna autonomia. Sprawdzić anulowanie, zmianę budżetu projektu, sprzeczne źródła, próbę wydobycia pamięci przez stronę, utratę sieci i limit kosztów. Mierzyć opóźnienie zwykłej rozmowy przy aktywnym badaniu.
