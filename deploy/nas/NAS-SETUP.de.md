# AIRI auf dem UGREEN NAS (Docker, Handy-Browser über Tailscale)

Ziel: AIRI (3D-/Live2D-Avatar, Sprache, ElevenLabs-Stimme) läuft als Container auf dem NAS, du öffnest es im Handy-Browser, und das Gehirn ist dein OpenClaw-Gateway.

```
Handy-Browser ──HTTPS (Tailscale Serve, :8443)──► nginx im airi-Container (127.0.0.1:8095)
                                                    ├─ /            → AIRI Web-App (statisch)
                                                    ├─ /openclaw/v1 → OpenClaw 127.0.0.1:18789 (nginx setzt den Token)
                                                    └─ /unspeech/   → unspeech (127.0.0.1:5933) → ElevenLabs
```

- Der OpenClaw-Token liegt **nur** im Container auf dem NAS. Der Browser sieht ihn nie.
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
4. Starten. Beim ersten Mal werden die zwei Images gezogen (`airi-nas` und `unspeech`).
5. Test auf dem NAS (Terminal des Containers `airi` in UGOS): `wget -qO- http://127.0.0.1:8095/ | head -c 200` zeigt HTML.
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

## 4. AIRI einrichten (im Browser)

Öffne die Adresse oben. Die Einstellungen liegen in den Providern.

**Chat-Gehirn: OpenClaw**
- Provider **OpenAI Compatible**
- Base URL: `https://dxp4800plus-1.tail39cab2.ts.net:8443/openclaw/v1/` (voll ausgeschrieben, mit `https://` und Schrägstrich am Ende. Eine relative Adresse wie `/openclaw/v1` geht nicht, AIRI baut daraus eine URL und bricht sonst ab)
- API Key: irgendein Text, z. B. `airi`. Der Wert ist egal, nginx ersetzt ihn durch den echten Token.
- Modell: `openclaw/default` (dein Standard-Agent). Ein bestimmter Agent: `openclaw/<agentId>`. Die Liste kommt auch von `/v1/models`.
- Danach in den Modulen (Consciousness) diesen Provider und das Modell auswählen.

**Stimme: ElevenLabs**
- Provider **ElevenLabs**
- Base URL: `https://dxp4800plus-1.tail39cab2.ts.net:8443/unspeech/v1/` (eigenes Relay statt des fremden Standard-Relays)
- API Key: **deinen ElevenLabs-Key tippst du selbst hier ein**. Er wird nur im Browser gespeichert und geht über dein NAS direkt zu ElevenLabs.
- Danach im Modul **Speech** diesen Provider, ein Modell und eine Stimme wählen.

**Spracheingabe**
- Am einfachsten der Web-Speech-Provider des Browsers (Chrome auf Android). Alternativ ein OpenAI-kompatibler Transkriptions-Provider.
- Mikrofon-Freigabe im Browser bestätigen (geht nur über die HTTPS-Adresse).

**Avatar**
- Unter Modelle ein eigenes `.vrm` (3D) oder Live2D-Modell hochladen, z. B. eine Linara aus VRoid Studio. Es wird im Browser des Geräts gespeichert, also pro Gerät einmal.

**Persönlichkeit:** AIRI schickt seine eigene Charakter-Beschreibung als System-Prompt mit. Dein OpenClaw-Agent hat zusätzlich seine eigene. Damit es nur eine Persönlichkeit gibt, in AIRI die Beschreibung der Figur möglichst kurz halten oder durch „Du bist Linara, antworte kurz“ ersetzen.

## Fehlersuche

- **Seite lädt nicht über HTTPS:** `tailscale serve status` prüfen, Handy muss im Tailnet sein.
- **502 bei `/openclaw/...`:** Der Container erreicht das Gateway nicht. Läuft OpenClaw nur an einer bestimmten Adresse, `OPENCLAW_UPSTREAM` in der Compose anpassen, z. B. auf `http://100.64.141.123:18789`.
- **401 vom Gateway:** Token in der Compose falsch.
- **Keine Stimme:** Browser-Konsole zeigt meist 401 von ElevenLabs (Key) oder einen falschen Relay-Pfad (Base URL muss auf `/unspeech/v1/` enden).
- **Neue Version holen:** Im Fork Workflow laufen lassen, danach in UGOS das Projekt `airi` neu aufbauen bzw. das Image neu ziehen. Das openclaw-Projekt bleibt dabei unberührt.
