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
| `.env` | Sisältää Azure-salaisuudet (`AOAI_BASE_URL`, `AZURE_API_KEY` ym.) ja omat Atlassian-tunnukset (`ATLASSIAN_EMAIL`, `ATLASSIAN_TOKEN`, `ATLASSIAN_SITE_URL`; token: id.atlassian.com → Security → API tokens). Siirrä turvallisesti, esim. salasanamanagerilla, tai luo uudelleen: `cp .env.example .env`. |
| `mcp/` | Vanha kolmannen osapuolen MCP, ei enää käytössä. Tilalla on oma julkinen repo https://github.com/bfr/atlassian-mcp, joka asentuu `npm install` -komennolla. MCP:tä kehitetään omassa kloonissa (`~/dev/atlassian-mcp`). |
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
