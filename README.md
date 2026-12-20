# Iga POC

Polskojęzyczny awatar 3D z mikrofonem, syntezą mowy, mimiką, edytorem wyglądu i pamięcią SQLite. TalkingHead działa w przeglądarce. Whisper small rozpoznaje mowę lokalnie, a Rhubarb synchronizuje usta. Rozmowa, synteza głosu, analiza kontekstu i wyszukiwanie korzystają z płatnego API OpenAI.

## Instalacja na Windows

Środowisko projektu obejmuje Git, Node.js 20.18, Python 3.12 i Chrome. W PowerShellu wykonaj poniższe polecenia.

~~~powershell
git clone --recurse-submodules https://github.com/btaranta/iga-poc.git
Set-Location iga-poc
npm ci
New-Item -ItemType Directory -Force private,tts
py -3.12 -m venv stt/venv
.\stt\venv\Scripts\python.exe -m pip install -r stt/requirements.txt
.\stt\venv\Scripts\python.exe -c "from faster_whisper.utils import download_model; download_model('small', cache_dir='stt/models')"
~~~

1. Utwórz plik tekstowy `private/openai.key` i zapisz w nim wyłącznie swój klucz. Plik jest ignorowany przez Git. Modele do rozmowy i głosu określa `openai-provider.mjs`, a modele analizy kontekstu również `reflection.mjs`.
2. Pobierz archiwum Windows z [Rhubarb Lip Sync 1.14.0](https://github.com/DanielSWolf/rhubarb-lip-sync/releases/tag/v1.14.0). Rozpakuj całość tak, aby powstał plik `tts/Rhubarb-Lip-Sync-1.14.0-Windows/rhubarb.exe`.
3. Uruchom `Uruchom Ige.cmd`. Interfejs działa pod http://127.0.0.1:8191/ i Whisper pod adresem http://127.0.0.1:8193/health. Po zwykłym klonowaniu bez submodułu wykonaj najpierw `git submodule update --init --recursive`.

## Prywatność i koszty

Transkrypcje, fragmenty historii i pamięci są wysyłane do OpenAI. Inicjatywa może generować kilka zapytań API w czasie jednej pauzy. W panelu „Pamięć i inicjatywa” ustaw suwak na zero i wyłącz samodzielne wyszukiwanie, aby ograniczyć tę aktywność. Serwer po zamknięciu karty nadal wykonuje zadania. Aby zakończyć pracę, zatrzymaj procesy serwera Node i Whisper.

Historia i ustawienia pozostają w localStorage, a pamięć oraz zadania w `private/iga.sqlite`. Usunięcie historii rozmowy nie kasuje bazy. Aplikacja jest przeznaczona dla jednego użytkownika na localhost.

## Zależności i testy

Submoduł [TalkingHead](https://github.com/met4citizen/TalkingHead) zawiera demonstracyjny awatar Avaturn do użytku niekomercyjnego. Przed innym wykorzystaniem sprawdź warunki dostawców i prawa do materiałów.

Skrypty test-*.cjs wymagają uruchomionej Igi, Chrome i Playwright (`npm install --no-save playwright`). Testy mikrofonu oczekują własnej próbki `stt/mic-test.wav`. Testy mogą wywoływać API i modyfikować lokalną pamięć. Dokumenty w docs opisują pierwotny projekt. Bieżący schemat tworzy life.mjs automatycznie.
