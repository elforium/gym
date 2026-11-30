# Elforium Gym

En responsiv träningssida för familjens hemmagym. Välj en lokal användarprofil och ett träningsprogram, se illustrerade övningar i en matris, logga set och vikt, följ vilotimern och se utveckling i träningshistoriken. TV-läget ger större kort och stöd för tangentbords- eller fjärrkontrollsnavigering.

Sidan är byggd med vanlig HTML, CSS och JavaScript utan externa beroenden. Den publiceras med GitHub Pages: <https://elforium.github.io/gym/>.

## Projektstruktur

- `index.html` – sidans struktur och navigering.
- `style.css` – mörkt Dusty Green-tema och responsiva layouter.
- `script.js` – läser och tolkar träningspassen, skapar övningskort och hanterar detaljvyn.
- `workout-plan.md` – enda källan för träningsprogram och övningsinstruktioner.
- `images/` – självhostade SVG-illustrationer för övningarna.
- `AGENTS.md` – utvecklingsprinciper för projektet.

Markdown-filen läses i webbläsaren med `XMLHttpRequest` och innehåller även relativa bildsökvägar för varje övning. Program och övningar får permanenta ID:n från sina stabila program- och övningskoder, så framtida träningshistorik kan hänvisa till en övning även om den flyttas till ett annat pass.

Profiler, programval, aktiva set, vikter och träningshistorik sparas lokalt i webbläsarens `localStorage`. Set och vikter lagras per profil; vikthistoriken följer övningens stabila ID om övningen flyttas mellan pass. Varje profil har ett eget aktivt program; samma program kan väljas av flera profiler. Ett nytt program skapas som en kopia av det valda programmet där övningar kan väljas till eller från. Ingen profilinformation eller träningsdata skickas till servern eller sparas i repositoryt. Profilväljaren är endast en lokal bekvämlighetsfunktion, inte en säker inloggning. Rensa inte webbläsardata om du vill behålla lokala profiler, vikter och historik.

Markera ett set som klart för att spara det i historiken. Repetitioner eller sekunder och vikt kan registreras för varje set. Vikttips återanvänder endast samma profils senaste vikt för den övningen. Vilotimern startar automatiskt när ett set markeras klart; den kan också startas manuellt. När programmet anger ett vilointervall startar timern på intervallets lägre värde. Avsluta passet när du är färdig för att rensa de aktiva setmarkeringarna. Knappen **Historik** visar genomförda set och ett diagram över högsta registrerade setvikt per pass. Historiken sparas per profil och beräknas lokalt.

Övningsbilderna är enkla, självhostade SVG-illustrationer i `images/` och har inga externa bildberoenden.

## Lokal testning

Öppna projektmappen i VS Code och starta en lokal statisk webbserver i projektroten, till exempel med tillägget Live Server. Öppna sedan den lokala adress som servern visar. Sidan behöver en webbserver för att läsa `workout-plan.md`; öppning direkt som `file://` stöds inte av webbläsarens säkerhetsregler för XMLHttpRequest.

Kontrollera att alla tre pass laddas, att varje kort och bild öppnar rätt detalj, att föregående/nästa och tillbaka fungerar och att matrisen visas i tre kolumner på dator/TV, två på surfplatta och en i mobilens stående läge. Testa även mobil i liggande läge. Lägg till två profiler, skapa ett eget program och tilldela samma program till båda för att kontrollera delning och oberoende profilval. Registrera set och vikter för samma övning i två profiler och kontrollera att historiken hålls separat samt finns kvar efter omladdning.

TV-läge aktiveras med knappen **TV-läge**. Piltangenter flyttar fokus mellan korten; Enter öppnar en övning, vänster/höger byter övning och Escape går tillbaka. Knappen **Helskärm** använder webbläsarens helskärmsfunktion när den finns; om den saknas växlar den till TV-läge. Webbläsare på TV-apparater kan ha begränsat stöd för helskärm och tangentbord.

Ändringar publiceras först när de har granskats och godkänts. Skapa inte commit eller push utan uttryckligt godkännande.

## Utvecklingsplan

- [x] 1.0 – Grundläggande träningsprogram.
- [x] 1.1 – Matrislayout och separat detaljvy.
- [x] 1.2 – Flera användare och träningsprogram.
- [x] 1.3 – Övningsillustrationer.
- [x] 1.4 – TV-läge och helskärmsvisning.
- [x] 1.5 – Markera genomförda set.
- [x] 1.6 – Vilotimer.
- [x] 1.7 – Individuella träningsvikter.
- [x] 1.8 – Träningshistorik och utvecklingsgrafer.
- [ ] 1.9 – Export och import av träningshistorik.
- [ ] 2.0 – Gemensam databas, inloggning och synkronisering.

## TV-kompatibilitet

GitHub Pages behålls som hosting. Den äldre Samsung-TV-webbläsaren har kända anslutningsproblem; Apple TV med AirPlay-skärmdubblering är en fungerande reservlösning. Layouten är utformad med stora, tydliga kort och utan externa JavaScript-bibliotek.
