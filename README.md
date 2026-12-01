# Elforium Gym

En responsiv träningssida för familjens hemmagym. Välj en lokal användarprofil och ett träningsprogram, se illustrerade övningar i en matris, spara övningsvikter och Cardioresultat samt följ utvecklingen i träningshistoriken. TV-läget ger större kort och stöd för tangentbords- eller fjärrkontrollsnavigering.

Sidan är byggd med vanlig HTML, CSS och JavaScript utan externa beroenden. Den publiceras med GitHub Pages: <https://elforium.github.io/gym/>.

## Projektstruktur

- `index.html` – sidans struktur och navigering.
- `style.css` – mörkt Dusty Green-tema och responsiva layouter.
- `script.js` – läser och tolkar träningspassen, skapar övningskort och hanterar detaljvyn.
- `workout-plan.md` – enda källan för träningsprogram och övningsinstruktioner.
- `images/` – självhostade PNG-bildrader och SVG-illustrationer.
- `AGENTS.md` – utvecklingsprinciper för projektet.

Markdown-filen läses i webbläsaren med `XMLHttpRequest` och innehåller relativa bildsökvägar och bildposition för varje övning. Bildraderna innehåller tre illustrationer; positionen väljer rätt utsnitt. Program och övningar får permanenta ID:n från sina stabila program- och övningskoder, så framtida träningshistorik kan hänvisa till en övning även om den flyttas till ett annat pass.

Profiler, programval, visningsläge, senast valda pass, vikter och träningshistorik sparas lokalt i webbläsarens `localStorage`. Startvyn återgår till senast använda profil, program och pass; profilnamn, program och visningsläge syns som en kort rad under sidhuvudet. Använd **Meny** för att byta profil, program, pass eller visningsläge och för att markera pass som avklarade. Vikter och historik lagras per profil; vikthistoriken följer övningens stabila ID om övningen flyttas mellan pass. Varje profil har ett eget aktivt program; samma program kan väljas av flera profiler. Ett nytt program skapas som en kopia av det valda programmet där övningar kan väljas till eller från. Ingen profilinformation eller träningsdata skickas till servern eller sparas i repositoryt. Profilväljaren är endast en lokal bekvämlighetsfunktion, inte en säker inloggning. Rensa inte webbläsardata om du vill behålla lokala profiler, vikter och historik.

Under **Meny → Hantera profiler och program** kan du ta bort en användare eller ett eget program. Borttagning av en användare tar även bort den användarens vikter, träningshistorik, passmarkeringar och Cardio-veckodagar; användarens program lämnas kvar, och den sista användaren kan inte tas bort. Familjens grundprogram är skyddat. Om ett eget program används av profiler behöver du välja ett ersättningsprogram först; deras vikter och historik behålls.

Ange en vikt per övning med de stora minus- och plusknapparna och välj **Spara vikt i historiken** för att registrera datum och vikt. Övningskorten visar profilens aktuella sparade vikt; innan profilen har en egen vikt används startvikten från träningsplanen. Startvikterna är redigerbara exempelvärden. Set och repetitioner räknas inte i sidan. Den gemensamma timern ligger högst upp och syns i alla vyer; den räknar från 0:00 till 3:00 och börjar automatiskt om från 0:00 så länge den går. Den kan pausas och nollställas. Knappen **Historik** visar övningsloggarna och ett diagram över viktutvecklingen. Historiken sparas per profil och beräknas lokalt.

Pass **Cardio** har en löpbandsillustration och en veckochecklista med en ruta för varje veckodag. Markeringarna börjar om på måndagar, och Cardio påverkar inte ordningen A → B → C. För löpbandet registrerar du distans i kilometer (0,5 km-steg) och tid i formatet h:mm. Cardiohistoriken visar både distansutveckling och varje sparad tid.

Markera ett pass som avklarat med bocken vid **Avklarade**. När en ny dag har börjat öppnar nästa sidbesök nästa pass i ordningen A → B → C. När alla tillgängliga pass är avklarade och en ny dag börjar nollställs markeringarna och ordningen börjar om från A. Avklarade pass lagras per användare.

Övningsbilderna är självhostade PNG- och SVG-illustrationer i `images/` och har inga externa bildberoenden.

Plankan loggas i sekunder i steg om fem sekunder. Den senaste tiden visas på övningskortet och plankhistoriken visar tiderna i sekunder.

## Lokal testning

Öppna projektmappen i VS Code och starta en lokal statisk webbserver i projektroten, till exempel med tillägget Live Server. Öppna sedan den lokala adress som servern visar. Sidan behöver en webbserver för att läsa `workout-plan.md`; öppning direkt som `file://` stöds inte av webbläsarens säkerhetsregler för XMLHttpRequest.

Kontrollera att passen A, B, C och Cardio laddas, att varje kort och bild öppnar rätt detalj, att föregående/nästa och tillbaka fungerar och att matrisen visas i tre kolumner på dator/TV, två på surfplatta och en i mobilens stående läge. Testa även mobil i liggande läge. Lägg till två profiler, skapa ett eget program och tilldela samma program till båda för att kontrollera delning och oberoende profilval. Spara vikter och Cardioresultat för samma profil, markera veckodagar och kontrollera att historiken och markeringarna hålls separata samt finns kvar efter omladdning.

Visningsläge väljs via **Meny**. TV-läge och helskärmsvy återställs när sidan öppnas igen. Webbläsaren kan inte gå in i faktisk helskärm automatiskt efter omladdning; välj **Helskärm** i menyn för att dölja webbläsarens kanter. Piltangenter flyttar fokus mellan korten; Enter öppnar en övning, vänster/höger byter övning och Escape går tillbaka eller stänger menyn. Webbläsare på TV-apparater kan ha begränsat stöd för helskärm och tangentbord.

Ändringar publiceras först när de har granskats och godkänts. Skapa inte commit eller push utan uttryckligt godkännande.

## Utvecklingsplan

- [x] 1.0 – Grundläggande träningsprogram.
- [x] 1.1 – Matrislayout och separat detaljvy.
- [x] 1.2 – Flera användare och träningsprogram.
- [x] 1.3 – Övningsillustrationer.
- [x] 1.4 – TV-läge och helskärmsvisning.
- [x] 1.5 – Registrera övningsvikt utan seträknare.
- [x] 1.6 – Vilotimer.
- [x] 1.7 – Individuella träningsvikter.
- [x] 1.8 – Träningshistorik, Cardio, global timer, passmarkeringar och profil-/programhantering.
- [ ] 1.9 – Export och import av träningshistorik.
- [ ] 2.0 – Gemensam databas, inloggning och synkronisering.

## TV-kompatibilitet

GitHub Pages behålls som hosting. Den äldre Samsung-TV-webbläsaren har kända anslutningsproblem; Apple TV med AirPlay-skärmdubblering är en fungerande reservlösning. Layouten är utformad med stora, tydliga kort och utan externa JavaScript-bibliotek.
