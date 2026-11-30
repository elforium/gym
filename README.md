# Elforium Gym

En responsiv träningssida för familjens hemmagym. Välj ett av tre pass, se övningarna i en matris och öppna en övning för instruktioner, muskelgrupper, vilotid och tekniktips.

Sidan är byggd med vanlig HTML, CSS och JavaScript utan externa beroenden. Den publiceras med GitHub Pages: <https://elforium.github.io/gym/>.

## Projektstruktur

- `index.html` – sidans struktur och navigering.
- `style.css` – mörkt Dusty Green-tema och responsiva layouter.
- `script.js` – läser och tolkar träningspassen, skapar övningskort och hanterar detaljvyn.
- `workout-plan.md` – enda källan för träningsprogram och övningsinstruktioner.
- `images/` – plats för framtida övningsbilder.
- `AGENTS.md` – utvecklingsprinciper för projektet.

Markdown-filen läses i webbläsaren med `XMLHttpRequest`. Program och övningar får permanenta ID:n från sina stabila passkoder och övningskoder, så framtida träningshistorik kan hänvisa till en övning även om den flyttas till ett annat pass. Lagringsnycklar för användare, program och historik är reserverade i JavaScript; personliga profiler och träningsloggar är ännu inte implementerade. Webbläsarens `localStorage` är planerad för dessa individuella data. Användarvalet kommer inte att vara en säker inloggning.

## Lokal testning

Öppna projektmappen i VS Code och starta en lokal statisk webbserver i projektroten, till exempel med tillägget Live Server. Öppna sedan den lokala adress som servern visar. Sidan behöver en webbserver för att läsa `workout-plan.md`; öppning direkt som `file://` stöds inte av webbläsarens säkerhetsregler för XMLHttpRequest.

Kontrollera att alla tre pass laddas, att varje kort öppnar rätt detalj, att föregående/nästa och tillbaka fungerar och att matrisen visas i tre kolumner på dator/TV, två på surfplatta och en i mobilens stående läge. Testa även mobil i liggande läge.

Ändringar publiceras först när de har granskats och godkänts. Skapa inte commit eller push utan uttryckligt godkännande.

## Utvecklingsplan

- [x] 1.0 – Grundläggande träningsprogram.
- [x] 1.1 – Matrislayout och separat detaljvy.
- [ ] 1.2 – Flera användare och träningsprogram.
- [ ] 1.3 – Övningsbilder.
- [ ] 1.4 – TV-läge och helskärmsvisning.
- [ ] 1.5 – Markera genomförda set.
- [ ] 1.6 – Vilotimer.
- [ ] 1.7 – Individuella träningsvikter.
- [ ] 1.8 – Träningshistorik och utvecklingsgrafer.
- [ ] 1.9 – Export och import av träningshistorik.
- [ ] 2.0 – Gemensam databas, inloggning och synkronisering.

## TV-kompatibilitet

GitHub Pages behålls som hosting. Den äldre Samsung-TV-webbläsaren har kända anslutningsproblem; Apple TV med AirPlay-skärmdubblering är en fungerande reservlösning. Layouten är utformad med stora, tydliga kort och utan externa JavaScript-bibliotek.
