# AIRI auf dem UGREEN NAS (Docker, Handy-Browser über Tailscale)

Ziel: AIRI (3D-/Live2D-Avatar, Sprache, ElevenLabs-Stimme) läuft als Container auf dem NAS, du öffnest es im Handy-Browser, und das Gehirn ist dein OpenClaw-Gateway.

```
Handy-Browser ──HTTPS (Tailscale Serve, :8443)──► nginx im airi-Container (127.0.0.1:8095)
                                                    ├─ /            → AIRI Web-App (statisch)
                                                    ├─ /openclaw/v1 → OpenClaw 127.0.0.1:18789 (nginx setzt den Token)
                                                    └─ /unspeech/   → unspeech (127.0.0.1:5933) → ElevenLabs
```

- Der OpenClaw-Token liegt **nur** im Container auf dem NAS. Der Browser sieht ihn nie.
- Der ElevenLabs-Key kann ebenfalls nur im Container liegen (`ELEVENLABS_API_KEY`). nginx setzt dann `Authorization: Bearer <key>` auf `/unspeech/`. unspeech 0.1.20 schneidet `Bearer ` ab und sendet den Rest als `xi-api-key`. Ist die Variable leer, geht der Key aus dem Browser unverändert durch.
- Beim ersten Öffnen schreibt `/nas-defaults.js` die Einstellungen, aber nur für Schlüssel, die in `localStorage` noch fehlen. `?reset-nas-defaults=1` schreibt sie neu.
- Alles bindet an `127.0.0.1`. Von außen erreichbar ist es nur über Tailscale Serve (nur dein Tailnet, **kein** Funnel).
- Port **8095** (belegt sind 8000 SillyTavern und 18789 OpenClaw). Der OpenClaw-Container wird nicht angefasst.

## 1. Image bereitstellen (einmalig, auf GitHub)

1. Im Fork `BlAzE-Inkura/airi` den Tab **Actions** öffnen und Actions aktivieren (bei Forks sind sie anfangs aus).
2. Workflow **NAS image (ghcr)** starten (**Run workflow**) oder den PR mergen. Der Build dauert grob 10–20 Minuten.
3. Danach gibt es das Paket `ghcr.io/blaze-inkura/airi-nas:latest` (Profil → Packages).
4. Paket-Sichtbarkeit: Entweder auf **Public** stellen (Package settings → Change visibility; im Image steckt nur der öffentliche AIRI-Code, keine Schlüssel) oder auf dem NAS in UGOS Docker unter Registry mit einem GitHub-Token (nur `read:packages`) anmelden.

## 2. Projekt in UGOS anlegen

1. UGOS → **Docker** → **Projekt** → **Erstellen**. Name: `airi`.
2. Den Inhalt von `deploy/nas/docker-compose.yml` einfügen.
3. Im eingefügten Text die Zeile
   `OPENCLAW_GATEWAY_TOKEN: ${OPENCLAW_GATEWAY_TOKEN:?set OPENCLAW_GATEWAY_TOKEN}`
   ersetzen durch
   `OPENCLAW_GATEWAY_TOKEN: "DEIN_TOKEN"`
   Den Token tippst du selbst ein (derselbe wie in deiner Voice-App). Nicht aus dem OpenClaw-Projekt auslesen, nicht in Chat oder Git schreiben. Der Text bleibt nur auf dem NAS.
4. Optional, ElevenLabs-Key auf dem NAS: die Zeile
   `ELEVENLABS_API_KEY: ${ELEVENLABS_API_KEY:-}`
   ersetzen durch
   `ELEVENLABS_API_KEY: "DEIN_ELEVENLABS_KEY"`
   oder die Variable in UGOS unter Umgebungsvariablen setzen. Leer lassen, wenn der Key im Browser bleiben soll. Den Key nicht in Chat oder Git schreiben.
5. Starten. Beim ersten Mal werden die zwei Images gezogen (`airi-nas` und `unspeech`).
6. Test auf dem NAS (Terminal des Containers `airi` in UGOS): `wget -qO- http://127.0.0.1:8095/ | head -c 200` zeigt HTML. Im HTML steht `nas-defaults.js`.
   Gateway-Test: `wget -qO- --header='Content-Type: application/json' --post-data='{"model":"openclaw/default","messages":[{"role":"user","content":"Hi"}]}' http://127.0.0.1:8095/openclaw/v1/chat/completions`. Es sollte eine Antwort kommen. Bei 401 stimmt der Token nicht, bei „connection refused“ erreicht der Container das Gateway nicht (siehe Fehlersuche).

Wichtig: **Das openclaw-Projekt nicht neu starten oder verändern.** Es wird nur von außen angesprochen.

## 3. HTTPS für das Handy (Mikrofon!)

Browser erlauben das Mikrofon nur über HTTPS. Der Weg mit dem geringsten Eingriff ist ein zusätzlicher Tailscale-Serve-Eintrag auf einem eigenen Port. Bestehende Einträge bleiben unberührt.

1. In UGOS Docker beim Container **tailscale** das Terminal öffnen.
2. Erst ansehen, was schon läuft: `tailscale serve status`. Der Port 8443 muss frei sein. Sonst `--https=10000` nehmen.
3. Eintrag hinzufügen: `tailscale serve --bg --https=8443 http://127.0.0.1:8095`
4. Handy (Tailscale an): **https://dxp4800plus-1.tail39cab2.ts.net:8443/** öffnen.

