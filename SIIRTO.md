# Siirto uudelle koneelle: scrummaster-tool

_Kirjoitettu 2026-12-15 vanhalla koneella ennen siirtoa._

Tämä ohje kertoo, miten työtä jatketaan uudella koneella. Varsinainen
käyttöönotto-ohje on tiedostossa `CLAUDE.md` (Codexille sama sisältö on
tiedostossa `AGENTS.md`). Uudessa Claude-sessiossa riittää sanoa: _"Lue CLAUDE.md
ja SIIRTO.md, tarkista valmius ja jatketaan."_

## 1. Koodi

```bash
git clone https://github.com/bfr/scrummaster-tool.git
cd scrummaster-tool
npm install                      # vaatii Node 22+
```

## 2. Mitä ei ole gitissä (ignoroitu)

| Polku | Mitä tehdä |
|---|---|
| `.env` | Sisältää Azure-salaisuudet (`AOAI_BASE_URL`, `AZURE_API_KEY` ym.). Siirrä turvallisesti, esim. salasanamanagerilla, tai luo uudelleen: `cp .env.example .env`. |
| `mcp/jira-to-confluence/` | Ulkoinen repo, joka kloonataan uudelleen: `git clone https://github.com/annadruid/jira-to-confluence mcp/jira-to-confluence && (cd mcp/jira-to-confluence && npm install)` |
| `mcp/jira-to-confluence/.env` | **Puuttui jo vanhalta koneelta.** Tarvitaan Jira-, Confluence- ja Tempo-työkaluihin. Muuttujat on lueteltu tiedostossa `CLAUDE.md`, ja Atlassian-token luodaan osoitteessa id.atlassian.com → Security → API tokens. |
| `.az-models.json` | Välimuisti, joka syntyy uudelleen itsestään. Ei tarvitse siirtää. |

## 3. Käynnistys

```bash
npm start                        # http://localhost:3000
curl -s localhost:3000/api/status
```

Valinnainen az-tarkistus mallilistalle: `brew install azure-cli && az login`.

## 4. GitHub-tunnukset

Vanhalla koneella GitHub-tunnukset olivat macOS:n avainnipussa (`osxkeychain`).
Uudella koneella ne pitää asettaa uudelleen, esim. `gh auth login`.
