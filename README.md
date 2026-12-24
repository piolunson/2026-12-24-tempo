# Tempo

Kalkulator tempa biegu i marszu. Z dwóch danych (dystans, czas, tempo) liczy trzecią, prognozuje inne starty wzorem Riegla i rozpisuje odcinki — równo albo ze zmianą tempa w drugiej połowie.

## Jak działa

1. Wybierz, co obliczyć: tempo, czas albo dystans.
2. Wpisz dwie znane wartości albo kliknij gotowy dystans. Wynik pojawia się od razu.
3. Sprawdź prognozę na 5 km, 10 km, półmaraton i maraton. Wykładnik Riegla da się zmienić (domyślnie 1,06).
4. Ustaw długość odcinka. Dodatnia liczba sekund przyspiesza drugą połowę, ujemna ją zwalnia, a średnie tempo zostaje takie samo.
5. Zapisz wynik. Zostaje w tej przeglądarce. Można pobrać i wczytać plik JSON.

Jednostki: kilometry albo mile. Po odświeżeniu strony szkic obliczenia też zostaje.

Wzór Riegla (`czas₂ = czas₁ × (dystans₂ / dystans₁) ^ wykładnik`) porównuje podobny wysiłek. To szacunek, nie plan treningowy. Gdy dystans mocno odbiega od źródłowego, wiersz jest oznaczony jako „daleko”.

## Wersja live

https://piolunson.github.io/2026-12-24-tempo/

![Kalkulator po wczytaniu przykładu: 10 km w 50:00, tempo 5:00 na kilometr](screenshot.png)

## API

Aplikacja nie korzysta z zewnętrznego API. Działa offline, także bez internetu.

## Licencja

MIT