Rückgängig machen: `tailscale serve --https=8443 off`. Niemals `tailscale serve reset` und niemals `tailscale funnel` benutzen.

Risiken dabei:
- Wird die Serve-Konfiguration bei dir über eine Datei (`TS_SERVE_CONFIG`) verwaltet, lehnt die Kommandozeile die Änderung ab oder sie geht beim Neustart verloren. Dann stattdessen die JSON-Datei um Port 8443 → `http://127.0.0.1:8095` ergänzen.
- Jeder, der in deinem Tailnet Port 8443 erreicht, kann über AIRI mit dem Token des Gateways chatten (der Token steckt serverseitig drin). Im Tailnet sollten also nur deine eigenen Geräte sein, oder du beschränkst es in den Tailscale-ACLs.
- Funktioniert Serve auf dem NAS nicht, ist die Notlösung nur zum Testen: In Chrome auf Android `chrome://flags/#unsafely-treat-insecure-origin-as-secure` mit `http://100.64.141.123:8095` eintragen. Dafür müsste man den Port aber an die Tailscale-IP binden. Das ist nicht der Standard.

## 4. AIRI auf dem Handy (ohne Tippen)

Öffne die Adresse oben. Hat das Handy AIRI noch nie gespeichert, setzt die Seite Chat, Stimme, Spracheingabe, die Figur und den Abschluss des Einrichtungsdialogs.

Hat das Handy die alte Seite schon geöffnet, sind die Schlüssel schon da. Dann einmal
`https://dxp4800plus-1.tail39cab2.ts.net:8443/?reset-nas-defaults=1`
öffnen. Das schreibt die NAS-Werte neu und nimmt den Parameter danach aus der Adresse. Andere Figuren in `airi-cards` bleiben. Die Figur `nas-linara` wird ersetzt und ausgewählt.

Gesetzt wird:

- Chat: OpenAI Compatible, Base URL `https://dxp4800plus-1.tail39cab2.ts.net:8443/openclaw/v1/` (absolut, mit Schrägstrich), API-Key `nas-proxy`, Modell `openclaw/main`. nginx ersetzt `nas-proxy` durch den Gateway-Token.
- Stimme: ElevenLabs, Base URL `…/unspeech/v1/`, API-Key `nas-proxy`, Modell `eleven_flash_v2_5`, Stimme Alice (`Xb7hH8MSUJpSbSDYk0k2`). Liegt `ELEVENLABS_API_KEY` im Container, ersetzt nginx `nas-proxy`. Sonst musst du den echten Key in AIRI eintragen.
- Spracheingabe: Web Speech API des Browsers, Sprache `de-DE`. Die Mikrofon-Freigabe kommt beim ersten Sprechen (nur über HTTPS).
- Figur: System-Prompt `Du bist Linara. Antworte kurz, natürlich und gesprochen auf Deutsch.` Beschreibung und Persönlichkeit bleiben leer, damit AIRI nicht zusätzlich den langen Iru-Text schickt. Avatar bleibt das mitgelieferte Live2D-Modell.
- Einrichtungsdialog: die Schritte welcome, provider-selection, provider-configuration, model-selection und permissions gelten als erledigt.

**Sprache der Oberfläche:** Deutsch gibt es in dieser AIRI-Version nicht. Vorhanden sind en, es, fr, ja, ko, ru, th, vi, zh-Hans und zh-Hant. Die Oberfläche bleibt deshalb Englisch, bzw. die Sprache, die der Browser auf eine dieser Sprachen abbildet. `settings/language` wird nicht gesetzt.

## Fehlersuche

- **Seite lädt nicht über HTTPS:** `tailscale serve status` prüfen, Handy muss im Tailnet sein.
- **502 bei `/openclaw/...`:** Der Container erreicht das Gateway nicht. Läuft OpenClaw nur an einer bestimmten Adresse, `OPENCLAW_UPSTREAM` in der Compose anpassen, z. B. auf `http://100.64.141.123:18789`.
- **401 vom Gateway:** Token in der Compose falsch.
- **Keine Stimme:** `ELEVENLABS_API_KEY` im Container prüfen, oder den Key in AIRI eintragen, wenn die Variable leer ist. 401 kommt von ElevenLabs. Die Base URL muss auf `/unspeech/v1/` enden.
- **Alte Einstellungen bleiben:** einmal `?reset-nas-defaults=1` an die Adresse hängen.
- **Neue Version holen:** Im Fork Workflow laufen lassen, danach in UGOS das Projekt `airi` neu aufbauen bzw. das Image neu ziehen. Das openclaw-Projekt bleibt dabei unberührt.

## Linara als 3D-Modell (VRM)

- Die VRM-Datei darf nicht weitergegeben werden. Sie liegt deshalb nicht im Image, sondern nur auf dem NAS unter `/volume1/docker/airi/models/linara.vrm`.
- Die Compose des Projekts `airi` bindet diesen Ordner schreibgeschützt ein: `/volume1/docker/airi/models:/usr/share/nginx/models:ro`.
- nginx liefert nur `/models/linara.vrm` aus, alles andere unter `/models/` ist 404.
- Das Preset `preset-vrm-linara` zeigt auf `/models/linara.vrm`. Die Karte `nas-linara` nutzt es als VRM.
- Geräte, die AIRI schon geöffnet haben, übernehmen das erst nach einmaligem Öffnen von `?reset-nas-defaults=1`.
